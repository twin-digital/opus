import type { Id, ProblemSeverity, ProductProblem } from '@thrashplay/wishem-core'
import type { SortDirection } from '@thrashplay/wishem-ui'
import { compareCodePoints, orderProblems } from './problem-order.js'
import { problemPlace, type PlaceParts } from './problem-place.js'

export type ProblemColumn = 'severity' | 'message' | 'file' | 'line' | 'thing'

export interface ProblemSort {
  column: ProblemColumn
  direction: SortDirection
}

export interface ProblemView {
  severities: Readonly<Record<ProblemSeverity, boolean>>
  text: string
  entityOnly: boolean
  sort: ProblemSort
}

/**
 * No value: no product entity is selected.
 */
export type ProblemScope = ((problem: ProductProblem) => boolean) | undefined

export const START_VIEW: ProblemView = {
  severities: { error: true, warning: true, message: true },
  text: '',
  entityOnly: false,
  sort: { column: 'severity', direction: 'ascending' },
}

/**
 * True when a severity is off, the trimmed text is not empty, or `entityOnly` is on. The sort is not a filter.
 */
export const isFiltered = (view: ProblemView): boolean =>
  Object.values(view.severities).some((on) => !on) || view.text.trim() !== '' || view.entityOnly

/**
 * The view with the filters of `START_VIEW` and the sort of the view.
 */
export const clearFilters = (view: ProblemView): ProblemView => ({ ...START_VIEW, sort: view.sort })

/**
 * Ascending for a new column, the other direction for the same column.
 */
export const nextSort = (sort: ProblemSort, column: ProblemColumn): ProblemSort =>
  sort.column === column ?
    { column, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' }
  : { column, direction: 'ascending' }

const SEVERITY_RANK: Record<ProblemSeverity, number> = { error: 0, warning: 1, message: 2 }

/**
 * Compares two rows by a column, ascending. A row with no value of the column is not compared (`undefined`).
 */
const compareColumn = (column: ProblemColumn, a: ProductProblem, b: ProductProblem): number | undefined => {
  switch (column) {
    case 'severity':
      return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    case 'message':
      return compareCodePoints(a.message, b.message)
    case 'file':
      return a.file === undefined || b.file === undefined ? undefined : compareCodePoints(a.file, b.file)
    case 'thing':
      return a.thing === undefined || b.thing === undefined ?
          undefined
        : compareCodePoints(a.thing.label, b.thing.label)
    case 'line':
      return a.line === undefined || b.line === undefined ?
          undefined
        : a.line - b.line || (a.column ?? 0) - (b.column ?? 0)
  }
}

const hasValue = (column: ProblemColumn, problem: ProductProblem): boolean => {
  switch (column) {
    case 'file':
      return problem.file !== undefined
    case 'thing':
      return problem.thing !== undefined
    case 'line':
      return problem.line !== undefined
    default:
      return true
  }
}

const sortProblems = (problems: ProductProblem[], { column, direction }: ProblemSort): ProductProblem[] => {
  const sign = direction === 'ascending' ? 1 : -1
  // Array.prototype.sort is stable: ties keep the order of `orderProblems`.
  return problems.sort((a, b) => {
    const [hasA, hasB] = [hasValue(column, a), hasValue(column, b)]
    if (!hasA || !hasB) {
      return (hasA ? 0 : 1) - (hasB ? 0 : 1)
    }
    return sign * (compareColumn(column, a, b) ?? 0)
  })
}

const matchesText = (problem: ProductProblem, text: string): boolean =>
  [problem.message, problem.file, problem.thing?.label].some((value) => value?.toLowerCase().includes(text) === true)

/**
 * The shown rows: `orderProblems`, then the filters, then a stable sort.
 */
export const viewProblems = (
  problems: readonly ProductProblem[],
  view: ProblemView,
  scope: ProblemScope,
): ProductProblem[] => {
  const text = view.text.trim().toLowerCase()
  const shown = orderProblems(problems).filter(
    (problem) =>
      view.severities[problem.severity] &&
      (text === '' || matchesText(problem, text)) &&
      (!view.entityOnly || scope?.(problem) === true),
  )
  return sortProblems(shown, view.sort)
}

const PREFIX = 'product:'

/**
 * The test of a row for the selected entity of the product, or no value when no product entity is selected.
 */
export const entityScope = (selection: readonly string[], parts: PlaceParts): ProblemScope => {
  const [selected] = selection
  if (selection.length !== 1 || !selected.startsWith(PREFIX)) {
    return undefined
  }
  const entityId = selected.slice(PREFIX.length)
  const entity = parts.product?.entities.find(({ id }) => id === entityId)
  if (entity === undefined) {
    return undefined
  }
  const types = new Set<Id>(entity.components.map(({ type }) => type))
  return (problem) => {
    const { thing } = problem
    if (thing !== undefined && 'entity' in thing) {
      return thing.entity === entityId
    }
    if (thing?.kind === 'component-type') {
      return types.has(thing.componentType)
    }
    if (thing === undefined || thing.kind === 'script' || thing.kind === 'view') {
      const found = problemPlace(problem, parts)
      const type =
        thing?.componentType ?? (found.found && found.place.kind === 'code' ? found.place.componentType : undefined)
      return type !== undefined && types.has(type)
    }
    return false
  }
}
