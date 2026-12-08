import type { Id } from './model.js'

/**
 * The ID of the model subsystem `tasks`.
 */
export const TASKS_ID = 'tasks'

/**
 * The input that stops the task of a component.
 */
export const TASKS_STOP = 'tasks/stop'

/**
 * The input that the task storage sends at a start with the facts of the last results.
 */
export const TASKS_RESTORE = 'tasks/restore'

export type TaskViewStatus = 'idle' | 'working' | 'failed' | 'interrupted'

/**
 * The status of the task of one component, as a view reads it.
 */
export interface TaskView {
  readonly status: TaskViewStatus
  /**
   * The type of the event of the task, or `null`.
   */
  readonly event: string | null
  readonly error: string | null
  readonly progress: string | null
  readonly outOfDate: boolean
  /**
   * The components of the cycle of the last refused write, or `null`.
   */
  readonly cycle: readonly Id[] | null
}

/**
 * The view of a component with no task.
 */
export const IDLE_TASK: TaskView = Object.freeze({
  status: 'idle',
  event: null,
  error: null,
  progress: null,
  outOfDate: false,
  cycle: null,
})

const STATUSES: readonly TaskViewStatus[] = ['idle', 'working', 'failed', 'interrupted']

const views = new WeakMap<object, TaskView>()

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const ids = (value: unknown): readonly Id[] | null =>
  Array.isArray(value) && value.every((id) => typeof id === 'string') ? Object.freeze([...value]) : null

/**
 * Reads the status of the task of a component from the part `tasks`.
 * One entry object gives one view object.
 *
 * ```ts
 * taskView(port.read().tasks, component).status // 'idle' for a component with no entry
 * ```
 */
export const taskView = (tasks: unknown, component: Id): TaskView => {
  const entry = isObject(tasks) && Object.hasOwn(tasks, component) ? tasks[component] : undefined
  if (!isObject(entry)) {
    return IDLE_TASK
  }
  let view = views.get(entry)
  if (!view) {
    view = Object.freeze({
      status: STATUSES.find((status) => status === entry.status) ?? 'idle',
      event: isObject(entry.event) ? text(entry.event.type) : null,
      error: text(entry.error),
      progress: text(entry.progress),
      outOfDate: entry.outOfDate === true,
      cycle: ids(entry.cycle),
    })
    views.set(entry, view)
  }
  return view
}
