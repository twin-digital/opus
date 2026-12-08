import type { Problem, Snapshot } from '@thrashplay/wishem-core'

/**
 * For example `1 component type, 2 entities`, or `1 component type, 2 entities, 1 asset`.
 */
export const describeCounts = ({ definitions, entities, assets }: Snapshot): string =>
  `${definitions.length} ${definitions.length === 1 ? 'component type' : 'component types'}, ` +
  `${entities.length} ${entities.length === 1 ? 'entity' : 'entities'}` +
  (assets.length === 0 ? '' : `, ${assets.length} ${assets.length === 1 ? 'asset' : 'assets'}`)

/**
 * For example `wishem: problem in state.json: the text is not valid JSON`.
 */
export const formatProblem = (problem: Problem): string => {
  const kind = problem.severity === 'error' ? 'problem' : 'warning'
  return `wishem: ${kind}${problem.source === undefined ? '' : ` in ${problem.source}`}: ${problem.message}`
}
