export { TASKS_ID, TASKS_RESTORE, TASKS_STOP } from '@thrashplay/wishem-core'
export const UPDATE_ID = 'update'
export const UPDATE_START = 'update/start'
export const UPDATE_RELOAD = 'update/reload'
export const UPDATE_RELOAD_FAILED = 'update/reload-failed'
export const UPDATE_SEND = 'update/send'
export const UPDATE_RESUME = 'update/resume'
export const TASKS_RESULT = 'tasks/result'
export const TASKS_PROGRESS = 'tasks/progress'
export const TASKS_INTERRUPT = 'tasks/interrupt'
export const TASK_RUNNER_ID = 'task-runner'
/**
 * The ID of the task storage of the workbench, the only source of `tasks/restore`.
 */
export const TASK_STORAGE_ID = 'task-storage'
export const TICK = 'time/advance'
export const SET_RUNNING = 'time/set-running'

/**
 * The input types of the update subsystem and of the wrapped store: the types of the store, and then these.
 */
export const updateInputTypes = (storeTypes: readonly string[]): readonly string[] => [
  ...storeTypes,
  TICK,
  SET_RUNNING,
  UPDATE_START,
  UPDATE_RELOAD,
  UPDATE_RELOAD_FAILED,
  UPDATE_SEND,
  UPDATE_RESUME,
  TASKS_RESULT,
]
