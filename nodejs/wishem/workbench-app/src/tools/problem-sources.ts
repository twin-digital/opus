import { PROBLEMS_ID, TASKS_ID, type ProblemsPart, type ProductProblem } from '@thrashplay/wishem-core'
import { useMemo, useRef } from 'react'
import { compareCodePoints } from '../components/problem-order.js'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { usePart } from './use-part.js'
import { workbenchTaskRows } from './workbench-task-problems.js'

// The keys of the part `problems` that D10 joins: the scripts load, the page server, and the code check.
const SCRIPTS_KEY = 'scripts'
const VIEWS_KEY = 'views'
const CHECK_KEY = 'check'
const SYNTAX_CODE = 'ERR_INVALID_TYPESCRIPT_SYNTAX'

const isError = (problem: ProductProblem, source: string, file: string | undefined): boolean =>
  problem.severity === 'error' && problem.source === source && file !== undefined && problem.file === file

/**
 * Removes the row of `scripts` and the row of `views` that the check reports again as a syntax error.
 */
const withoutSyntaxTwins = (rows: ProblemsPart): ProblemsPart => {
  const check = rows[CHECK_KEY] as readonly ProductProblem[] | undefined
  if (check === undefined || check.length === 0) {
    return rows
  }
  const lined = check.filter((problem) => problem.line !== undefined)
  const scriptHit = (problem: ProductProblem) =>
    problem.message.includes(SYNTAX_CODE) && lined.some((row) => isError(row, 'script', problem.file))
  const viewHit = (problem: ProductProblem) =>
    problem.severity === 'error' &&
    problem.line !== undefined &&
    lined.some((row) => isError(row, 'view', problem.file) && row.message.startsWith('TS1'))
  const scripts = rows[SCRIPTS_KEY] as readonly ProductProblem[] | undefined
  const views = rows[VIEWS_KEY] as readonly ProductProblem[] | undefined
  return {
    ...rows,
    ...(scripts === undefined ? {} : { [SCRIPTS_KEY]: scripts.filter((problem) => !scriptHit(problem)) }),
    ...(views === undefined ? {} : { [VIEWS_KEY]: views.filter((problem) => !viewHit(problem)) }),
  }
}

/**
 * The list of the problems of the panel: the rows of each key of the part in code-point order of the keys, then the
 * page lists in their order. A source on the page adds its rows here, and the same function removes a row that two
 * sources give: a syntax error that the loader or the page server reports and the code check reports with a line.
 */
export const joinProblems = (
  part: ProblemsPart | undefined,
  pageLists: readonly (readonly ProductProblem[])[],
): ProductProblem[] => {
  const rows = withoutSyntaxTwins(part ?? {})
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
