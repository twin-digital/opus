import type { StoredWish } from '@thrashplay/wishem-scripts'
import { liveInputs } from '../runner/undo.js'
import { AGENT_ID } from '../wishes/ids.js'
import type { AgentPart } from '../wishes/wish-list.js'
import type { Target, ToolContext } from './types.js'

export interface StoredWishSidecar {
  /** The name of the script, for the refusal text. */
  readonly name: string
  /** The component type of the written sidecar. */
  readonly componentType: string | undefined
  /** The value of the key `wish` in the sidecar of the state. */
  readonly stateWish: unknown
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

/**
 * The stored wish that a `writeScript` call writes. No `wish` in the result: the sidecar of the state keeps its value.
 * A wish from a component type panel stores the text of the designer. A wish from the wish box stores `argument`
 * only for a type that the wish added.
 */
export const storedWishOf = (
  context: ToolContext,
  sidecar: StoredWishSidecar,
  target: Target,
  argument: string | undefined,
): StoredWishChoice => {
  const { name, componentType, stateWish } = sidecar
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
  if (argument === undefined) {
    return { ok: true }
  }
  if (!addedByWish(context, target, componentType)) {
    return {
      ok: false,
      text: `The stored wish of a component type can be written only for a type that this wish added, so the script ${name} was not written.`,
    }
  }
  if (isDesigner(stateWish)) {
    return {
      ok: false,
      text: `The stored wish of the script ${name} was written by the designer, so the script ${name} was not written. Leave out the argument wish.`,
    }
  }
  return { ok: true, wish: { text: argument, by: 'agent' } }
}
