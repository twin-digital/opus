import {
  isBytesHash,
  type Asset,
  type ByteEntry,
  type AssetFilesPart,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import { componentLabels } from './list-filter.js'
import { fileStem, nameOf, shortId, typeLabels } from './entity-name.js'

/**
 * The part of the asset files of each store, by the store ID.
 */
export type AssetFilesByStore = Readonly<Partial<Record<string, AssetFilesPart>>>

export interface AssetItem {
  id: Id
  label: string
  shortId: string
  enabled: boolean
  uses: number
  /**
   * The hash of the first image of the asset.
   */
  hash?: string
  /**
   * True for an asset of the live model that the saved model does not have.
   */
  runOnly?: true
  /**
   * The texts that the filter looks in. Default: the label and the ID.
   */
  terms?: readonly string[]
}

/**
 * The name of the asset, else the stem of its first path, else the labels of its component types, else `Asset`.
 */
export const assetLabel = (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
  paths?: readonly string[],
): string => {
  const path = paths?.[0]
  return (
    nameOf(asset, definitions) ??
    (path === undefined ? undefined : fileStem(path)) ??
    typeLabels(asset, definitions) ??
    'Asset'
  )
}

/**
 * The label of the asset and its short ID, for example `iron-ring · a_5f0e1d2c`.
 */
export const assetText = (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
  paths?: readonly string[],
): string => `${assetLabel(asset, definitions, paths)} · ${shortId(asset.id)}`

/**
 * The paths of the asset files of one asset.
 */
export const pathsOf = (files: AssetFilesPart | undefined, id: Id): readonly string[] | undefined =>
  files && Object.hasOwn(files, id) ? files[id] : undefined

/**
 * True when the field has no `requires`, or the asset has a component of the required type.
 */
export const meetsRequirement = (asset: Asset, field: FieldDefinition): boolean =>
  typeof field.requires !== 'string' || asset.components.some((component) => component.type === field.requires)

/**
 * The number of `asset` values, `asset-list` items, and `image-list` candidates that name each ID, in the components of the entities and of the assets.
 *
 * A disabled component counts. A value under a field that the definition does not have does not count.
 */
export const assetUses = (model: Model): Map<Id, number> => {
  const uses = new Map<Id, number>()
  for (const owner of [...model.entities, ...model.assets]) {
    for (const component of owner.components) {
      const definition = model.definitions.find(({ id }) => id === component.type)
      for (const field of definition?.fields ?? []) {
        const value = component.fields[field.id]
        const named =
          field.type === 'asset' && typeof value === 'string' ? [value]
          : field.type === 'asset-list' && Array.isArray(value) ? (value as readonly Id[])
          : field.type === 'image-list' && Array.isArray(value) ?
            (value as readonly ImageItem[]).flatMap(({ candidate }) => (candidate === undefined ? [] : [candidate]))
          : []
        for (const id of named) {
          uses.set(id, (uses.get(id) ?? 0) + 1)
        }
      }
    }
  }
  return uses
}

const isSize = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0

const entries = new WeakMap<object, ByteEntry | undefined>()

/**
 * The valid byte entry of a hash in the part of a byte index, else `undefined`.
 *
 * A `width` or `height` that is not a positive integer gives an entry with no size. The same entry object gives the same result object.
 */
export const byteEntryOf = (part: unknown, hash: string | undefined): ByteEntry | undefined => {
  if (hash === undefined || typeof part !== 'object' || part === null || !Object.hasOwn(part, hash)) {
    return undefined
  }
  const raw = (part as Record<string, unknown>)[hash]
  if (typeof raw !== 'object' || raw === null) {
    return undefined
  }
  if (entries.has(raw)) {
    return entries.get(raw)
  }
  const { mediaType, size, width, height } = raw as Record<string, unknown>
  const entry: ByteEntry | undefined =
    typeof mediaType !== 'string' ? undefined
    : isSize(width) && isSize(height) ? { mediaType, size: size as number, width, height }
    : { mediaType, size: size as number }
  entries.set(raw, entry)
  return entry
}

export interface HeaderFacts {
  mediaType: string
  size: string
  uses: string
}

/**
 * The texts of the header of an asset: `none` with no hash, `unknown` with no entry or no picture size.
 */
export const headerFacts = (hash: string | undefined, entry: ByteEntry | undefined, uses: number): HeaderFacts => {
  const count = uses === 1 ? '1 use' : `${uses} uses`
  if (hash === undefined) {
    return { mediaType: 'none', size: 'none', uses: count }
  }
  if (!entry) {
    return { mediaType: 'unknown', size: 'unknown', uses: count }
  }
  return {
    mediaType: entry.mediaType,
    size:
      entry.width === undefined || entry.height === undefined ? 'unknown' : `${entry.width} \u00d7 ${entry.height} px`,
    uses: count,
  }
}

const acceptsImage = (item: string): boolean => item === '*/*' || item.startsWith('image/')

/**
 * The first hash, in the order of the components and of their fields, of a `bytes` field that accepts an image.
 */
export const assetImageHash = (asset: Asset, definitions: readonly ComponentTypeDefinition[]): string | undefined => {
  for (const component of asset.components) {
    const definition = definitions.find(({ id }) => id === component.type)
    for (const field of definition?.fields ?? []) {
      const value = component.fields[field.id]
      if (field.type === 'bytes' && (field.accept ?? []).some(acceptsImage) && isBytesHash(value)) {
        return value
      }
    }
  }
  return undefined
}

export interface AssetImageField {
  component: Id
  field: Id
  accept: readonly string[]
}

/**
 * The `bytes` field whose hash `assetImageHash` shows, else the first `bytes` field that accepts an image, else `undefined`.
 */
export const assetImageField = (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
): AssetImageField | undefined => {
  let first: AssetImageField | undefined
  for (const component of asset.components) {
    const definition = definitions.find(({ id }) => id === component.type)
    for (const field of definition?.fields ?? []) {
      const accept = field.accept ?? []
      if (field.type !== 'bytes' || !accept.some(acceptsImage)) {
        continue
      }
      const found = { component: component.id, field: field.id, accept }
      if (isBytesHash(component.fields[field.id])) {
        return found
      }
      first ??= found
    }
  }
  return first
}

const itemsOf = (model: Model, assets: readonly Asset[], files?: AssetFilesPart): AssetItem[] => {
  const uses = assetUses(model)
  return assets.map((asset) => {
    const hash = assetImageHash(asset, model.definitions)
    const paths = pathsOf(files, asset.id)
    return {
      id: asset.id,
      label: assetLabel(asset, model.definitions, paths),
      shortId: shortId(asset.id),
      enabled: asset.enabled,
      uses: uses.get(asset.id) ?? 0,
      terms: assetTerms(asset, model.definitions, paths),
      ...(hash === undefined ? {} : { hash }),
    }
  })
}

/**
 * One item for each asset of the model, in the order of the model.
 */
export const assetItems = (model: Model, files?: AssetFilesPart): AssetItem[] => itemsOf(model, model.assets, files)

/**
 * One item with `runOnly` for each asset of the live model whose ID the saved model does not have, in the order of the live model.
 * The uses count the uses in the live model.
 */
export const runOnlyItems = (saved: Model, live: Model, files?: AssetFilesPart): AssetItem[] => {
  const known = new Set(saved.assets.map(({ id }) => id))
  return itemsOf(
    live,
    live.assets.filter(({ id }) => !known.has(id)),
    files,
  ).map((item) => ({ ...item, runOnly: true as const }))
}

/**
 * The label of the asset, the label of each of its component types, its ID, and the file name of each path.
 */
export const assetTerms = (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
  paths?: readonly string[],
): readonly string[] => [
  assetLabel(asset, definitions, paths),
  ...componentLabels(asset, definitions),
  asset.id,
  ...(paths ?? []).map((path) => path.slice(path.lastIndexOf('/') + 1)),
]
