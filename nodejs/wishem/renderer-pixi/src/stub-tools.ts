import { IDLE_TASK } from '@thrashplay/wishem-core'
import type { TaskView } from '@thrashplay/wishem-core'
import type { PixiInputOutcome, PixiViewTools } from './types.js'

/**
 * The values of the stub that give the status of a task.
 */
export interface StubPixiTasks {
  task?: TaskView
  taskOf?: PixiViewTools['taskOf']
  /**
   * The outcome of each `stopTask`.
   */
  outcome?: PixiInputOutcome
}

/**
 * The tools of a stub, with each recorded call in order.
 */
export type PixiViewToolsStub = PixiViewTools & { readonly calls: readonly { readonly kind: 'stopTask' }[] }

/**
 * Makes tools for a test that calls `update` of a view.
 * The default `assetComponent` gives no value. The default `texture` gives `failed`.
 * A function in `images` replaces the default.
 * `tasks` gives `task` (default: `IDLE_TASK`), the results of `taskOf` (default: no value),
 * and the outcome of `stopTask` (default: `{ ok: true, seq: 1 }`).
 * The stub records only the calls of `stopTask`.
 *
 * ```ts
 * const tools = stubPixiViewTools({}, { task: { ...IDLE_TASK, status: 'working' } })
 * ```
 */
export const stubPixiViewTools = (
  images: Partial<PixiViewTools> = {},
  tasks: StubPixiTasks = {},
): PixiViewToolsStub => {
  const calls: { readonly kind: 'stopTask' }[] = []
  return {
    assetComponent: images.assetComponent ?? (() => undefined),
    texture: images.texture ?? (() => ({ status: 'failed' })),
    task: tasks.task ?? IDLE_TASK,
    stopTask: () => {
      calls.push({ kind: 'stopTask' })
      return Promise.resolve(tasks.outcome ?? { ok: true, seq: 1 })
    },
    taskOf: tasks.taskOf ?? (() => undefined),
    calls,
  }
}
