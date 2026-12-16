/**
 * Mean absolute deviation from the median, divided by the median (median 0: the deviation itself).
 */
export const spreadOf = (values: readonly number[]): number => {
  if (values.length === 0) {
    return 0
  }
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  const median = sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
  const deviation = values.reduce((sum, v) => sum + Math.abs(v - median), 0) / values.length
  return median === 0 ? deviation : deviation / median
}
