/**
 * The three numbers of a list of samples, in the unit of the samples.
 */
export interface Stats {
  readonly median: number
  /**
   * The sample at the position `ceil(0.95 × n)` of the sorted samples.
   */
  readonly p95: number
  readonly max: number
}

/**
 * Gives the numbers of `samples`. Throws for an empty list.
 */
export const stats = (samples: readonly number[]): Stats => {
  const count = samples.length
  if (count === 0) {
    throw new Error('The list has no sample.')
  }
  const sorted = [...samples].sort((a, b) => a - b)
  return {
    median: (sorted[Math.floor((count - 1) / 2)] + sorted[Math.floor(count / 2)]) / 2,
    // Whole numbers first: `0.95 * n` can be a little more than the exact value.
    p95: sorted[Math.ceil((95 * count) / 100) - 1],
    max: sorted[count - 1],
  }
}
