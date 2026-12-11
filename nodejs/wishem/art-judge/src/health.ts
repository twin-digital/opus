import { scoreAbsolute, totalS } from './absolute.js'
import type { Brief, Slot } from './inputs.js'
import type { Ladder } from './ladder.js'
import { measure } from './measure.js'
import type { JudgePack } from './pack.js'
import { rateAgainstLadder } from './pairwise.js'
import { round4 } from './round.js'
import type { ModelRunner } from './runner.js'
import { renderSheet } from './sheet.js'

export interface Spread {
  mean: number
  sd: number
}

export interface HealthResult {
  judgeVersion: string
  repeats: number
  levels: { level: number; s: Spread; rating: Spread }[]
  rankStability: number
  hSpread: 0 | 1
  minDiff: number
  ratingMinDiff: number
}

/**
 * Kendall tau-b of two lists of equal length. A tied pair counts 0 in the numerator, and the tie counts
 * in the denominator by the tau-b rule. With no pair that is not tied, the result is 0.
 */
/**
 * A level of the health run has no valid pairwise answer.
 */
export class PairwiseFailedError extends Error {}

export const kendallTau = (xs: readonly number[], ys: readonly number[]): number => {
  let concordant = 0
  let discordant = 0
  let tiedX = 0
  let tiedY = 0
  let pairs = 0
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      pairs++
      const dx = Math.sign((xs[i] ?? 0) - (xs[j] ?? 0))
      const dy = Math.sign((ys[i] ?? 0) - (ys[j] ?? 0))
      if (dx === 0) {
        tiedX++
      }
      if (dy === 0) {
        tiedY++
      }
      if (dx !== 0 && dy !== 0) {
        if (dx === dy) {
          concordant++
        } else {
          discordant++
        }
      }
    }
  }
  const denominator = Math.sqrt((pairs - tiedX) * (pairs - tiedY))
  return denominator === 0 ? 0 : (concordant - discordant) / denominator
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length

// The standard deviation of the values (the divisor is the count, as for the `sd` of a criterion).
const deviation = (values: readonly number[]) => {
  const centre = mean(values)
  return Math.sqrt(mean(values.map((value) => (value - centre) ** 2)))
}

const spread = (values: readonly number[]): Spread => ({
  mean: round4(mean(values)),
  sd: round4(deviation(values)),
})

const pooled = (sets: readonly (readonly number[])[]) =>
  2 * Math.sqrt(mean(sets.map((values) => deviation(values) ** 2)))

/**
 * Judges the selected levels of the ladder `repeats` times each, with the seed `repeat + 1`, and measures each
 * level two times. The order of the runs is by repeat, then by level. A total with no value counts 0.
 * A level with no valid pairwise answer throws `PairwiseFailedError`.
 */
export const runHealth = async ({
  runner,
  pack,
  rubric,
  brief,
  slots,
  ladder,
  levels,
  repeats,
  judgeVersion,
}: {
  runner: ModelRunner
  pack: JudgePack
  rubric: string
  brief: Brief
  slots: readonly Slot[]
  ladder: Ladder
  levels: readonly number[]
  repeats: number
  judgeVersion: string
}): Promise<HealthResult> => {
  const chosen = ladder.levels.filter(({ level }) => levels.includes(level))
  const totals = new Map(chosen.map(({ level }) => [level, { s: [] as number[], rating: [] as number[] }] as const))
  const orders: number[][] = []

  for (let repeat = 0; repeat < repeats; repeat++) {
    const sOfLevels: number[] = []
    for (const { level, images } of chosen) {
      const sheet = renderSheet({ images, slots, brief })
      const s = await scoreAbsolute({ runner, pack, rubric, brief, slots, images, sheet, seed: repeat + 1 })
      const pairwise = await rateAgainstLadder({ runner, pack, brief, sheet, ladder, slots })
      const total = totalS(s) ?? 0
      totals.get(level)?.s.push(total)
      if (pairwise.rating === null) {
        throw new PairwiseFailedError(
          `level ${level}, repeat ${repeat + 1}: ${pairwise.errors.at(-1) ?? 'no valid answer'}`,
        )
      }
      totals.get(level)?.rating.push(pairwise.rating)
      sOfLevels.push(total)
    }
    orders.push(sOfLevels)
  }

  let hSpread: 0 | 1 = 0
  for (const { images } of chosen) {
    const run = () => measure({ images, missing: [], slots, brief, pack }).h
    if (run() !== run()) {
      hSpread = 1
    }
  }

  const damage = chosen.map(({ level }) => -level)
  return {
    judgeVersion,
    repeats,
    levels: chosen.map(({ level }) => ({
      level,
      s: spread(totals.get(level)?.s ?? []),
      rating: spread(totals.get(level)?.rating ?? []),
    })),
    rankStability: round4(mean(orders.map((order) => kendallTau(order, damage)))),
    hSpread,
    minDiff: round4(pooled([...totals.values()].map((value) => value.s))),
    ratingMinDiff: round4(pooled([...totals.values()].map((value) => value.rating))),
  }
}
