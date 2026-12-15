import type { Id, Model } from '@thrashplay/wishem-core'
import { InputRefusedError, type ApplyContext, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import {
  TASK_RUNNER_ID,
  TASKS_ID,
  TASKS_INTERRUPT,
  TASKS_PROGRESS,
  TASKS_RESTORE,
  TASKS_RESULT,
  TASKS_STOP,
  TASK_STORAGE_ID,
  UPDATE_ID,
} from './names.js'
import type { TaskEntry, TaskMade, TaskMark, TaskRestorePayload, TasksPart, UpdatePart } from './part.js'
import { propsHash } from './props-hash.js'

export type {
  TaskEntry,
  TaskMade,
  TaskMark,
  TaskOutcomeRecord,
  TaskRestorePayload,
  TaskStatus,
  TasksPart,
} from './part.js'

/**
 * The payload of `tasks/result`. With `error`, the result has no writes.
 */
export interface TaskResultPayload {
  component: Id
  seq: number
  result?: Record<string, unknown>
  error?: string
  /**
   * The path of the entry. No value: the update subsystem uses the path of the entry.
   */
  path?: readonly Id[]
}

/**
 * The payload of `tasks/progress`.
 */
export interface TaskProgressPayload {
  component: Id
  seq: number
  message: string
}

/**
 * The payload of `tasks/stop`.
 */
export interface TaskStopPayload {
  component: Id
}

/**
 * The payload of `tasks/interrupt`.
 */
export interface TaskInterruptPayload {
  component: Id
  seq: number
}

export interface TasksOptions {
  /**
   * The input types of the update subsystem (`update.inputs`).
   */
  inputs: readonly string[]
  /**
   * The ID of the part that holds the components for `outOfDate` and `tasks/restore`. The default is `store`.
   */
  store?: string
}

/**
 * The error of an entry that a view stopped with `tasks/stop`.
 */
export const TASK_STOPPED = 'The task was stopped.'
const INTERRUPTED = 'The task was interrupted.'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const refuse = (message: string, path?: readonly string[]) =>
  new InputRefusedError([path === undefined ? { message } : { message, path: [...path] }])

/**
 * The working entry of a mark. It keeps `made` and `outOfDate` of `previous`.
 */
const entryOf = (
  mark: TaskMark,
  previous: TaskEntry | undefined,
  cycle: TaskEntry['cycle'] = null,
  pending: readonly TaskMark[] = [],
): TaskEntry => {
  const { component: _component, ...rest } = mark
  return {
    ...rest,
    status: 'working',
    pending,
    cycle,
    error: null,
    progress: null,
    made: previous?.made ?? null,
    outOfDate: previous?.outOfDate ?? false,
  }
}

const isMade = (value: unknown): value is TaskMade =>
  isRecord(value) &&
  Array.isArray(value.fields) &&
  value.fields.every((field) => typeof field === 'string') &&
  typeof value.hash === 'string'

const RESTORE_SOURCE = 'The input tasks/restore comes only from the task storage.'

/**
 * The facts of a `tasks/restore` payload, or a refusal.
 */
const factsOf = (payload: unknown): Readonly<Record<Id, TaskMade>> => {
  const facts = isRecord(payload) ? payload.facts : undefined
  if (!isRecord(facts) || Array.isArray(facts)) {
    throw refuse('The payload of tasks/restore has no object facts.', ['payload', 'facts'])
  }
  for (const [id, fact] of Object.entries(facts)) {
    if (!isMade(fact)) {
      throw refuse(`The fact for the component ${id} is not { fields: string[], hash: string }.`, [
        'payload',
        'facts',
        id,
      ])
    }
  }
  return facts as unknown as TaskRestorePayload['facts']
}

/**
 * The working entry of the payload, or a refusal. `withSeq` also checks the `seq` of the payload.
 */
const working = (part: TasksPart, type: string, payload: unknown, withSeq: boolean): { id: Id; entry: TaskEntry } => {
  if (!isRecord(payload) || typeof payload.component !== 'string') {
    throw refuse(`The payload of ${type} has no string component.`, ['payload', 'component'])
  }
  const id = payload.component
  if (withSeq && typeof payload.seq !== 'number') {
    throw refuse(`The payload of ${type} has no number seq.`, ['payload', 'seq'])
  }
  const entry = part[id] as TaskEntry | undefined
  if (entry?.status !== 'working' || (withSeq && entry.seq !== payload.seq)) {
    throw refuse(
      withSeq ?
        `The component ${id} has no working task with the sequence number ${String(payload.seq)}.`
      : `The component ${id} has no working task.`,
      ['payload', 'component'],
    )
  }
  return { id, entry }
}

/**
 * The model subsystem `tasks` (ID `tasks`): the status of the task of each component. Put it after the update subsystem
 * and the wrapped stores. `inputs` is the list of the input types of the update subsystem.
 *
 * An input sets an entry to `working` for each mark of the part `update` whose `seq` is the sequence number of the
 * input. A mark with a different `seq` is stale and sets nothing.
 */
export const createTasks = (options: TasksOptions): ModelSubsystem<TasksPart> => {
  const storeId = options.store ?? 'store'
  /**
   * The part of the store that each part `tasks` that this subsystem gave was checked against.
   */
  const checked = new WeakMap<TasksPart, unknown>()
  /**
   * The hash of the current values for a `made`, valid while the fields object of the component is the same.
   */
  const memo = new WeakMap<TaskMade, { fields: object; hash: string }>()

  const fromMarks = (part: TasksPart, input: RecordedInput, context: ApplyContext): TasksPart => {
    const update = context.read()[UPDATE_ID] as UpdatePart | undefined
    const marks = update?.marks.filter((mark) => mark.seq === input.seq) ?? []
    if (marks.length === 0) {
      return part
    }
    const next: Record<Id, TaskEntry> = { ...part }
    for (const mark of marks) {
      const entry = next[mark.component] as TaskEntry | undefined
      if (entry?.status !== 'working') {
        next[mark.component] = entryOf(mark, entry)
      } else if (input.type === TASKS_RESULT) {
        next[mark.component] = { ...entry, pending: [...entry.pending, mark] }
      }
    }
    return next
  }

  /**
   * Ends the entry of the result, gives the cycle to its target, and promotes the first pending mark.
   */
  const fromResult = (part: TasksPart, input: RecordedInput, context: ApplyContext): TasksPart => {
    const update = context.read()[UPDATE_ID] as UpdatePart | undefined
    const outcome = update?.taskResult
    const entry = outcome ? (part[outcome.component] as TaskEntry | undefined) : undefined
    if (!update || !outcome || entry?.status !== 'working' || entry.seq !== outcome.seq) {
      return part
    }
    const cycle = outcome.cycle
    const next: Record<Id, TaskEntry> = { ...part }
    if (cycle !== null) {
      const id = cycle[cycle.length - 1]
      const target = next[id] as TaskEntry | undefined
      next[id] =
        target !== undefined ?
          { ...target, cycle }
        : {
            status: 'idle',
            entity: '',
            script: '',
            event: null,
            props: {},
            version: update.version,
            digest: update.digest,
            timeLimit: 0,
            seq: input.seq,
            path: [id],
            pending: [],
            cycle,
            error: null,
            progress: null,
            made: null,
            outOfDate: false,
          }
    }
    const { stopping, ...ended } = next[outcome.component]
    // A run that ends as a stop starts no pending mark. A run that ends at its time limit does.
    const stopped = stopping === true && (input.payload as TaskResultPayload).error === TASK_STOPPED
    const made = outcome.error === null ? (outcome.made ?? ended.made) : ended.made
    const own = cycle === null ? { ...ended, made } : { ...ended, made, cycle }
    const faulted = update.fault !== null
    const first = stopped ? undefined : own.pending.at(0)
    if (first !== undefined && !faulted) {
      next[outcome.component] = entryOf({ ...first, seq: input.seq }, own, own.cycle, own.pending.slice(1))
      return next
    }
    next[outcome.component] =
      outcome.error === null ?
        { ...own, status: 'idle', error: null, pending: [] }
      : { ...own, status: 'failed', error: outcome.error, pending: [] }
    return next
  }

  const fromRestore = (part: TasksPart, input: RecordedInput, context: ApplyContext): TasksPart => {
    if (input.source !== TASK_STORAGE_ID) {
      throw refuse(RESTORE_SOURCE)
    }
    const facts = factsOf(input.payload)
    const model = context.read()[storeId] as Model | undefined
    const update = context.read()[UPDATE_ID] as UpdatePart | undefined
    const next: Record<Id, TaskEntry> = {}
    for (const entity of model?.entities ?? []) {
      for (const component of entity.components) {
        const fact = Object.hasOwn(facts, component.id) ? facts[component.id] : undefined
        if (fact === undefined) {
          continue
        }
        const made = { fields: [...fact.fields], hash: fact.hash }
        const entry = part[component.id] as TaskEntry | undefined
        next[component.id] =
          entry !== undefined ?
            { ...entry, made }
          : {
              status: 'idle',
              entity: entity.id,
              script: '',
              event: null,
              props: {},
              version: update?.version ?? 1,
              digest: update?.digest ?? '',
              timeLimit: 0,
              seq: input.seq,
              path: [component.id],
              pending: [],
              cycle: null,
              error: null,
              progress: null,
              made,
              outOfDate: false,
            }
      }
    }
    return Object.keys(next).length === 0 ? part : { ...part, ...next }
  }

  const hashOf = (made: TaskMade, fields: Readonly<Record<string, unknown>>): string => {
    const known = memo.get(made)
    if (known?.fields === fields) {
      return known.hash
    }
    const hash = propsHash(
      made.fields,
      made.fields.map((field) => fields[field] as never),
    )
    memo.set(made, { fields, hash })
    return hash
  }

  /**
   * Sets `outOfDate` of each entry with `made`. Skips a part of the store that it checked before.
   */
  const scan = (before: TasksPart, part: TasksPart, context: ApplyContext): TasksPart => {
    const model = context.read()[storeId] as Model | undefined
    const gained = Object.entries(part).some(
      ([id, entry]) => entry.made !== (before[id] as TaskEntry | undefined)?.made,
    )
    if (!gained && checked.get(before) === model) {
      checked.set(part, model)
      return part
    }
    const fieldsOf = new Map<Id, Readonly<Record<string, unknown>>>()
    if (Object.values(part).some((entry) => entry.made !== null)) {
      for (const entity of model?.entities ?? []) {
        for (const component of entity.components) {
          fieldsOf.set(component.id, component.fields)
        }
      }
    }
    let next: Record<Id, TaskEntry> | undefined
    for (const [id, entry] of Object.entries(part)) {
      const fields = fieldsOf.get(id)
      const outOfDate = entry.made !== null && fields !== undefined && hashOf(entry.made, fields) !== entry.made.hash
      if (outOfDate !== entry.outOfDate) {
        next ??= { ...part }
        next[id] = { ...entry, outOfDate }
      }
    }
    const result = next ?? part
    checked.set(result, model)
    return result
  }

  const applyInput = (part: TasksPart, input: RecordedInput, context: ApplyContext): TasksPart => {
    switch (input.type) {
      case TASKS_RESULT:
        return fromMarks(fromResult(part, input, context), input, context)
      case TASKS_PROGRESS: {
        const { id, entry } = working(part, input.type, input.payload, true)
        const { message } = input.payload as { message?: unknown }
        if (typeof message !== 'string') {
          throw refuse('The payload of tasks/progress has no string message.', ['payload', 'message'])
        }
        return { ...part, [id]: { ...entry, progress: message } }
      }
      case TASKS_STOP: {
        const { id, entry } = working(part, input.type, input.payload, false)
        if (entry.stopping === true) {
          throw refuse(`The task of the component ${id} is stopping.`, ['payload', 'component'])
        }
        // The task runner sends this input at the time limit, which keeps the pending marks.
        const next: TaskEntry =
          entry.partial === true ?
            { ...entry, stopping: true, pending: input.source === TASK_RUNNER_ID ? entry.pending : [] }
          : { ...entry, status: 'failed', error: TASK_STOPPED, pending: [] }
        return { ...part, [id]: next }
      }
      case TASKS_INTERRUPT: {
        const { id, entry } = working(part, input.type, input.payload, true)
        const { stopping: _stopping, ...rest } = entry
        return { ...part, [id]: { ...rest, status: 'interrupted', error: INTERRUPTED, pending: [] } }
      }
      case TASKS_RESTORE:
        return fromRestore(part, input, context)
      default:
        return fromMarks(part, input, context)
    }
  }

  return {
    id: TASKS_ID,
    inputs: [...new Set([...options.inputs, TASKS_RESULT, TASKS_PROGRESS, TASKS_STOP, TASKS_INTERRUPT, TASKS_RESTORE])],
    initial: {},
    apply: (part, input, context) => scan(part, applyInput(part, input, context), context),
  }
}
