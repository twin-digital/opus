import { PROBLEMS_ID, TASKS_ID, type ProblemsPart, type ProductProblem } from '@thrashplay/wishem-core'
import { useMemo } from 'react'
import { compareCodePoints } from '../components/problem-order.js'
import type { PagePort } from './page-port.js'
import { usePart } from './use-part.js'
import { workbenchTaskRows } from './workbench-task-problems.js'

/**
 * The list of the problems of the panel: the rows of each key of the part in code-point order of the keys, then the
 * page lists in their order. A source on the page adds its rows here, and the same function removes a row that two
 * sources give.
 */
export const joinProblems = (
  part: ProblemsPart | undefined,
  pageLists: readonly (readonly ProductProblem[])[],
): ProductProblem[] => {
  const rows = part ?? {}
  return [
    ...Object.keys(rows)
      .sort(compareCodePoints)
      .flatMap((key) => rows[key]),
    ...pageLists.flat(),
  ]
}

/**
 * The joined list of the port: the part `problems`, then the rows of the failed tasks of the part `tasks`.
 * It changes by identity only when one of the two parts changes.
 */
export const useProblems = (port: PagePort): readonly ProductProblem[] => {
  const part = usePart(port, PROBLEMS_ID) as ProblemsPart | undefined
  const tasks = usePart(port, TASKS_ID)
  return useMemo(() => joinProblems(part, [workbenchTaskRows(tasks)]), [part, tasks])
}
