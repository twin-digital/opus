import type { Id } from '@thrashplay/wishem-core'
import { InputRefusedError, type ApplyContext, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_PROGRESS, TASKS_RESULT, TASKS_STOP, UPDATE_ID } from './names.js'
import type { TaskEntry, TaskMark, TasksPart, UpdatePart } from './part.js'

export type { TaskEntry, TaskMark, TaskOutcomeRecord, TaskStatus, TasksPart } from './part.js'

/** The payload of `tasks/result`. With `error`, the result has no writes. */
export interface TaskResultPayload {
  component: Id
  seq: number
  result?: Record<string, unknown>
  error?: string
  /** The path of the entry. No value: the update subsystem uses the path of the entry. */
  path?: readonly Id[]
}

/** The payload of `tasks/progress`. */
export interface TaskProgressPayload {
  component: Id
  seq: number
  message: string
}

/** The payload of `tasks/stop`. */
export interface TaskStopPayload {
  component: Id
}

/** The payload of `tasks/interrupt`. */
export interface TaskInterruptPayload {
  component: Id
  seq: number
}

export interface TasksOptions {
  /** The input types of the update subsystem (`update.inputs`). */
  inputs: readonly string[]
}

const STOPPED = 'The task was stopped.'
const INTERRUPTED = 'The task was interrupted.'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const refuse = (message: string, path?: readonly string[]) =>
  new InputRefusedError([path === undefined ? { message } : { message, path: [...path] }])

const entryOf = (mark: TaskMark): TaskEntry => {
  const { component: _component, ...rest } = mark
  return { ...rest, status: 'working', error: null, progress: null }
}

/** The working entry of the payload, or a refusal. `withSeq` also checks the `seq` of the payload. */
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
  const fromMarks = (part: TasksPart, input: RecordedInput, context: ApplyContext): TasksPart => {
    const update = context.read()[UPDATE_ID] as UpdatePart | undefined
    const marks = update?.marks.filter((mark) => mark.seq === input.seq) ?? []
    if (marks.length === 0) {
      return part
    }
    return { ...part, ...Object.fromEntries(marks.map((mark) => [mark.component, entryOf(mark)] as const)) }
  }

  const fromResult = (part: TasksPart, context: ApplyContext): TasksPart => {
    const outcome = (context.read()[UPDATE_ID] as UpdatePart | undefined)?.taskResult
    const entry = outcome ? (part[outcome.component] as TaskEntry | undefined) : undefined
    if (!outcome || entry?.status !== 'working' || entry.seq !== outcome.seq) {
      return part
    }
    return {
      ...part,
      [outcome.component]:
        outcome.error === null ?
          { ...entry, status: 'idle', error: null }
        : { ...entry, status: 'failed', error: outcome.error },
    }
  }

  return {
    id: TASKS_ID,
    inputs: [...new Set([...options.inputs, TASKS_RESULT, TASKS_PROGRESS, TASKS_STOP, TASKS_INTERRUPT])],
    initial: {},
    apply: (part, input, context) => {
      switch (input.type) {
        case TASKS_RESULT:
          return fromMarks(fromResult(part, context), input, context)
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
          return { ...part, [id]: { ...entry, status: 'failed', error: STOPPED } }
        }
        case TASKS_INTERRUPT: {
          const { id, entry } = working(part, input.type, input.payload, true)
          return { ...part, [id]: { ...entry, status: 'interrupted', error: INTERRUPTED } }
        }
        default:
          return fromMarks(part, input, context)
      }
    },
  }
}
