import { PROBLEMS_ID, TASKS_ID, type ProblemsPart, type ProductProblem } from '@thrashplay/wishem-core'
import { useMemo, useRef } from 'react'
import { compareCodePoints } from '../components/problem-order.js'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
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

const sameLists = (a: readonly (readonly ProductProblem[])[], b: readonly (readonly ProductProblem[])[]): boolean =>
  a.length === b.length && a.every((list, index) => list === b[index])

/**
 * The joined list of the port: the part `problems`, the rows of the failed tasks of the part `tasks`, then each page
 * list in order. It changes by identity only when the part, the part `tasks`, or one page list changes.
 */
export const useProblems = (
  port: PortReader,
  pageLists: readonly (readonly ProductProblem[])[] = [],
): readonly ProductProblem[] => {
  const part = usePart(port, PROBLEMS_ID) as ProblemsPart | undefined
  const tasks = usePart(port, TASKS_ID)
  const taskRows = useMemo(() => workbenchTaskRows(tasks), [tasks])
  const stable = useRef(pageLists)
  if (!sameLists(stable.current, pageLists)) {
    stable.current = pageLists
  }
  const lists = stable.current
  return useMemo(() => joinProblems(part, [taskRows, ...lists]), [part, taskRows, lists])
}
