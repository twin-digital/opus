import { TIME_ID } from '@thrashplay/wishem-clock'
import {
  enabledComponents,
  isEqual,
  storeInputs,
  type FieldValue,
  type Id,
  type Model,
  type PropMap,
} from '@thrashplay/wishem-core'
import {
  InputRefusedError,
  type ApplyContext,
  type InputProblem,
  type ModelSubsystem,
  type RecordedInput,
} from '@thrashplay/wishem-hub'
import {
  createLookups,
  createRandom,
  errorText,
  type LoadedScript,
  type Lookups,
  type ScriptContext,
  type ScriptEvent,
} from '@thrashplay/wishem-scripts'
import { checkBehaviors } from './check-behaviors.js'
import { changedProps, eventsOf, liveComponents, type ComponentEvent } from './events.js'
import type { StoreWrite, UpdatePart } from './part.js'

export const UPDATE_ID = 'update'
export const UPDATE_START = 'update/start'

const TICK = 'time/advance'
const SET_RUNNING = 'time/set-running'

/** The fields of one component: field ID to value. */
export type Fields = Readonly<Record<Id, FieldValue>>

/** The facts of one tick that a behavior gets. */
export interface Tick {
  /** The length of the tick in milliseconds: the payload `ms` of `time/advance`. */
  readonly ms: number
  /** `ticks` of the part `time` after the tick. */
  readonly ticks: number
  /** `now` of the part `time` after the tick. */
  readonly now: number
}

/** A behavior whose code a person wrote. */
export interface NativeBehavior {
  /** Not empty, and unique in one list. For example `sample-product/count`. */
  readonly id: string
  /** The ID of the component type. */
  readonly componentType: Id
  /** A pure function. Returns the new fields, or the same object. */
  readonly update: (fields: Fields, tick: Tick) => Fields
}

export interface UpdateOptions {
  store: ModelSubsystem<Model>
  /** Default: none. */
  scripts?: readonly LoadedScript[]
  /** Default: none. They run after the handlers of `time/advance`, in the order of the list. */
  behaviors?: readonly NativeBehavior[]
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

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

const refuse = (prefix: string, path: readonly (string | number)[], problems: readonly InputProblem[]): never => {
  throw new InputRefusedError(
    problems.map((problem) => ({
      message: `${prefix}${problem.message}`,
      path: [...path, ...(problem.path ?? [])],
    })),
  )
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index])

const eventOf = (event: ComponentEvent, tick: Tick | undefined): ScriptEvent => {
  if (event.event === 'time/advance' && tick) {
    return Object.freeze({ type: 'time/advance', ms: tick.ms, ticks: tick.ticks, now: tick.now })
  }
  if (event.event === 'changed') {
    return Object.freeze({ type: 'changed', props: Object.freeze([...(event.props ?? [])]) })
  }
  return Object.freeze({ type: event.event as 'start' | 'enable' | 'disable' })
}

/**
 * The update subsystem (ID `update`) and the wrapped store (the ID and the first part of `store`), in this order.
 * Put them after `time`. Throws the error of `checkBehaviors`.
 */
export const createUpdate = (options: UpdateOptions): readonly [ModelSubsystem<UpdatePart>, ModelSubsystem<Model>] => {
  const { store } = options
  const behaviors = checkBehaviors(options.behaviors ?? [])
  const scripts = new Map((options.scripts ?? []).map((script) => [script.componentType, script]))
  const propMapOf = (componentType: Id): PropMap | undefined => scripts.get(componentType)?.props
  const inputs = storeInputs(store.id)
  const types = [...store.inputs, TICK, SET_RUNNING, UPDATE_START]
  const storeTypes = new Set(store.inputs)

  const writeInput = (input: RecordedInput, write: StoreWrite): RecordedInput => {
    const made = write.type === 'set-field' ? inputs.setField(write.payload) : inputs.clearField(write.payload)
    return { ...input, type: made.type, payload: made.payload }
  }

  const runBehavior = (
    behavior: NativeBehavior,
    start: Model,
    input: RecordedInput,
    context: ApplyContext,
    tick: Tick,
    writes: StoreWrite[],
  ): Model => {
    let part = start
    for (const { id: entity } of start.entities) {
      const current = part.entities.find((candidate) => candidate.id === entity)
      if (current === undefined) {
        continue
      }
      for (const { id: componentId } of enabledComponents(current).filter(
        (candidate) => candidate.type === behavior.componentType,
      )) {
        const component = part.entities
          .find((candidate) => candidate.id === entity)
          ?.components.find((candidate) => candidate.id === componentId)
        if (component === undefined) {
          continue
        }
        const { fields } = component
        const prefix = `The behavior "${behavior.id}" for the entity "${entity}", component "${component.id}": `
        const path = ['behaviors', behavior.id, entity, component.id]
        try {
          const result = behavior.update(fields, tick)
          for (const [field, value] of Object.entries(result)) {
            if (fields[field] === value) {
              continue
            }
            const write: StoreWrite = {
              type: 'set-field',
              payload: { component: component.id, field, value },
              script: behavior.id,
            }
            part = store.apply(part, writeInput(input, write), context)
            writes.push(write)
          }
        } catch (error) {
          if (error instanceof InputRefusedError) {
            return refuse(prefix, path, error.problems)
          }
          const message = error instanceof Error ? error.message : String(error)
          return refuse(prefix, path, [{ message }])
        }
      }
    }
    return part
  }

  /** Runs the handlers of the events of one input. Gives the model after the writes and the writes. */
  const runHandlers = (
    events: readonly ComponentEvent[],
    start: Model,
    input: RecordedInput,
    context: ApplyContext,
    tick: Tick | undefined,
  ): { model: Model; writes: StoreWrite[] } => {
    let model = start
    const writes: StoreWrite[] = []
    let lookups: Lookups | undefined
    for (const event of events) {
      const script = scripts.get(event.componentType)
      const handler = script?.handlers[event.event]
      if (script === undefined || handler === undefined) {
        continue
      }
      lookups ??= createLookups(model, propMapOf)
      const scriptContext: ScriptContext = Object.freeze({
        ...lookups,
        event: eventOf(event, tick),
        self: Object.freeze({
          component: event.component,
          entity: event.entity,
          componentType: event.componentType,
        }),
        random: createRandom(input.seq, event.component),
      })
      const prefix = `The script "${script.name}" at the event "${event.event}" for the component "${event.component}": `
      const path = ['scripts', script.name, event.entity, event.component]
      try {
        const result = handler(lookups.component(event.component)?.props ?? Object.freeze({}), scriptContext)
        if (result === undefined) {
          continue
        }
        if (!isRecord(result)) {
          throw new TypeError('The handler gives no object.')
        }
        const component = model.entities
          .flatMap((entity) => entity.components)
          .find((candidate) => candidate.id === event.component)
        for (const [name, value] of Object.entries(result)) {
          const field = script.props[name] as Id | undefined
          if (field === undefined) {
            throw new TypeError(`The prop "${name}" is not in the prop map.`)
          }
          const current = component?.fields[field]
          if (value === undefined ? current === undefined : isEqual(current, value)) {
            continue
          }
          const write: StoreWrite =
            value === undefined ?
              { type: 'clear-field', payload: { component: event.component, field }, script: script.name }
            : {
                type: 'set-field',
                payload: { component: event.component, field, value },
                script: script.name,
              }
          model = store.apply(model, writeInput(input, write), context)
          writes.push(write)
          lookups = undefined
        }
      } catch (error) {
        if (error instanceof InputRefusedError) {
          return refuse(prefix, path, error.problems)
        }
        return refuse(prefix, path, [{ message: errorText(error) }])
      }
    }
    return { model, writes }
  }

  const update: ModelSubsystem<UpdatePart> = {
    id: UPDATE_ID,
    inputs: types,
    initial: { begun: false, started: [], fault: null, missed: null, writes: [] },
    apply: (part, input, context) => {
      if (input.type === SET_RUNNING) {
        return part.writes.length === 0 ? part : { ...part, writes: [] }
      }
      const tick = input.type === TICK ? readTick(input, context) : undefined
      const before = context.read()[store.id] as Model
      const isStoreInput = storeTypes.has(input.type)
      const after = isStoreInput ? store.apply(before, input, context) : before
      const begun = part.begun || input.type === UPDATE_START
      const result = eventsOf({
        begun,
        started: part.started,
        live: liveComponents(before),
        model: after,
        changed: isStoreInput ? changedProps(before, after, propMapOf) : {},
        tick: tick !== undefined,
      })
      const handled = runHandlers(result.events, after, input, context, tick)
      let model = handled.model
      const writes = handled.writes
      if (tick) {
        for (const behavior of behaviors) {
          model = runBehavior(behavior, model, input, context, tick, writes)
        }
      }
      const started = sameList(result.started, part.started) ? part.started : result.started
      if (begun === part.begun && started === part.started && writes.length === 0) {
        return part.writes.length === 0 ? part : { ...part, writes: [] }
      }
      return { ...part, begun, started, writes }
    },
  }

  const wrapped: ModelSubsystem<Model> = {
    id: store.id,
    inputs: types,
    initial: store.initial,
    apply: (part, input, context) => {
      let next = storeTypes.has(input.type) ? store.apply(part, input, context) : part
      const state = context.read()[UPDATE_ID]
      const writes = isRecord(state) ? (state.writes as readonly StoreWrite[] | undefined) : undefined
      for (const write of writes ?? []) {
        next = store.apply(next, writeInput(input, write), context)
      }
      return next
    },
  }

  return [update, wrapped]
}
