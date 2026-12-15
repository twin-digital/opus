import type { ClearFieldPayload, Id, NewAsset, SetFieldPayload } from '@thrashplay/wishem-core'
import type { CustomEvent, PropValue, ScriptEvent } from '@thrashplay/wishem-scripts'

/**
 * A fault of a handler.
 */
export interface ScriptFault {
  /**
   * The name of the script, for example `Color`.
   */
  readonly script: string
  readonly event: string
  readonly entity: Id
  readonly component: Id
  readonly message: string
  /**
   * The prop of the reference of a write through a reference that is not valid.
   */
  readonly reference?: string
  /**
   * The line of the first frame of the stack in `<script>.ts`, from 1 (for `throw new Error(...)`, the line of the throw).
   * No value when the stack names no frame of the code file.
   */
  readonly line?: number
  /**
   * The sequence number of the input of the fault.
   */
  readonly seq: number
}

/**
 * One store input that a handler made.
 */
export type StoreWrite = (
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }
  | { readonly type: 'add-asset'; readonly payload: { readonly asset: NewAsset } }
) & {
  /**
   * The name of the script of the handler that made the write.
   */
  readonly script: string
  /**
   * The ID of the store of a write through a reference into a different store. No value: the store of the update subsystem.
   */
  readonly store?: string
}

/**
 * The state of a held fault.
 */
export interface MissedEvents {
  /**
   * The started components that were live for the scripts when the fault came, in the model order.
   */
  readonly live: readonly Id[]
  /**
   * For each component of `live`, the names of the mapped props that an input changed, in the order of the map.
   */
  readonly changed: Readonly<Record<Id, readonly string[]>>
  /**
   * The scripts that changed in a reload that a fault held back, in the order of the names. The clear sends `reload` for them.
   */
  readonly reloaded: readonly string[]
  /**
   * The scripts that a reload changed while the fault was held, in the order of the names.
   */
  readonly corrected: readonly string[]
}

/**
 * The last failed reload.
 */
export interface ReloadError {
  readonly message: string
  /**
   * The sequence number of the input `update/reload-failed`.
   */
  readonly seq: number
}

/**
 * One prop whose field the definition of the component type does not have.
 */
export interface MissingField {
  readonly prop: string
  readonly field: Id
}

/**
 * A script that waits: its prop map names a field that its component type does not have. It gets no event.
 */
export interface WaitingScript {
  /**
   * The name of the script.
   */
  readonly script: string
  readonly componentType: Id
  /**
   * In the order of the prop map.
   */
  readonly missing: readonly MissingField[]
}

/**
 * The part `update`.
 */
export interface UpdatePart {
  /**
   * `true` after `update/start`.
   */
  readonly begun: boolean
  /**
   * In the model order. Also the components of a type with no script.
   */
  readonly started: readonly Id[]
  readonly fault: ScriptFault | null
  /**
   * `null` when no fault is held.
   */
  readonly missed: MissedEvents | null
  /**
   * The writes of the handlers of the last input.
   */
  readonly writes: readonly StoreWrite[]
  /**
   * The version of the code of the scripts. It is 1 at the start.
   */
  readonly version: number
  /**
   * The digest of the set of `version`. A replay compares it with the library.
   */
  readonly digest: string
  /**
   * `null` when the last load succeeded.
   */
  readonly reloadError: ReloadError | null
  /**
   * The marks of the task handlers of the last input.
   */
  readonly marks: readonly TaskMark[]
  /**
   * The outcome of the task result of the last input, or `null`. `error` is `null` when the result applied.
   */
  readonly taskResult: TaskOutcomeRecord | null
  /**
   * The scripts that wait for a missing field, in the order of the script names.
   */
  readonly waiting: readonly WaitingScript[]
}

/**
 * The outcome that the update subsystem gives to the part `tasks` for a `tasks/result`.
 */
export interface TaskOutcomeRecord {
  readonly seq: number
  readonly component: Id
  readonly error: string | null
  /**
   * The components of a write that entered a cycle, followed by the target, or `null`.
   */
  readonly cycle: readonly Id[] | null
  /**
   * What a successful result was made from. `null` for a result that did not succeed.
   */
  readonly made: TaskMade | null
}

/**
 * What a successful task result was made from: the props of the mark that the result did not write.
 */
export interface TaskMade {
  /**
   * The field IDs of the props, sorted.
   */
  readonly fields: readonly string[]
  /**
   * `propsHash` of the values of `fields` in the mark.
   */
  readonly hash: string
}

/**
 * The payload of `tasks/restore`: the facts of the last results, by the ID of the component.
 */
export interface TaskRestorePayload {
  facts: Record<Id, TaskMade>
}

/**
 * The mark of one task handler: the update subsystem puts it in `marks` and does not call the handler.
 */
export interface TaskMark {
  readonly component: Id
  readonly entity: Id
  /**
   * The name of the script.
   */
  readonly script: string
  readonly event: ScriptEvent | CustomEvent
  /**
   * A copy of the props of the component.
   */
  readonly props: Readonly<Record<string, PropValue>>
  /**
   * The version of the scripts and its digest.
   */
  readonly version: number
  readonly digest: string
  /**
   * The seconds that a run can last.
   */
  readonly timeLimit: number
  /**
   * The task has the option `partial`. No key: it has not.
   */
  readonly partial?: boolean
  /**
   * The sequence number of the input of the mark.
   */
  readonly seq: number
  /**
   * The components of the chain that led to the mark. A mark from a `changed` of a task result has the path of that
   * result and then its own component. Each other mark has its own component only.
   */
  readonly path: readonly Id[]
  /**
   * The names of the secrets that the script declares, in the order of the sidecar. No key: none. Never a value.
   */
  readonly secrets?: readonly string[]
}

export type TaskStatus = 'working' | 'idle' | 'failed' | 'interrupted'

/**
 * The state of the task of one component.
 */
export interface TaskEntry extends Omit<TaskMark, 'component' | 'event'> {
  readonly status: TaskStatus
  /**
   * `true` while a working task with `partial` can still give a result after a stop or its time limit. Else no key.
   */
  readonly stopping?: boolean
  /**
   * The event of the task. `null` for an entry of a target with no task, and for an entry that a restore made.
   */
  readonly event: TaskMark['event'] | null
  /**
   * The marks of other paths that wait for the end of the working task, in the order of their arrival.
   */
  readonly pending: readonly TaskMark[]
  /**
   * The cycle of the last refused write that involved this component, or `null`.
   */
  readonly cycle: readonly Id[] | null
  readonly error: string | null
  readonly progress: string | null
  /**
   * What the last successful result was made from, or `null`.
   */
  readonly made: TaskMade | null
  /**
   * `true` when a prop of `made.fields` of the component differs from the value at the mark.
   */
  readonly outOfDate: boolean
}

/**
 * The part `tasks`: one entry for each component that had a task.
 */
export type TasksPart = Readonly<Record<Id, TaskEntry>>
