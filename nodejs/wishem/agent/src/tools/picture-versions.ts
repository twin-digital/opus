import { isBytesHash } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { submit } from './change.js'
import type { ListPictureVersionsArgs, RestorePictureVersionArgs } from './schemas.js'
import { resolveTarget } from './target.js'
import type { PictureVersion, Tool, ToolContext } from './types.js'

const NO_PICTURE = 'The argument "asset" is not correct: the asset has no picture.'
const NOT_A_VERSION = 'hash: This hash is not a version of the picture. Call listPictureVersions.'
const MISSING_BYTES = 'hash: The bytes of this version are missing.'
const CURRENT = 'This version is the picture now.'

const acceptsImage = (item: string): boolean => item === '*/*' || item.startsWith('image/')

/**
 * The value that the header of the asset inspector shows: the first hash, in the order of the components and of their
 * fields, of a `bytes` field that accepts an image.
 */
const pictureOf = (model: Model, assetId: string): { component: string; field: string } | undefined => {
  for (const component of model.assets.find(({ id }) => id === assetId)?.components ?? []) {
    const definition = model.definitions.find(({ id }) => id === component.type)
    const field = definition?.fields.find(
      ({ id, type, accept }) =>
        type === 'bytes' && (accept ?? []).some(acceptsImage) && isBytesHash(component.fields[id]),
    )
    if (field !== undefined) {
      return { component: component.id, field: field.id }
    }
  }
  return undefined
}

type Versions = { ok: true; component: string; field: string; versions: PictureVersion[] } | { ok: false; text: string }

const versionsOf = async (context: ToolContext, args: ListPictureVersionsArgs): Promise<Versions> => {
  const { target, asset, component, field } = args
  if ((component === undefined) !== (field === undefined)) {
    const missing = component === undefined ? 'component' : 'field'
    return {
      ok: false,
      text: `The argument "${missing}" is missing: give both "component" and "field", or neither.`,
    }
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return resolved
  }
  const storage = context.bytes[target]
  if (storage === undefined) {
    return { ok: false, text: `The ${target} has no byte storage.` }
  }
  const value = component !== undefined && field !== undefined ? { component, field } : pictureOf(resolved.model, asset)
  if (value === undefined) {
    return { ok: false, text: NO_PICTURE }
  }
  return { ok: true, ...value, versions: await storage.versions(asset, value.component, value.field) }
}

const rowOf = ({ hash, at, current, entry }: PictureVersion) => {
  if (entry === undefined) {
    return { hash, at, current, missing: true }
  }
  const { mediaType, width, height } = entry
  return { hash, at, current, mediaType, ...(width === undefined || height === undefined ? {} : { width, height }) }
}

export const listPictureVersions: Tool<ListPictureVersionsArgs> = async (context, args) => {
  const found = await versionsOf(context, args)
  if (!found.ok) {
    return found
  }
  const { component, field, versions } = found
  return { ok: true, value: { component, field, versions: versions.map(rowOf) } }
}

export const restorePictureVersion: Tool<RestorePictureVersionArgs> = async (context, args) => {
  const found = await versionsOf(context, args)
  if (!found.ok) {
    return found
  }
  const { component, field } = found
  const version = found.versions.find(({ hash }) => hash === args.hash)
  if (version === undefined) {
    return { ok: false, text: NOT_A_VERSION }
  }
  if (version.current) {
    return { ok: false, text: CURRENT }
  }
  if (version.entry === undefined) {
    return { ok: false, text: MISSING_BYTES }
  }
  return submit(context, 'restorePictureVersion', args.target, (inputs) =>
    inputs.setField({ component, field, value: args.hash }),
  )
}
