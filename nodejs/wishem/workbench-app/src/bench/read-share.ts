// The share of the reads of the time record of a wish (#2269).
import type { WishTimes } from '@thrashplay/wishem-agent'

export interface ReadShare {
  turns: number
  readingTurns: number
  turnsWithNoTokens: number
  modelMs: number
  readModelMs: number
  afterReadModelMs: number
  inputTokens: number
  readInputTokens: number
  afterReadInputTokens: number
  /**
   * 0 to 1.
   */
  timeShare: number
  /**
   * 0 to 1. 0 when `inputTokens` is 0.
   */
  tokenShare: number
  afterReadTimeShare: number
  afterReadTokenShare: number
}

const READ_TOOLS = ['readScript', 'readView']

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

const ratio = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole)

/**
 * The median of the numbers: the middle one, the mean of the two middle ones, or 0 for none.
 */
export const median = (numbers: readonly number[]): number => {
  const sorted = [...numbers].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return (
    sorted.length === 0 ? 0
    : sorted.length % 2 === 1 ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
  )
}

/**
 * The share of the model time and of the input tokens of the turns that read, and of the turns after a read.
 * Gives `undefined` when the record has no turn.
 */
export const readShare = (times: WishTimes): ReadShare | undefined => {
  const { turns, calls } = times
  if (turns.length === 0) {
    return undefined
  }
  const readEnds = calls.filter((row) => READ_TOOLS.includes(row.tool)).map((row) => row.startMs + row.ms)
  const rows = turns.map((turn, k) => {
    const from = k === 0 ? 0 : (turns[k - 1]?.atMs ?? 0)
    const ready = Math.max(
      from,
      ...calls.filter((row) => row.startMs >= from && row.startMs < turn.atMs).map((row) => row.startMs + row.ms),
    )
    const before = k === 0 ? 0 : (turns[k - 1]?.inputTokens ?? 0)
    const tokens = turn.inputTokens ?? 0
    return {
      reading: (turn.tools ?? []).some((tool) => READ_TOOLS.includes(tool)),
      afterRead: readEnds.some((end) => end >= from && end < turn.atMs),
      modelMs: Math.max(0, turn.atMs - ready),
      tokens,
      growth: Math.max(0, tokens - before),
      noTokens: turn.inputTokens === undefined,
    }
  })
  const reading = rows.filter((row) => row.reading)
  const after = rows.filter((row) => row.afterRead)
  const modelMs = sum(rows.map((row) => row.modelMs))
  const inputTokens = sum(rows.map((row) => row.tokens))
  const readModelMs = sum(reading.map((row) => row.modelMs))
  const readInputTokens = sum(reading.map((row) => row.tokens))
  const afterReadModelMs = sum(after.map((row) => row.modelMs))
  const afterReadInputTokens = sum(after.map((row) => row.growth))
  return {
    turns: rows.length,
    readingTurns: reading.length,
    turnsWithNoTokens: rows.filter((row) => row.noTokens).length,
    modelMs,
    readModelMs,
    afterReadModelMs,
    inputTokens,
    readInputTokens,
    afterReadInputTokens,
    timeShare: ratio(readModelMs, modelMs),
    tokenShare: ratio(readInputTokens, inputTokens),
    afterReadTimeShare: ratio(afterReadModelMs, modelMs),
    afterReadTokenShare: ratio(afterReadInputTokens, inputTokens),
  }
}

/**
 * The sum of the code bytes of the call rows of the record.
 */
export const readCodeBytes = (times: WishTimes): number => sum(times.calls.map((row) => row.codeBytes ?? 0))
