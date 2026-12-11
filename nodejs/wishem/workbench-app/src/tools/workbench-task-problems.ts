import type { ProductProblem } from '@thrashplay/wishem-core'
import { TASK_STOPPED } from '@thrashplay/wishem-update'
import { compareCodePoints } from '../components/problem-order.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * One error row for each failed task of the workbench, in code-point order of the component IDs.
 * A task that a view stopped gives no row. A value that is not a part `tasks` gives no row.
 */
export const workbenchTaskRows = (tasks: unknown): ProductProblem[] => {
  if (!isRecord(tasks)) {
    return []
  }
  const rows: ProductProblem[] = []
  for (const id of Object.keys(tasks).sort(compareCodePoints)) {
    const entry = tasks[id]
    if (!isRecord(entry) || entry.status !== 'failed' || entry.error === TASK_STOPPED) {
      continue
    }
    const who = typeof entry.script === 'string' && entry.script !== '' ? `script ${entry.script}` : `component ${id}`
    const reason = typeof entry.error === 'string' && entry.error !== '' ? `: ${entry.error}` : '.'
    rows.push({ severity: 'error', source: 'task', message: `The task of the workbench ${who} failed${reason}` })
  }
  return rows
}
