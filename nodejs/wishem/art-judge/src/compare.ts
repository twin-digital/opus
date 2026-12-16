import { InputError } from './inputs.js'

export interface Comparable {
  judgeVersion: string
  totals: { h: number; s: number | null; rating: number | null }
}

export interface HealthNoise {
  judgeVersion: string
  minDiff: number
  ratingMinDiff: number
}

const signed = (value: number, digits: number) => `${value < 0 ? '-' : '+'}${Math.abs(value).toFixed(digits)}`

const direction = (change: number, noise: number) =>
  Math.abs(change) < noise || change === 0 ? 'no change'
  : change > 0 ? 'up'
  : 'down'

const line = (name: string, before: number | null, after: number | null, noise: number | null) => {
  if (before === null || after === null) {
    return `${name}: not compared (no value)`
  }
  const change = Math.round((after - before) * 1e4) / 1e4
  if (noise === null) {
    return `${name}: ${direction(change, 0)} (${signed(change, 2)})`
  }
  return `${name}: ${direction(change, noise)} (${signed(change, 1)}, noise ${noise.toFixed(1)})`
}

/**
 * The lines of the compare of two results. A change of `totals.h` of 0 is no change. A change of `totals.s` or
 * `totals.rating` that is smaller than its noise in the health file is no change. Results and health file of
 * different judge versions give an `InputError` that names the versions.
 */
export const compareResults = (before: Comparable, after: Comparable, health: HealthNoise): string[] => {
  if (before.judgeVersion !== after.judgeVersion || before.judgeVersion !== health.judgeVersion) {
    throw new InputError(
      `different judge versions: old ${before.judgeVersion}, new ${after.judgeVersion}, health ${health.judgeVersion}`,
    )
  }
  return [
    line('H total', before.totals.h, after.totals.h, null),
    line('S total', before.totals.s, after.totals.s, health.minDiff),
    line('Rating', before.totals.rating, after.totals.rating, health.ratingMinDiff),
  ]
}
