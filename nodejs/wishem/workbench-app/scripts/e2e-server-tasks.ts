// The checks and the copy of the `--tasks` modes of e2e-server.ts.
import { existsSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'

export const TASKS_FIXTURES = ['tasks-status', 'tasks-milestone', 'motion', 'run-asset'] as const

/**
 * The line that e2e-server prints before it exits with 2, or `undefined` when the options of the tasks modes are valid.
 */
export const tasksRefusal = (values: {
  tasks?: boolean
  'tasks-fixture'?: string
  'task-wish'?: boolean
  service?: string
}): string | undefined => {
  const fixture = values['tasks-fixture'] ?? 'tasks-status'
  if (!(TASKS_FIXTURES as readonly string[]).includes(fixture)) {
    return 'e2e-server: --tasks-fixture must be tasks-status, tasks-milestone, motion, or run-asset'
  }
  if (values['tasks-fixture'] !== undefined && values.tasks !== true) {
    return 'e2e-server: --tasks-fixture needs --tasks'
  }
  if (values['task-wish'] === true && values.service === undefined) {
    return 'e2e-server: --task-wish needs --service'
  }
  return undefined
}

/**
 * Copies the fixture into the project folder of `--tasks`. Copies nothing when the model has a state file.
 * Keeps each file that is already in the folder.
 */
export const copyTasksFixture = async (options: {
  root: string
  fixture: string
  tasksRoot: string
}): Promise<void> => {
  const { root, fixture, tasksRoot } = options
  if (existsSync(resolve(tasksRoot, 'workbench', 'model', 'state.json'))) {
    return
  }
  const fixtures = resolve(root, 'tests', 'fixtures')
  const own = resolve(fixtures, fixture)
  const ownProduct = resolve(own, 'product')
  const product = existsSync(ownProduct) ? ownProduct : resolve(fixtures, 'tasks-status', 'product')
  const ownWorkbench = resolve(own, 'workbench')
  const workbench = existsSync(ownWorkbench) ? ownWorkbench : resolve(fixtures, 'tasks-status', 'workbench')
  const copyOptions = { recursive: true, force: false }
  await cp(workbench, resolve(tasksRoot, 'workbench'), copyOptions)
  await cp(product, resolve(tasksRoot, 'product'), copyOptions)
}
