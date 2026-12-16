import { TIME_ID } from '@thrashplay/wishem-clock'
import { isEqual, type ByteIndexPart, type Id, type Model, type PropMap } from '@thrashplay/wishem-core'
import { InputRefusedError, type ApplyContext, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import {
  createLookups,
  createRandom,
  errorText,
  changedScripts,
  taskOptions,
  type CustomEvent,
  type LoadedScript,
  type Lookups,
  type ScriptContext,
  type ScriptEvent,
  type ScriptSet,
} from '@thrashplay/wishem-scripts'
import { changedProps, eventsOf, liveComponents, retypedComponents, type ComponentEvent } from './events.js'
import { errorLine } from './error-line.js'
import { frozenValues } from './event-values.js'
import { needsPerson } from './needs-person.js'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import {
  SET_RUNNING,
  TASKS_ID,
  TASKS_RESULT,
  TICK,
  UPDATE_ID,
  UPDATE_RELOAD,
  UPDATE_RELOAD_FAILED,
  UPDATE_RESUME,
  UPDATE_SEND,
  UPDATE_START,
  updateInputTypes,
} from './names.js'
import { sendEvent } from './send.js'
import { ReferenceWriteError, TaskCycleError, createRef } from './through.js'
import { createWritesStore } from './write-store.js'
import { waitingScripts } from './waiting.js'
import { componentOf, createWriteSession, madeOf, writeResult, type WriteSession } from './task-result.js'
import type {
  MissedEvents,
  ScriptFault,
  StoreWrite,
  TaskEntry,
  TaskMade,
  TaskMark,
  TaskOutcomeRecord,
  TasksPart,
  UpdatePart,
  WaitingScript,
} from './part.js'

export { UPDATE_ID, UPDATE_RELOAD, UPDATE_RELOAD_FAILED, UPDATE_RESUME, UPDATE_SEND, UPDATE_START } from './names.js'
export { createWritesStore } from './write-store.js'
export type { WritesStoreOptions } from './write-store.js'
export { ReferenceWriteError, TaskCycleError } from './through.js'

export interface UpdateOptions {
  store: ModelSubsystem<Model>
  /**
   * Default: none. Makes a library with one version and the digest `""`. Not with `library`.
   */
  scripts?: readonly LoadedScript[]
  /**
   * The sets of scripts of the process. The first part has its version 1.
   */
  library?: ScriptLibrary
  /**
   * The ID of a byte index that is earlier in the order of the hub. Default: none. Gives `context.bytes` its entries.
   */
  byteIndex?: string
  /**
   * Runs the code of a script (handler, reads of its result, text of its error). Default: `(script, body) => body()`.
   */
  inScript?: <T>(script: LoadedScript, body: () => T) => T
  /**
   * The other stores whose models a `component` field of the store can name, in the order of the scope. Default: none.
   */
  targets?: readonly ModelSubsystem<Model>[]
  /**
   * What an error of a write through a reference does: a fault (default), or a refusal of the input.
   */
  invalidReference?: 'fault' | 'refuse'
  /**
   * True for the source of an action of a person. With it, only an `update/send` of such a source starts a task of a
   * script with a secret. Default: none, so each input starts the tasks.
   */
  readonly isPerson?: (source: string) => boolean
}

/**
 * The payload of `update/reload`.
 */
export interface ReloadPayload {
  readonly version: number
  /**
   * The digest of the set of that version in the process that sent the input.
   */
  readonly digest: string
}

/**
 * The payload of `update/reload-failed`.
 */
export interface ReloadFailedPayload {
  readonly message: string
}

/**
 * The scripts of one version, by the type of their component.
 */
interface View {
  readonly version: number
  readonly digest: string
  readonly scripts: ReadonlyMap<Id, LoadedScript>
  readonly propMapOf: (componentType: Id) => PropMap | undefined
}

/**
 * The facts of one tick.
 */
interface Tick {
  readonly ms: number
  readonly ticks: number
  readonly now: number
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * True for a native promise and for each object with a function `then`.
 */
const isThenable = (value: unknown): boolean =>
  value instanceof Promise ||
  ((typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function')

const NO_MARKS: readonly TaskMark[] = []
const NO_VALUES = frozenValues()
const PLAIN_EVENTS = ['start', 'enable', 'disable', 'reload'] as const

const NativePromise = Promise
// eslint-disable-next-line @typescript-eslint/unbound-method
const nativeThen = Promise.prototype.then
const nativeApply = Reflect.apply
const nativeDefine = Reflect.defineProperty
const nativeDescriptor = Reflect.getOwnPropertyDescriptor
const nativeDelete = Reflect.deleteProperty
const nativePrototypeOf = Reflect.getPrototypeOf
// eslint-disable-next-line @typescript-eslint/unbound-method
const nativeToString = Object.prototype.toString

/**
 * True when the built-in `toString` names the value an object (a class instance too). It can throw.
 */
const isObjectResult = (value: unknown): value is Record<string, unknown> =>
  nativeApply(nativeToString, value, []) === '[object Object]'

/**
 * True when the first `constructor` on the prototype chain of the value is a data property that holds the built-in
 * `Promise`.
 */
const hasNativeConstructor = (value: object): boolean => {
  let owner: object | null = value
  while (owner !== null) {
    const descriptor = nativeDescriptor(owner, 'constructor')
    if (descriptor) {
      return descriptor.value === NativePromise
    }
    owner = nativePrototypeOf(owner)
  }
  return false
}

/**
 * Handles the rejection of a native promise with the built-in `then`.
 * During the call, the value has an own `constructor` that is `undefined`, so the engine uses the built-in `Promise` and
 * reads no species of the script. Afterwards the original descriptor of `constructor` is back. When the define fails,
 * the call runs only if the constructor of the value is the built-in `Promise`. The built-in `then` checks the brand
 * of the value, so it has no effect on a value that is not a native promise. The helpers are the built-ins of the load
 * time, because the script can replace the globals.
 *
 * A rejection that this function does not handle is an asynchronous error of the scope of the script. With the option
 * `inScript` and `handleScriptErrors` in the process, it does not end the process. Without them, a `Proxy` with a
 * `getPrototypeOf` or `defineProperty` trap, a promise with a `constructor` that cannot be replaced, and a promise with
 * a null prototype can still end it.
 */
const silence = (value: unknown): void => {
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null) {
    return
  }
  let original: PropertyDescriptor | undefined
  let defined = false
  try {
    original = nativeDescriptor(value, 'constructor')
    defined = nativeDefine(value, 'constructor', { value: undefined, configurable: true, writable: true })
    if (!defined && !hasNativeConstructor(value)) {
      return
    }
    void nativeApply(nativeThen, value, [undefined, () => undefined])
  } catch {
    // The value is not a native promise, or a trap threw.
  } finally {
    if (defined) {
      try {
        if (original) {
          nativeDefine(value, 'constructor', original)
        } else {
          nativeDelete(value, 'constructor')
        }
      } catch {
        // A trap threw.
      }
    }
  }
}

const readTick = (input: RecordedInput, context: ApplyContext): Tick => {
  const time = context.read()[TIME_ID]
  const ticks = isRecord(time) ? time.ticks : undefined
  const now = isRecord(time) ? time.now : undefined
  if (typeof ticks !== 'number' || typeof now !== 'number') {
    throw new InputRefusedError([
      { message: `The joined state has no part "${TIME_ID}" with the numbers ticks and now.`, path: [TIME_ID] },
    ])
  }
  const ms = isRecord(input.payload) ? input.payload.ms : undefined
  return { ms: typeof ms === 'number' ? ms : 0, ticks, now }
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index])

/**
 * The error as a `ReferenceWriteError`, or `undefined` for another value, also one that throws at `instanceof`.
 */
const referenceWriteOf = (error: unknown): ReferenceWriteError | undefined => {
  try {
    return error instanceof ReferenceWriteError ? error : undefined
  } catch {
    return undefined
  }
}

const eventOf = (event: ComponentEvent, tick: Tick | undefined): ScriptEvent | CustomEvent => {
  if (event.event === 'time/advance' && tick) {
    return Object.freeze({ type: 'time/advance', ms: tick.ms, ticks: tick.ticks, now: tick.now })
  }
  if (event.event === 'changed') {
    return Object.freeze({ type: 'changed', props: Object.freeze([...(event.props ?? [])]) })
  }
  const plain = PLAIN_EVENTS.find((type) => type === event.event)
  if (plain !== undefined) {
    return Object.freeze({ type: plain })
  }
  return Object.freeze({ type: event.event, values: event.values ?? NO_VALUES })
}

/**
 * The update subsystem alone (ID `update`). `createUpdate(options)` is
 * `[createUpdateSubsystem(options), createWritesStore(options.store)]`.
 */
export const createUpdateSubsystem = (options: UpdateOptions): ModelSubsystem<UpdatePart> => {
  const { store } = options
  const inScript = options.inScript ?? (<T>(_script: LoadedScript, body: () => T): T => body())
  if (options.library !== undefined && options.scripts !== undefined) {
    throw new TypeError('createUpdate takes the option scripts or the option library, not both.')
  }
  const library = options.library ?? createScriptLibrary({ scripts: options.scripts ?? [], digests: {}, digest: '' })
  const views = new Map<number, View>()
  const viewOf = (version: number, set: ScriptSet): View => {
    let view = views.get(version)
    if (view === undefined) {
      const scripts = new Map(set.scripts.map((script) => [script.componentType, script]))
      view = { version, digest: set.digest, scripts, propMapOf: (componentType) => scripts.get(componentType)?.props }
      views.set(version, view)
    }
    return view
  }
  const waits = new WeakMap<Model['definitions'], Map<number, readonly WaitingScript[]>>()
  const waitingOf = (model: Model, view: View): readonly WaitingScript[] => {
    const byVersion = waits.get(model.definitions) ?? new Map<number, readonly WaitingScript[]>()
    waits.set(model.definitions, byVersion)
    const items = byVersion.get(view.version) ?? waitingScripts(model, view.scripts.values())
    byVersion.set(view.version, items)
    return items
  }
  const types = updateInputTypes(store.inputs)
  const storeTypes = new Set(store.inputs)

  const targets = options.targets ?? []
  const stores = new Map<string, ModelSubsystem<Model>>([[store.id, store], ...targets.map((t) => [t.id, t] as const)])

  const tasksOf = (context: ApplyContext): TasksPart => (context.read()[TASKS_ID] ?? {}) as TasksPart

  /**
   * Runs the handlers of the events of one input. Gives the model, the writes, and the marks, or the first fault.
   */
  const runHandlers = (
    events: readonly ComponentEvent[],
    start: Model,
    input: RecordedInput,
    context: ApplyContext,
    tick: Tick | undefined,
    view: View,
    chain?: { readonly session: WriteSession; readonly path: readonly Id[] },
  ): { model: Model; writes: StoreWrite[]; marks: TaskMark[]; fault?: Omit<ScriptFault, 'seq'> } => {
    const { scripts, propMapOf } = view
    const waiting = new Set(waitingOf(start, view).map((item) => item.componentType))
    const marks: TaskMark[] = []
    const working = tasksOf(context)
    const byteEntries =
      options.byteIndex === undefined ? undefined : (context.read()[options.byteIndex] as ByteIndexPart)
    let lookups: Lookups | undefined
    const session =
      chain?.session ??
      createWriteSession({
        store,
        stores,
        targets,
        start,
        input,
        context,
      })
    let counted = session.writes.length
    for (const event of events) {
      if (session.writes.length !== counted) {
        counted = session.writes.length
        lookups = undefined
      }
      if (waiting.has(event.componentType)) {
        continue
      }
      const script = scripts.get(event.componentType)
      const handler = script?.handlers[event.event]
      if (script === undefined || handler === undefined) {
        continue
      }
      lookups ??= createLookups(session.model, propMapOf, byteEntries)
      const current = componentOf(session.model, event.component)
      if (current === undefined) {
        continue
      }
      const settings = taskOptions(handler)
      if (settings !== undefined) {
        const gated =
          options.isPerson !== undefined &&
          needsPerson(script) &&
          (input.type !== UPDATE_SEND || !options.isPerson(input.source))
        if (
          !gated &&
          (chain !== undefined || (working[event.component] as TaskEntry | undefined)?.status !== 'working') &&
          !marks.some((mark) => mark.component === event.component)
        ) {
          marks.push({
            component: event.component,
            entity: event.entity,
            script: script.name,
            event: eventOf(event, tick),
            props: { ...lookups.component(event.component)?.props },
            version: view.version,
            digest: view.digest,
            ...settings,
            seq: input.seq,
            path: [...(chain?.path ?? []), event.component],
            ...(script.secrets === undefined || script.secrets.length === 0 ? {} : { secrets: [...script.secrets] }),
          })
        }
        continue
      }
      const definition = session.model.definitions.find((candidate) => candidate.id === event.componentType) ?? {
        id: event.componentType,
        label: event.componentType,
        fields: [],
      }
      const scriptContext: ScriptContext<ScriptEvent | CustomEvent> = Object.freeze({
        ...lookups,
        event: eventOf(event, tick),
        self: Object.freeze({
          component: event.component,
          entity: event.entity,
          componentType: event.componentType,
        }),
        random: createRandom(input.seq, event.component),
        ref: createRef(session.scope(), script, definition, current),
      })
      const props = lookups.component(event.component)?.props ?? Object.freeze({})
      const fault = inScript(script, (): Omit<ScriptFault, 'seq'> | undefined => {
        try {
          // `LoadedScript.handlers` has no type for the handler of a custom name.
          const result = handler(props, scriptContext as ScriptContext)
          if (result === undefined) {
            return undefined
          }
          if (isThenable(result)) {
            silence(result)
            throw new TypeError('The handler gives a promise.')
          }
          if (!isObjectResult(result)) {
            throw new TypeError('The handler gives no object.')
          }
          writeResult(session, result, script, event.component, current, definition)
          return undefined
        } catch (error) {
          const write = referenceWriteOf(error)
          if (write !== undefined && options.invalidReference === 'refuse' && input.type !== UPDATE_START) {
            throw new InputRefusedError([
              {
                message: `The script ${script.name} cannot write through the reference "${write.prop}" of the component ${event.component}: ${write.detail}.`,
                path: ['through', event.component, write.prop],
              },
            ])
          }
          const line = errorLine(error, `${script.name}.ts`)
          return {
            script: script.name,
            event: event.event,
            entity: event.entity,
            component: event.component,
            message: errorText(error),
            ...(line === undefined ? {} : { line }),
            ...(write === undefined ? {} : { reference: write.prop }),
          }
        }
      })
      if (fault !== undefined) {
        return { model: start, writes: [], marks: [], fault }
      }
    }
    return { model: session.model, writes: session.writes, marks }
  }

  const refusal = (message: string, path?: readonly string[]) =>
    new InputRefusedError([path === undefined ? { message } : { message, path: [...path] }])
  const notLoaded = (version: number) => `The version ${version} of the scripts is not loaded in this process.`
  const otherCode = (version: number) =>
    `The version ${version} of the scripts in this process is not the version of the record.`

  const holdMessage = (fault: ScriptFault) => `A fault of the script ${fault.script} holds the construct.`

  /**
   * The input of the store while a fault is held: no handler, and `missed` keeps the change.
   */
  const hold = (
    part: UpdatePart,
    fault: ScriptFault,
    input: RecordedInput,
    context: ApplyContext,
    { propMapOf }: View,
    keep: (after: Model) => void,
  ): UpdatePart => {
    if (!storeTypes.has(input.type)) {
      throw new InputRefusedError([{ message: holdMessage(fault) }])
    }
    const before = context.read()[store.id] as Model
    const after = store.apply(before, input, context)
    keep(after)
    const missed = part.missed ?? { live: [], changed: {}, reloaded: [], corrected: [] }
    const types = new Map(after.entities.flatMap((entity) => entity.components.map((c) => [c.id, c.type] as const)))
    const retyped = retypedComponents(before, after)
    const kept = (id: Id) => types.has(id) && !retyped.has(id)
    const live = missed.live.filter(kept)
    const started = part.started.filter(kept)
    const changed: Record<Id, readonly string[]> = {}
    const found = changedProps(before, after, propMapOf)
    for (const id of live) {
      const old = missed.changed[id] as readonly string[] | undefined
      const added = found[id] as readonly string[] | undefined
      const map = propMapOf(types.get(id) as Id)
      const names =
        old === undefined && added === undefined ?
          []
        : Object.keys(map ?? {}).filter((name) => old?.includes(name) === true || added?.includes(name) === true)
      if (names.length > 0) {
        changed[id] = names
      }
    }
    const next: MissedEvents = { live, changed, reloaded: missed.reloaded, corrected: missed.corrected }
    if (sameList(live, missed.live) && sameList(started, part.started) && isEqual(changed, missed.changed)) {
      return part
    }
    return { ...part, started, missed: next, writes: [] }
  }

  /**
   * `time/set-running` with `running: true` while a fault is held: sends the held events.
   */
  const clear = (part: UpdatePart, input: RecordedInput, context: ApplyContext, view: View): UpdatePart => {
    const model = context.read()[store.id] as Model
    const missed = part.missed ?? { live: [], changed: {}, reloaded: [], corrected: [] }
    const result = eventsOf({
      begun: part.begun,
      started: part.started,
      live: new Set(missed.live),
      model,
      changed: missed.changed,
      tick: false,
      reloaded: new Set(
        [...view.scripts.values()]
          .filter((script) => missed.reloaded.includes(script.name))
          .map((script) => script.componentType),
      ),
    })
    const handled = runHandlers(result.events, model, input, context, undefined, view)
    if (handled.fault) {
      return {
        ...part,
        fault: { ...handled.fault, seq: input.seq },
        missed: { ...missed, corrected: [] },
        writes: [],
      }
    }
    const started = sameList(result.started, part.started) ? part.started : result.started
    return { ...part, started, fault: null, missed: null, writes: handled.writes, marks: handled.marks }
  }

  /**
   * `update/send`: runs the handler of a custom name for one component, or marks it as a task.
   */
  const send = (part: UpdatePart, input: RecordedInput, context: ApplyContext, view: View): UpdatePart => {
    const model = context.read()[store.id] as Model
    const person = options.isPerson?.(input.source) ?? true
    const event = sendEvent(input.payload, model, part.begun, view.scripts, tasksOf(context), person)
    const handled = runHandlers([event], model, input, context, undefined, view)
    if (handled.fault) {
      const live = liveComponents(model)
      return {
        ...part,
        fault: { ...handled.fault, seq: input.seq },
        missed: { live: part.started.filter((id) => live.has(id)), changed: {}, reloaded: [], corrected: [] },
        writes: [],
      }
    }
    if (part.writes.length === 0 && handled.writes.length === 0 && handled.marks.length === 0) {
      return part
    }
    return { ...part, writes: handled.writes, marks: handled.marks }
  }

  /**
   * `tasks/result`: applies the result of a task as the writes of one input. Gives the outcome in `taskResult`.
   */
  const taskResult = (part: UpdatePart, input: RecordedInput, context: ApplyContext, view: View): UpdatePart => {
    const payload = input.payload
    if (!isRecord(payload) || typeof payload.component !== 'string') {
      throw refusal('The payload of tasks/result has no string component.', ['payload', 'component'])
    }
    if (typeof payload.seq !== 'number') {
      throw refusal('The payload of tasks/result has no number seq.', ['payload', 'seq'])
    }
    const { component, seq } = payload as { component: Id; seq: number }
    const { result, error } = payload as { result?: unknown; error?: unknown }
    if (error !== undefined && typeof error !== 'string') {
      throw refusal('The payload of tasks/result has an error that is not a string.', ['payload', 'error'])
    }
    if (result !== undefined && (!isRecord(result) || Array.isArray(result))) {
      throw refusal('The payload of tasks/result has a result that is not an object.', ['payload', 'result'])
    }
    const entry = tasksOf(context)[component] as TaskEntry | undefined
    if (entry?.status !== 'working' || entry.seq !== seq) {
      throw refusal(`The component ${component} has no working task with the sequence number ${seq}.`, ['payload'])
    }
    const { path } = payload as { path?: unknown }
    if (path !== undefined && !(Array.isArray(path) && sameList(path as string[], entry.path))) {
      throw refusal(`The path of the task result of the component ${component} is not the path of its task.`, [
        'payload',
        'path',
      ])
    }
    const done = (
      outcome: string | null,
      writes: readonly StoreWrite[] = [],
      marks: readonly TaskMark[] = NO_MARKS,
      cycle: TaskOutcomeRecord['cycle'] = null,
      made: TaskMade | null = null,
    ): UpdatePart => ({
      ...part,
      writes: [...writes],
      marks: marks.length === 0 ? NO_MARKS : marks,
      taskResult: { seq, component, error: outcome, cycle, made },
    })
    if (part.fault !== null) {
      return done(holdMessage(part.fault))
    }
    if (error !== undefined) {
      return done(error)
    }
    const model = context.read()[store.id] as Model
    const current = componentOf(model, component)
    const script = current === undefined ? undefined : view.scripts.get(current.type)
    if (result === undefined) {
      return done(null, [], NO_MARKS, null, madeOf(entry, script, result))
    }
    if (current === undefined || script === undefined) {
      return done(
        current === undefined ?
          `The component ${component} is not in the model.`
        : `The component type ${current.type} has no script.`,
      )
    }
    const definition = model.definitions.find((candidate) => candidate.id === current.type) ?? {
      id: current.type,
      label: current.type,
      fields: [],
    }
    const session = createWriteSession({ store, stores, targets, start: model, input, context })
    try {
      writeResult(session, result, script, component, current, definition, entry.path, {
        newAssets: true,
        clearNull: true,
      })
    } catch (problem) {
      if (problem instanceof TaskCycleError) {
        return done(problem.message, [], NO_MARKS, problem.cycle)
      }
      return done(errorText(problem))
    }
    const made = madeOf(entry, script, result)
    const written = new Set(
      session.writes.flatMap((write) =>
        write.type !== 'add-asset' && write.store === undefined && write.payload.component !== component ?
          [write.payload.component]
        : [],
      ),
    )
    const changed = Object.fromEntries(
      Object.entries(changedProps(model, session.model, view.propMapOf)).filter(([id]) => written.has(id)),
    )
    const events = eventsOf({
      begun: part.begun,
      started: part.started,
      live: liveComponents(model),
      model: session.model,
      changed,
      tick: false,
    }).events.filter((event) => event.event === 'changed')
    if (events.length === 0) {
      return done(null, session.writes, NO_MARKS, null, made)
    }
    const resultWrites = [...session.writes]
    let handled: ReturnType<typeof runHandlers>
    try {
      handled = runHandlers(events, session.model, input, context, undefined, view, { session, path: entry.path })
    } catch (problem) {
      if (problem instanceof InputRefusedError) {
        return done(problem.message)
      }
      throw problem
    }
    if (handled.fault) {
      const live = liveComponents(model)
      const liveIds = session.model.entities
        .flatMap((entity) => entity.components)
        .map((candidate) => candidate.id)
        .filter((id) => part.started.includes(id) && live.has(id))
      return {
        ...done(null, resultWrites, NO_MARKS, null, made),
        fault: { ...handled.fault, seq: input.seq },
        missed: {
          live: liveIds,
          changed: Object.fromEntries(Object.entries(changed).filter(([id]) => liveIds.includes(id))),
          reloaded: [],
          corrected: [],
        },
      }
    }
    return done(null, handled.writes, handled.marks, null, made)
  }

  /**
   * Checks the payload of `update/reload`. Gives the new set and the names of the changed scripts.
   */
  const resolveReload = (part: UpdatePart, current: ScriptSet, input: RecordedInput) => {
    const payload = input.payload
    if (!isRecord(payload) || typeof payload.version !== 'number' || typeof payload.digest !== 'string') {
      throw refusal('The payload of update/reload has no number version and no string digest.')
    }
    const next = library.get(payload.version)
    if (next === undefined) {
      throw refusal(notLoaded(payload.version))
    }
    if (next.digest !== payload.digest) {
      throw refusal(otherCode(payload.version))
    }
    const names = payload.version === part.version ? [] : changedScripts(current, next)
    return { version: payload.version, next, names }
  }

  /**
   * The held names of the changed props, by the prop map of the new code (through the fields).
   */
  const renamed = (
    changed: MissedEvents['changed'],
    current: ScriptSet,
    next: ScriptSet,
    context: ApplyContext,
  ): MissedEvents['changed'] => {
    const types = new Map(
      (context.read()[store.id] as Model).entities.flatMap((entity) =>
        entity.components.map((component) => [component.id, component.type] as const),
      ),
    )
    const propsOf = (set: ScriptSet, id: Id) =>
      set.scripts.find((script) => script.componentType === types.get(id))?.props
    const result: Record<Id, readonly string[]> = {}
    for (const [id, names] of Object.entries(changed)) {
      const old = propsOf(current, id)
      const fresh = propsOf(next, id)
      if (fresh === undefined) {
        result[id] = names
        continue
      }
      const fields = new Set(names.map((name) => old?.[name]))
      const kept = Object.keys(fresh).filter((name) =>
        old === undefined ? names.includes(name) : fields.has(fresh[name]),
      )
      if (kept.length > 0) {
        result[id] = kept
      }
    }
    return isEqual(result, changed) ? changed : result
  }

  /**
   * `update/reload` while a fault is held: the code changes, no handler runs, and `missed.reloaded` and `missed.corrected` keep the names.
   */
  const holdReload = (
    part: UpdatePart,
    current: ScriptSet,
    input: RecordedInput,
    context: ApplyContext,
  ): UpdatePart => {
    const { version, next, names } = resolveReload(part, current, input)
    const held = part.missed ?? { live: [], changed: {}, reloaded: [], corrected: [] }
    const missed = { ...held, changed: renamed(held.changed, current, next, context) }
    const reloaded = [...new Set([...missed.reloaded, ...names])].sort()
    const corrected = [...new Set([...missed.corrected, ...names])].sort()
    return {
      ...part,
      version,
      digest: next.digest,
      reloadError: null,
      missed:
        sameList(reloaded, missed.reloaded) && sameList(corrected, missed.corrected) ?
          missed
        : { ...missed, reloaded, corrected },
      writes: [],
    }
  }

  /**
   * `update/reload`: the handlers of `reload` of the new version run for the components of the changed scripts.
   */
  const reload = (part: UpdatePart, current: ScriptSet, input: RecordedInput, context: ApplyContext): UpdatePart => {
    const { version, next, names } = resolveReload(part, current, input)
    const types = new Set(
      next.scripts.filter((script) => names.includes(script.name)).map((script) => script.componentType),
    )
    const model = context.read()[store.id] as Model
    const live = liveComponents(model)
    const result = eventsOf({
      begun: part.begun,
      started: part.started,
      live,
      model,
      changed: {},
      tick: false,
      reloaded: types,
    })
    const base = { ...part, version, digest: next.digest, reloadError: null }
    const handled = runHandlers(result.events, model, input, context, undefined, viewOf(version, next))
    if (handled.fault) {
      return {
        ...base,
        fault: { ...handled.fault, seq: input.seq },
        missed: { live: part.started.filter((id) => live.has(id)), changed: {}, reloaded: names, corrected: [] },
        writes: [],
      }
    }
    return { ...base, writes: handled.writes, marks: handled.marks }
  }

  /**
   * `update/reload-failed`: no handler runs, and the code stays.
   */
  const reloadFailed = (part: UpdatePart, input: RecordedInput): UpdatePart => {
    const payload = input.payload
    if (!isRecord(payload) || typeof payload.message !== 'string') {
      throw refusal('The payload of update/reload-failed has no string message.')
    }
    return { ...part, reloadError: { message: payload.message, seq: input.seq }, writes: [] }
  }

  /**
   * An input at a version that the library holds only by its digests: only `update/reload` with no held fault applies.
   */
  const fromDigests = (part: UpdatePart, input: RecordedInput, context: ApplyContext): UpdatePart => {
    const earlier = library.digestsOf?.(part.version)
    if (earlier === undefined || input.type !== UPDATE_RELOAD || part.fault !== null) {
      throw refusal(notLoaded(part.version))
    }
    if (earlier.digest !== part.digest) {
      throw refusal(otherCode(part.version))
    }
    // `changedScripts` reads only the names and the digests.
    const scripts = Object.keys(earlier.digests).map((name) => ({ name }) as LoadedScript)
    return reload(part, { ...earlier, scripts }, input, context)
  }

  /**
   * `keep` gets the model after the input when the input is an input of the store.
   */
  const applyInput = (
    part: UpdatePart,
    input: RecordedInput,
    context: ApplyContext,
    keep: (after: Model) => void,
  ): UpdatePart => {
    const current = library.get(part.version)
    if (current === undefined) {
      return fromDigests(part, input, context)
    }
    if (current.digest !== part.digest) {
      throw refusal(otherCode(part.version))
    }
    const view = viewOf(part.version, current)
    const { propMapOf } = view
    const held = part.fault
    if (input.type === TASKS_RESULT) {
      return taskResult(part, input, context, view)
    }
    if (input.type === SET_RUNNING || input.type === UPDATE_RESUME) {
      const resumes = input.type === UPDATE_RESUME || (isRecord(input.payload) && input.payload.running === true)
      if (held !== null && resumes) {
        return clear(part, input, context, view)
      }
      return part.writes.length === 0 ? part : { ...part, writes: [] }
    }
    if (held !== null) {
      if (input.type === UPDATE_RELOAD) {
        return holdReload(part, current, input, context)
      }
      if (input.type === UPDATE_RELOAD_FAILED) {
        return reloadFailed(part, input)
      }
      return hold(part, held, input, context, view, keep)
    }
    if (input.type === UPDATE_RELOAD) {
      return reload(part, current, input, context)
    }
    if (input.type === UPDATE_RELOAD_FAILED) {
      return reloadFailed(part, input)
    }
    if (input.type === UPDATE_SEND) {
      return send(part, input, context, view)
    }
    const tick = input.type === TICK ? readTick(input, context) : undefined
    const before = context.read()[store.id] as Model
    const isStoreInput = storeTypes.has(input.type)
    const after = isStoreInput ? store.apply(before, input, context) : before
    keep(after)
    const begun = part.begun || input.type === UPDATE_START
    const retyped = retypedComponents(before, after)
    const live = liveComponents(before)
    const changed = isStoreInput ? changedProps(before, after, propMapOf) : {}
    const result = eventsOf({
      begun,
      started: part.started,
      live,
      model: after,
      changed,
      tick: tick !== undefined,
      retyped,
    })
    const handled = runHandlers(result.events, after, input, context, tick, view)
    if (handled.fault) {
      const liveIds = after.entities
        .flatMap((entity) => entity.components)
        .map((component) => component.id)
        .filter((id) => part.started.includes(id) && live.has(id) && !retyped.has(id))
      const missedChanged: Record<Id, readonly string[]> = {}
      for (const id of liveIds) {
        const names = changed[id] as readonly string[] | undefined
        if (names !== undefined) {
          missedChanged[id] = names
        }
      }
      return {
        ...part,
        started: part.started.filter((id) => !retyped.has(id)),
        fault: { ...handled.fault, seq: input.seq },
        missed: { live: liveIds, changed: missedChanged, reloaded: [], corrected: [] },
        writes: [],
      }
    }
    const { writes } = handled
    const started = sameList(result.started, part.started) ? part.started : result.started
    if (begun === part.begun && started === part.started && writes.length === 0 && handled.marks.length === 0) {
      return part.writes.length === 0 ? part : { ...part, writes: [] }
    }
    return { ...part, begun, started, writes, marks: handled.marks }
  }

  const update: ModelSubsystem<UpdatePart> = {
    id: UPDATE_ID,
    inputs: types,
    initial: {
      begun: false,
      started: [],
      fault: null,
      missed: null,
      writes: [],
      version: 1,
      digest: (library.get(1) ?? library.digestsOf?.(1))?.digest ?? '',
      reloadError: null,
      marks: NO_MARKS,
      taskResult: null,
      waiting: [],
    },
    apply: (part, input, context) => {
      let after: Model | undefined
      const next = applyInput(part, input, context, (model) => {
        after = model
      })
      const view = viewOf(next.version, library.get(next.version) as ScriptSet)
      const items = waitingOf(after ?? (context.read()[store.id] as Model), view)
      const waiting = isEqual(items, part.waiting) ? part.waiting : items
      const staleMarks = next.marks === part.marks && part.marks.length > 0
      const staleResult = next.taskResult !== null && next.taskResult === part.taskResult
      if (!staleMarks && !staleResult && waiting === next.waiting) {
        return next
      }
      return {
        ...next,
        waiting,
        marks: staleMarks ? NO_MARKS : next.marks,
        taskResult: staleResult ? null : next.taskResult,
      }
    },
  }

  return update
}

/**
 * The update subsystem (ID `update`) and the wrapped store (the ID and the first part of `store`), in this order.
 * Put them after `time`.
 */
export const createUpdate = (options: UpdateOptions): readonly [ModelSubsystem<UpdatePart>, ModelSubsystem<Model>] => [
  createUpdateSubsystem(options),
  createWritesStore(options.store),
]
