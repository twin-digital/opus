import type { ProductProblem, ProblemSeverity } from '@thrashplay/wishem-core'

const RANK: Record<ProblemSeverity, number> = { error: 0, warning: 1, message: 2 }

/**
 * Compares two texts by code point. Gives a number below 0, 0, or above 0.
 */
export const compareCodePoints = (a: string, b: string): number => {
  const left = Array.from(a, (char) => char.codePointAt(0) ?? 0)
  const right = Array.from(b, (char) => char.codePointAt(0) ?? 0)
  const common = Math.min(left.length, right.length)
  for (let index = 0; index < common; index++) {
    if (left[index] !== right[index]) {
      return left[index] - right[index]
    }
  }
  return left.length - right.length
}

const compareFiles = (a: string | undefined, b: string | undefined): number => {
  if (a === undefined || b === undefined) {
    return (a === undefined ? 1 : 0) - (b === undefined ? 1 : 0)
  }
  return compareCodePoints(a, b)
}

const compareLines = (a: number | undefined, b: number | undefined): number => (a ?? 0) - (b ?? 0)

/**
 * The problems in the order of the panel: errors, warnings, then messages; in one severity by file (a problem with no
 * file last); in one file by line (a problem with no line first); then by message. Equal rows keep their order.
 * Returns a new list.
 */
export const orderProblems = (problems: readonly ProductProblem[]): ProductProblem[] =>
  [...problems].sort(
    (a, b) =>
      RANK[a.severity] - RANK[b.severity] ||
      compareFiles(a.file, b.file) ||
      compareLines(a.line, b.line) ||
      compareCodePoints(a.message, b.message),
  )

/**
 * The number of errors, of warnings, and of messages.
 */
export const countProblems = (
  problems: readonly ProductProblem[],
): { errors: number; warnings: number; messages: number } => ({
  errors: problems.filter((problem) => problem.severity === 'error').length,
  warnings: problems.filter((problem) => problem.severity === 'warning').length,
  messages: problems.filter((problem) => problem.severity === 'message').length,
})
