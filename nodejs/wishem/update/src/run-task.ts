import type { Component, ComponentTypeDefinition, Id, Model, PropMap, ReferenceScope } from '@thrashplay/wishem-core'
import type { JoinedState } from '@thrashplay/wishem-hub'
import {
  createLookups,
  errorText,
  type CustomEvent,
  type LoadedScript,
  type ScriptEvent,
  type ScriptRefs,
  type ScriptSelf,
  type TaskBytes,
  type TaskContext,
  type TaskFetch,
  type TaskModel,
  type TaskSignal,
} from '@thrashplay/wishem-scripts'
import { createEachImage, type ImageCache, type ImageCounts } from './each-image.js'
import { frozenValues } from './event-values.js'
import type { TaskEntry } from './part.js'
import { createRef } from './through.js'

export { createImageCache } from './each-image.js'
export type { ImageCache, ImageCacheValue, ImageCounts } from './each-image.js'

declare const AbortSignal: { any: (signals: TaskSignal[]) => TaskSignal }
declare const crypto: { randomUUID: () => string }

/**
 * What a task gives: the result (no value for a task with no writes), or the text of an error. `images` is in the result
 * of a run that called `eachImage`.
 */
export type TaskOutcome = { result: Record<string, unknown> | undefined; images?: ImageCounts } | { error: string }

/**
 * One task to run: the component, its mark, and the joined state after the input of the mark.
 */
export interface TaskRequest {
  component: Id
  mark: TaskEntry
  state: JoinedState
}

/**
 * The services that a task process gives to the context of a task.
 */
export interface TaskServices {
  bytes: TaskBytes
  /**
   * The raw `fetch` of the process. `runTask` adds the signal of the task.
   */
  fetch: TaskFetch
  /**
   * The `AbortSignal` of the runtime.
   */
  signal: TaskSignal
  progress: (message: string) => void
  /**
   * The model service of the host. Default: none, so an ask of a script with `model: true` fails with
   * `NO_MODEL_SERVICE`.
   */
  model?: TaskModel
  /**
   * The values of the declared secrets, by name. Default: none.
   */
  secrets?: Readonly<Record<string, string>>
  /**
   * The cache of `eachImage`, and the digest of the script. Default: no cache.
   */
  images?: { cache: ImageCache; version: string }
}

/**
 * The error text of a declared secret that the secret store does not hold.
 */
export const SECRET_MISSING = (name: string): string => `The secret "${name}" is not in the secret store.`

/**
 * The error text of an ask of a script with `model: true` when the host has no model service.
 */
export const NO_MODEL_SERVICE = 'This host has no model service.'

const NO_MODEL: TaskModel = {
  criteriaMark: 'none',
  ask: () => Promise.reject(new Error(NO_MODEL_SERVICE)),
}

/**
 * The error text of a `fetch` of a context whose task ended.
 */
export const TASK_ENDED = 'The task ended, so it cannot use the network.'

export interface RunTaskOptions {
  /**
   * The IDs of the parts that hold the target models of a reference, in the order of the scope. Default: none.
   */
  targets?: readonly string[]
  /**
   * Runs the code of a script. Default: `(script, body) => body()`.
   */
  inScript?: <T>(script: LoadedScript, body: () => T) => T
  /**
   * Gives the prop map of the script of a component type, or no value for a type with no script. Default: the prop map
   * of the script of the task only.
   */
  propMapOf?: (componentType: Id) => PropMap | undefined
}

const NOT_JSON = 'The task gives a value that is not JSON data.'

const EMPTY: Model = { assets: [], definitions: [], entities: [] }

const isModel = (value: unknown): value is Model =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Model).entities) &&
  Array.isArray((value as Model).definitions)

const isPlain = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

/**
 * True for a value that a JSON copy gives back unchanged.
 */
const isJsonData = (value: unknown, path: readonly unknown[] = []): boolean => {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return true
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
  }
  if (typeof value !== 'object' || path.includes(value)) {
    return false
  }
  const next = [...path, value]
  if (Array.isArray(value)) {
    return value.every((item) => isJsonData(item, next))
  }
  return isPlain(value) && Object.values(value).every((item) => isJsonData(item, next))
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && isPlain(value)

/**
 * Copies `value` with `null` in place of `undefined` at the value of an own key (but `through` and `newAssets`) and at
 * the value of a name of `through.<prop>`. Gives `{ error }` for a `null` of the script at these places.
 */
const clearsOf = (value: Record<string, unknown>): { copy: Record<string, unknown> } | { error: string } => {
  const copy: Record<string, unknown> = {}
  for (const [name, item] of Object.entries(value)) {
    if (name === 'newAssets') {
      copy[name] = item
    } else if (name !== 'through') {
      if (item === null) {
        return { error: `The value of the prop "${name}" is not a prop value.` }
      }
      copy[name] = item ?? null
    } else if (isRecord(item)) {
      const through: Record<string, unknown> = {}
      for (const [prop, fields] of Object.entries(item)) {
        if (!isRecord(fields)) {
          through[prop] = fields
          continue
        }
        const next: Record<string, unknown> = {}
        for (const [field, fieldValue] of Object.entries(fields)) {
          if (fieldValue === null) {
            return { error: `The value of "through.${prop}.${field}" is not a prop value.` }
          }
          next[field] = fieldValue ?? null
        }
        through[prop] = next
      }
      copy[name] = through
    } else {
      copy[name] = item
    }
  }
  return { copy }
}

const checkResult = (value: unknown): TaskOutcome => {
  if (value === undefined) {
    return { result: undefined }
  }
  if (!isRecord(value)) {
    return { error: NOT_JSON }
  }
  const cleared = clearsOf(value)
  if ('error' in cleared) {
    return cleared
  }
  return isJsonData(cleared.copy) ? { result: cleared.copy } : { error: NOT_JSON }
}

/**
 * Makes the function that gives the cache key of one item. The key holds each prop of the mark but a list of images
 * and a reference.
 */
const imageKeyOf = (
  script: LoadedScript,
  definition: ComponentTypeDefinition,
  props: TaskEntry['props'],
  event: string,
  version: string,
): ((parts: readonly unknown[]) => string) => {
  const options = Object.keys(props)
    .sort()
    .filter((name) => {
      const type = definition.fields.find((field) => field.id === script.props[name])?.type
      return type !== 'image-list' && type !== 'component'
    })
    .map((name) => [name, props[name]])
  return (parts) => JSON.stringify([script.name, version, event, ...parts, options])
}

/**
 * Runs the handler of one task. The context reads the joined state of the request, takes `bytes`, `signal`, and
 * `progress` from the services, and makes random IDs with `newId`. The context has no `random`, no handle on the hub,
 * and no lookup `bytes(hash)`. `eachImage` uses the cache of `services.images`. The outcome of a successful run that
 * called it has the counts in `images`. `sidecar` of the context holds the prop names, the key `stage`, and the code hash of `script`.
 *
 * `fetch` of the context calls `services.fetch` with a signal that aborts with the signal of the task or of the call.
 * After the handler settles, it sends no request and rejects with `TASK_ENDED`.
 *
 * A thrown value gives `{ error }` with its text. `undefined` of an own prop, or of a name of `through.<prop>`, clears
 * a field: the result has `null` there, and a `null` of the script there gives `{ error }`. A result that is not
 * `undefined` or an object that a JSON copy gives back unchanged (after this change of `undefined`) gives `{ error }`
 * with the text `The task gives a value that is not JSON data.`
 */
export const runTask = async (
  script: LoadedScript,
  request: TaskRequest,
  services: TaskServices,
  options: RunTaskOptions = {},
): Promise<TaskOutcome> => {
  const inScript = options.inScript ?? (<T>(_script: LoadedScript, body: () => T): T => body())
  const { component, mark, state } = request
  const { event } = mark
  if (event === null) {
    return { error: 'The entry has no event.' }
  }
  const handler = Object.hasOwn(script.handlers, event.type) ? script.handlers[event.type] : undefined
  if (typeof handler !== 'function') {
    return { error: `The script ${script.name} has no handler for the event "${event.type}".` }
  }

  const values = services.secrets ?? {}
  const secrets: Record<string, string> = {}
  for (const name of script.secrets ?? []) {
    if (!Object.hasOwn(values, name)) {
      return { error: SECRET_MISSING(name) }
    }
    secrets[name] = values[name]
  }

  const targets = options.targets ?? []
  const entries = Object.entries(state).filter((entry): entry is [string, Model] => isModel(entry[1]))
  const owner = entries.find(
    ([id, model]) =>
      !targets.includes(id) && model.entities.some((entity) => entity.components.some((c) => c.id === component)),
  )
  const model = owner?.[1] ?? EMPTY
  const scope: ReferenceScope = [
    ...(owner === undefined ? [] : [{ store: owner[0], model }]),
    ...targets.flatMap((id) => (isModel(state[id]) ? [{ store: id, model: state[id] }] : [])),
  ]
  const propMapOf =
    options.propMapOf ?? ((componentType: Id) => (componentType === script.componentType ? script.props : undefined))
  const lookups = createLookups(model, propMapOf)

  const current: Component | undefined = model.entities
    .flatMap((entity) => entity.components)
    .find((candidate) => candidate.id === component)
  const definition: ComponentTypeDefinition = model.definitions.find(
    (candidate) => candidate.id === script.componentType,
  ) ?? { id: script.componentType, label: script.componentType, fields: [] }
  const self: ScriptSelf = Object.freeze({ component, entity: mark.entity, componentType: script.componentType })
  let ended = false
  // `async`: each failure is a rejection.
  const fetch: TaskFetch = async (input, init) => {
    if (ended) {
      throw new Error(TASK_ENDED)
    }
    const own = init?.signal as TaskSignal | null | undefined
    const signal = own === undefined || own === null ? services.signal : AbortSignal.any([services.signal, own])
    return services.fetch(input, { ...init, signal })
  }
  const { images } = services
  const { eachImage, counts } = createEachImage({
    bytes: services.bytes,
    signal: services.signal,
    ...(images === undefined ?
      {}
    : {
        cached: { cache: images.cache, keyOf: imageKeyOf(script, definition, mark.props, event.type, images.version) },
      }),
  })
  const context: TaskContext<ScriptEvent | CustomEvent, ScriptRefs, string> = Object.freeze({
    entity: (id: Id) => lookups.entity(id),
    component: (id: Id) => lookups.component(id),
    components: (entity: Id, componentType: Id) => lookups.components(entity, componentType),
    entitiesWith: (componentType: Id) => lookups.entitiesWith(componentType),
    assetComponent: (asset: Id, componentType: Id) => lookups.assetComponent(asset, componentType),
    // A process boundary loses the null prototype and the freeze of the values.
    event: 'values' in event ? Object.freeze({ type: event.type, values: frozenValues(event.values) }) : event,
    self,
    sidecar: Object.freeze({
      props: Object.keys(script.props),
      ...(script.stage === undefined ? {} : { stage: script.stage }),
      code: script.code,
    }),
    ref: current === undefined ? () => undefined : createRef(scope, script, definition, current),
    bytes: services.bytes,
    eachImage,
    secrets: Object.freeze(secrets),
    ...(script.model === true ? { model: services.model ?? NO_MODEL } : {}),
    fetch,
    signal: services.signal,
    progress: services.progress,
    newId: (kind: 'asset' | 'component') => `${kind === 'asset' ? 'a' : 'c'}_${crypto.randomUUID()}`,
  })

  let value: unknown
  try {
    value = await inScript(script, () => handler(mark.props, context as never) as unknown)
  } catch (error) {
    // Set before `errorText`, which runs code of the script.
    ended = true
    return { error: inScript(script, () => errorText(error)) }
  }
  ended = true
  const outcome = inScript(script, () => checkResult(value))
  const counted = counts()
  return 'error' in outcome || counted === undefined ? outcome : { ...outcome, images: counted }
}
