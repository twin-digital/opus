import { isDeepStrictEqual } from 'node:util'
import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import type { StoredWish } from '@thrashplay/wishem-scripts'
import { liveInputs } from '../runner/undo.js'
import { AGENT_ID } from '../wishes/ids.js'
import type { AgentPart, WishPlace } from '../wishes/wish-list.js'
import { submit } from './change.js'
import { codeTexts } from './code-state.js'
import { resolveTarget } from './target.js'
import type { Target, ToolContext } from './types.js'

export interface StoredWishSidecar {
  /**
   * The name of the script, for the refusal text.
   */
  readonly name: string
  /**
   * The component type of the written sidecar.
   */
  readonly componentType: string | undefined
  /**
   * The value of the key `wish` in the sidecar of the state.
   */
  readonly stateWish: unknown
  /**
   * True when the state has no sidecar for the script.
   */
  readonly isNewScript?: boolean
}

export type StoredWishChoice = { ok: true; wish?: StoredWish } | { ok: false; text: string }

const isDesigner = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && (value as { by?: unknown }).by === 'designer'

const addedByWish = (context: ToolContext, target: Target, componentType: string | undefined): boolean =>
  componentType !== undefined &&
  liveInputs(context.record()).some(
    (input) =>
      input.source === context.wish &&
      input.type === `${context.stores[target]}/add-component-type` &&
      (input.payload as { componentType?: { id?: unknown } } | null)?.componentType?.id === componentType,
  )

const isAgent = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && (value as { by?: unknown }).by === 'agent'

/**
 * The stored wish that a `writeScript` call writes. No `wish` in the result: the sidecar of the state keeps its value.
 * A wish from a component type panel stores the text of the designer. A wish from the wish box stores `argument` as
 * the wish of the agent. It needs `argument` when the code changes for a new script, for a type that the wish added, or
 * for a type that has a stored wish of the agent.
 */
export const storedWishOf = (
  context: ToolContext,
  sidecar: StoredWishSidecar,
  target: Target,
  argument: string | undefined,
  codeChanged: boolean,
): StoredWishChoice => {
  const { name, componentType, stateWish, isNewScript = false } = sidecar
  const entry = (context.port.read()[AGENT_ID] as AgentPart | undefined)?.wishes.find(
    (item) => item.wish === context.wish,
  )
  const place = entry?.place
  if (place?.kind === 'component-type') {
    if (argument !== undefined) {
      return {
        ok: false,
        text: `A wish from the panel of a component type keeps the stored wish of the designer, so the script ${name} was not written. Leave out the argument wish.`,
      }
    }
    return place.target === target && place.componentType === componentType ?
        { ok: true, wish: { text: entry?.text ?? '', by: 'designer' } }
      : { ok: true }
  }
  if (isDesigner(stateWish)) {
    return argument === undefined ?
        { ok: true }
      : {
          ok: false,
          text: `The stored wish of the script ${name} was written by the designer, so the script ${name} was not written. Leave out the argument wish.`,
        }
  }
  if (argument === undefined) {
    return codeChanged && (isNewScript || isAgent(stateWish) || addedByWish(context, target, componentType)) ?
        {
          ok: false,
          text: `The code of the script ${name} changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script ${name} was not written.`,
        }
      : { ok: true }
  }
  return { ok: true, wish: { text: argument, by: 'agent' } }
}

export type StoreWishContext = Pick<
  ToolContext,
  'port' | 'wish' | 'stores' | 'folders' | 'codeParts' | 'session' | 'isOpen'
>

export type StoreWishResult = { ok: true; written: boolean } | { ok: false; text: string }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const sidecarOfType = (
  part: CodePart,
  componentType: string,
): { path: string; object: Record<string, unknown> } | undefined => {
  const files = Object.keys(codeTexts(part, 'scripts'))
    .filter((file) => file.endsWith('.script.json'))
    .sort()
  for (const file of files) {
    const path = `scripts/${file}`
    try {
      const value = JSON.parse(part[path]) as unknown
      if (isObject(value) && value.componentType === componentType) {
        return { path, object: value }
      }
    } catch {
      // A file that does not parse is skipped.
    }
  }
  return undefined
}

/**
 * Writes the text of a wish from the panel of a component type as the stored wish of the designer in the script
 * sidecar of that type. It sends one `set-files` input with only the sidecar, with the wish as the source. It writes
 * nothing for a type with no script, or when the stored wish is the same.
 */
export const storeDesignerWish = async (
  context: StoreWishContext,
  place: Extract<WishPlace, { kind: 'component-type' }>,
  text: string,
): Promise<StoreWishResult> => {
  const { target, componentType } = place
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return resolved
  }
  if (!resolved.model.definitions.some((definition) => definition.id === componentType)) {
    return { ok: false, text: `The component type ${componentType} is not in the ${target}.` }
  }
  const partId = context.codeParts[target]
  const part = context.port.read()[partId] as CodePart | undefined
  const found = part === undefined ? undefined : sidecarOfType(part, componentType)
  if (found === undefined) {
    return { ok: true, written: false }
  }
  if (resolved.folders?.readOnly?.includes('scripts') === true) {
    return { ok: false, text: `The scripts folder of the ${target} is only read, so the stored wish was not written.` }
  }
  const wish = { text, by: 'designer' }
  if (isDeepStrictEqual(found.object.wish, wish)) {
    return { ok: true, written: false }
  }
  const { kind, componentType: type, props, wish: _wish, wishCode, ...others } = found.object
  const ordered = {
    ...(kind === undefined ? {} : { kind }),
    componentType: type,
    ...(props === undefined ? {} : { props }),
    ...others,
    wish,
    ...(wishCode === undefined ? {} : { wishCode }),
  }
  const files = { [found.path]: `${JSON.stringify(ordered, null, 2)}\n` }
  const result = await submit(context, 'storeWish', target, () => codeInputs(partId).setFiles(files))
  return result.ok ? { ok: true, written: true } : { ok: false, text: result.text }
}
