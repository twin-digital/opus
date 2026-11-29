import type { ByteEntry, Id, PropMap } from '@thrashplay/wishem-core'

export const SCRIPT_EVENTS = ['time/advance', 'start', 'enable', 'disable', 'changed', 'reload'] as const
export type ScriptEventType = (typeof SCRIPT_EVENTS)[number]

export type ScriptEvent =
  | { readonly type: 'time/advance'; readonly ms: number; readonly ticks: number; readonly now: number }
  | { readonly type: 'start' | 'enable' | 'disable' | 'reload' }
  | { readonly type: 'changed'; readonly props: readonly string[] }

export type PropValue = string | number | boolean | readonly string[] | undefined

export interface ScriptSelf {
  readonly component: Id
  readonly entity: Id
  readonly componentType: Id
}

export interface ComponentInfo {
  readonly id: Id
  readonly entity: Id
  readonly componentType: Id
  readonly enabled: boolean
  /** No value when the component type has no script. */
  readonly props: Readonly<Record<string, PropValue>> | undefined
}

export interface EntityInfo {
  readonly id: Id
  readonly enabled: boolean
  /** In their order. */
  readonly components: readonly ComponentInfo[]
}

export interface Lookups {
  entity(id: Id): EntityInfo | undefined
  component(id: Id): ComponentInfo | undefined
  /** In the order of the components. Empty for an entity that does not exist. */
  components(entity: Id, componentType: Id): readonly ComponentInfo[]
  /** In the model order. */
  entitiesWith(componentType: Id): readonly EntityInfo[]
  /** The entry of a content hash, or no value when the byte index has no entry or the construct has no byte index. */
  bytes(hash: string): ByteEntry | undefined
}

/** The event of the handler of a custom name. */
export interface CustomEvent<Name extends string = string> {
  readonly type: Name
}

export interface ScriptContext<E extends ScriptEvent | CustomEvent = ScriptEvent> extends Lookups {
  readonly event: E
  readonly self: ScriptSelf
  /** From 0 to less than 1. The same values in a replay. */
  random(): number
}

export type Handler<P, E extends ScriptEvent | CustomEvent = ScriptEvent> = (
  props: Readonly<P>,
  context: ScriptContext<E>,
) => Partial<P> | undefined | void // eslint-disable-line @typescript-eslint/no-invalid-void-type -- a handler can return nothing

/** The handlers of a script. `Custom` lists the custom names. */
export type Script<P = Record<string, PropValue>, Custom extends string = never> = {
  readonly 'time/advance'?: Handler<P, Extract<ScriptEvent, { type: 'time/advance' }>>
  readonly start?: Handler<P, { readonly type: 'start' }>
  readonly enable?: Handler<P, { readonly type: 'enable' }>
  readonly disable?: Handler<P, { readonly type: 'disable' }>
  readonly changed?: Handler<P, Extract<ScriptEvent, { type: 'changed' }>>
  readonly reload?: Handler<P, { readonly type: 'reload' }>
} & { readonly [Name in Custom]?: Handler<P, CustomEvent<Name>> }

export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
}

/** The input of the check: what a loader or a bundle read. */
export interface ScriptSource {
  /** For example `Color`. */
  readonly name: string
  readonly sidecar: unknown
  /** The module namespace of the code file. */
  readonly code: unknown
}

export interface LoadedScript {
  readonly name: string
  readonly componentType: Id
  readonly props: PropMap
  /** Each own key of the default export whose value is a function. */
  readonly handlers: Readonly<Record<string, Handler<Record<string, PropValue>>>>
}

/** The scripts of one load of a folder. */
export interface ScriptSet {
  readonly scripts: readonly LoadedScript[]
  /** One digest for each name of a script. Empty for a set that a bundle or a test gives. */
  readonly digests: Readonly<Record<string, string>>
  /** SHA-256 of the lines `<name>:<digest>`, in the order of the names. `""` for a set with no digests. */
  readonly digest: string
}

export class ScriptError extends Error {
  override name = 'ScriptError'
}
