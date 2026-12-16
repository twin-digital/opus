import type { ByteEntry, Id, ImageItem, PropMap } from '@thrashplay/wishem-core'
import type { Task } from './task.js'

export const SCRIPT_EVENTS = ['time/advance', 'start', 'enable', 'disable', 'changed', 'reload'] as const
export type ScriptEventType = (typeof SCRIPT_EVENTS)[number]

export type ScriptEvent =
  | { readonly type: 'time/advance'; readonly ms: number; readonly ticks: number; readonly now: number }
  | { readonly type: 'start' | 'enable' | 'disable' | 'reload' }
  | { readonly type: 'changed'; readonly props: readonly string[] }

export type PropValue = string | number | boolean | readonly string[] | readonly ImageItem[] | undefined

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
  /**
   * No value when the component type has no script.
   */
  readonly props: Readonly<Record<string, PropValue>> | undefined
}

export interface EntityInfo {
  readonly id: Id
  readonly enabled: boolean
  /**
   * In their order.
   */
  readonly components: readonly ComponentInfo[]
}

/**
 * A component of an asset.
 */
export interface AssetComponentInfo {
  readonly id: Id
  readonly asset: Id
  readonly componentType: Id
  /**
   * The value of each field by its label. A field with no value has no key.
   */
  readonly fields: Readonly<Record<string, PropValue>>
}

export interface Lookups {
  entity(id: Id): EntityInfo | undefined
  component(id: Id): ComponentInfo | undefined
  /**
   * In the order of the components. Empty for an entity that does not exist.
   */
  components(entity: Id, componentType: Id): readonly ComponentInfo[]
  /**
   * In the model order.
   */
  entitiesWith(componentType: Id): readonly EntityInfo[]
  /**
   * The entry of a content hash, or no value when the byte index has no entry or the construct has no byte index.
   */
  bytes(hash: string): ByteEntry | undefined
  /**
   * The first enabled component of the type in the enabled asset, or no value.
   */
  assetComponent(asset: Id, componentType: Id): AssetComponentInfo | undefined
}

export type EventValue = string | number | boolean

/**
 * The values of a custom event, by their names.
 */
export type EventValues = Readonly<Partial<Record<string, EventValue>>>

/**
 * The event of the handler of a custom name.
 */
export interface CustomEvent<Name extends string = string> {
  readonly type: Name
  readonly values: EventValues
}

/**
 * The props of the target of one `component` prop, by the names of the requirement.
 */
export type RefProps = Readonly<Record<string, PropValue>>

/**
 * The default type of the references of a script: each `component` prop gives its `RefProps`.
 */
export type ScriptRefs = Readonly<Record<string, RefProps>>

export interface ScriptContext<
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
> extends Lookups {
  readonly event: E
  readonly self: ScriptSelf
  /**
   * From 0 to less than 1. The same values in a replay.
   */
  random(): number
  /**
   * The props of the target of the `component` prop `name`, by the names of the requirement. No value when the field
   * has no value or the reference is not valid.
   */
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
}

type Through<R extends object> = { readonly [K in keyof R]?: Partial<R[K]> }

/**
 * The result of a handler: the own props that it changes, and the props of each target that it writes. It is an object
 * whose built-in `Object.prototype.toString` gives `[object Object]` (any class). It is not an array, a `Date`, an
 * `Error`, a `RegExp`, a function, a `Map`, or an object with another `Symbol.toStringTag`, but a `Map` with the tag
 * `Object` is accepted. A `P` with an index signature
 * (an untyped script) also allows `through` beside the props.
 */
export type HandlerResult<P, R extends object = ScriptRefs> =
  string extends keyof P ? Readonly<Record<string, PropValue | Through<R>>> & { readonly through?: Through<R> }
  : Partial<P> & { readonly through?: Through<R> }

/**
 * A component of a new asset. The keys of `fields` are field IDs.
 */
export interface ResultAssetComponent {
  readonly id: string
  readonly type: string
  readonly enabled?: boolean
  readonly fields: Readonly<Record<string, Exclude<PropValue, undefined>>>
}

/**
 * A new asset of the result of a task.
 */
export interface ResultAsset {
  readonly id: string
  /**
   * `true`: the asset goes into the product. Only a task of a workbench with a product.
   */
  readonly product?: boolean
  readonly enabled?: boolean
  readonly components: readonly ResultAssetComponent[]
}

/**
 * The result of a task: a `HandlerResult` that can also hold new assets.
 *
 * ```ts
 * const id = newId('asset')
 * return { newAssets: [{ id, components: [{ id: newId('component'), type: IMAGE, fields: { [F_IMAGE]: hash } }] }] }
 * ```
 */
export type TaskResult<P, R extends object = ScriptRefs> =
  string extends keyof P ?
    Readonly<Record<string, PropValue | Through<R> | readonly ResultAsset[]>> & {
      readonly through?: Through<R>
      readonly newAssets?: readonly ResultAsset[]
    }
  : HandlerResult<P, R> & { readonly newAssets?: readonly ResultAsset[] }

export type Handler<P, E extends ScriptEvent | CustomEvent = ScriptEvent, R extends object = ScriptRefs> = (
  props: Readonly<P>,
  context: ScriptContext<E, R>,
) => HandlerResult<P, R> | undefined | void // eslint-disable-line @typescript-eslint/no-invalid-void-type -- a handler can return nothing

/**
 * The handlers of a script. `Custom` lists the custom names. `R` types the references.
 */
export type Script<
  P = Record<string, PropValue>,
  Custom extends string = never,
  R extends object = ScriptRefs,
  S extends string = never,
> = {
  readonly 'time/advance'?:
    | Handler<P, Extract<ScriptEvent, { type: 'time/advance' }>, R>
    | Task<P, Extract<ScriptEvent, { type: 'time/advance' }>, R, S>
  readonly start?: Handler<P, { readonly type: 'start' }, R> | Task<P, { readonly type: 'start' }, R, S>
  readonly enable?: Handler<P, { readonly type: 'enable' }, R> | Task<P, { readonly type: 'enable' }, R, S>
  readonly disable?: Handler<P, { readonly type: 'disable' }, R> | Task<P, { readonly type: 'disable' }, R, S>
  readonly changed?:
    Handler<P, Extract<ScriptEvent, { type: 'changed' }>, R> | Task<P, Extract<ScriptEvent, { type: 'changed' }>, R, S>
  readonly reload?: Handler<P, { readonly type: 'reload' }, R> | Task<P, { readonly type: 'reload' }, R, S>
} & {
  readonly [Name in Custom]?: Handler<P, CustomEvent<Name>, R> | Task<P, CustomEvent<Name>, R, S>
}

/**
 * The key `stage` of a script sidecar: the script is the script of a stage type.
 */
export interface StageSidecar {
  /**
   * The prop names that hold state and that are not settings.
   */
  readonly state?: readonly string[]
  /**
   * The price of one run in US dollars. The secrets of the script decide if the stage costs money.
   */
  readonly cost?: number
  readonly from?: string
  /**
   * The stage works on each picture alone.
   */
  readonly each?: boolean
  /**
   * The label of the run button of a stage that costs money. At most 24 characters.
   */
  readonly action?: string
  /**
   * The prop names of the `image-list` settings that hold reference pictures.
   */
  readonly references?: readonly string[]
}

export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
  /**
   * The names of the declared secrets. No value: none.
   */
  readonly secrets?: readonly string[]
  /**
   * `true`: the script asks the model service of its host, and its task costs money. No value: it does not.
   */
  readonly model?: true
  /**
   * No value: the component type is not a stage type.
   */
  readonly stage?: StageSidecar
}

/**
 * The object that keys the asynchronous errors of the code of one script and one load.
 */
export interface ScriptScope {
  /**
   * The name of the script.
   */
  readonly name: string
}

/**
 * The input of the check: what a loader or a bundle read.
 */
export interface ScriptSource {
  /**
   * For example `Color`.
   */
  readonly name: string
  /**
   * The scope of the code that the loader ran for this source. No value: the source is the scope.
   */
  readonly scope?: ScriptScope
  readonly sidecar: unknown
  /**
   * The module namespace of the code file.
   */
  readonly code: unknown
}

export interface LoadedScript {
  readonly name: string
  /**
   * The scope of the load that gave the script. No value: the script is the scope.
   */
  readonly scope?: ScriptScope
  readonly componentType: Id
  readonly props: PropMap
  /**
   * The code hash of the script (`codeHash`), from the files of its load. Empty for a script that a bundle or a test
   * gives.
   */
  readonly code: string
  /**
   * The names of the declared secrets, in the order of the sidecar. No value: none.
   */
  readonly secrets?: readonly string[]
  /**
   * The key `model` of the sidecar. No value: the script has no model service.
   */
  readonly model?: true
  /**
   * The key `stage` of the sidecar. No value: the script is not the script of a stage type.
   */
  readonly stage?: StageSidecar
  /**
   * Each own key of the default export whose value is a function.
   */
  readonly handlers: Readonly<Record<string, Handler<Record<string, PropValue>>>>
}

/**
 * The scripts of one load of a folder.
 */
export interface ScriptSet {
  readonly scripts: readonly LoadedScript[]
  /**
   * One digest for each name of a script. Empty for a set that a bundle or a test gives.
   */
  readonly digests: Readonly<Record<string, string>>
  /**
   * The digest of the files of the scripts folder alone, the kind of `codeDigests`: SHA-256 of the lines
   * `<name>:<digest>`, in the order of the names. A built-in script is not in it. `""` for a set with no digests.
   */
  readonly digest: string
  /**
   * One text for each script of the scripts folder that a built-in script keeps out. No value: none.
   */
  readonly problems?: readonly string[]
}

export class ScriptError extends Error {
  override name = 'ScriptError'
  /**
   * The real folder of the product package whose code caused the error, or `undefined`.
   */
  readonly packageFolder: string | undefined

  constructor(message: string, options: { packageFolder?: string | undefined } = {}) {
    super(message)
    this.packageFolder = options.packageFolder
  }
}
