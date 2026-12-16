import type { Problem, Snapshot } from '@thrashplay/wishem-core'

/**
 * For example `1 component type, 2 entities`, or `1 component type, 2 entities, 1 asset`.
 */
export const describeCounts = ({ definitions, entities, assets }: Snapshot): string =>
  `${definitions.length} ${definitions.length === 1 ? 'component type' : 'component types'}, ` +
  `${entities.length} ${entities.length === 1 ? 'entity' : 'entities'}` +
  (assets.length === 0 ? '' : `, ${assets.length} ${assets.length === 1 ? 'asset' : 'assets'}`)

/**
 * For example `wishem: problem in state.json:1:2: the text is not valid JSON`. The line and the column follow the file when the problem has them.
 */
export const formatProblem = (problem: Problem): string => {
  const kind = problem.severity === 'error' ? 'problem' : 'warning'
  const place =
    problem.line === undefined ? ''
    : problem.column === undefined ? `:${String(problem.line)}`
    : `:${String(problem.line)}:${String(problem.column)}`
  return `wishem: ${kind}${problem.source === undefined ? '' : ` in ${problem.source}${place}`}: ${problem.message}`
}
