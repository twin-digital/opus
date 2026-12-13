import type { AdapterEvent } from '../adapters/types.js'
import type { CallRow } from '../tools/types.js'
import type { WishTimeTotals } from '../wishes/wish-list.js'

/**
 * One turn of the model, with the time from the start of the adapter in ms.
 */
export interface TurnTime {
  id: string
  atMs: number
  outputTokens?: number
  inputTokens?: number
  tools?: string[]
}

/**
 * One tool call of the session. `startMs` is the time from the start of the adapter in ms.
 */
export interface CallTime {
  tool: string
  startMs: number
  ms: number
  checkMs: number
  ok: boolean
  codeBytes?: number
}

/**
 * The time record of one wish.
 */
export interface WishTimes {
  version: 1
  wish: string
  startedAt: string
  totals: WishTimeTotals
  turns: readonly TurnTime[]
  calls: readonly CallTime[]
  droppedCalls: number
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

/**
 * Makes the time record of a wish. `t0` and `end` are `performance.now()` values. `modelMs` is the time outside tool
 * calls: the model, the Claude command, and the transport. `toolMs` is the sum of the durations of the calls.
 */
export const wishTimes = (input: {
  wish: string
  startedAt: string
  t0: number
  end: number
  turns: readonly TurnTime[]
  usage?: Extract<AdapterEvent, { type: 'usage' }>
  calls: { rows: readonly CallRow[]; dropped: number }
}): WishTimes => {
  const { wish, startedAt, t0, end, turns, usage, calls } = input
  const totalMs = Math.round(end - t0)
  const toolMs = sum(calls.rows.map((row) => Math.round(row.ms)))
  const checkMs = sum(calls.rows.map((row) => Math.round(row.checkMs)))
  const rowTokens = turns.filter((turn) => turn.outputTokens !== undefined)
  const outputTokens =
    usage?.outputTokens ?? (rowTokens.length === 0 ? undefined : sum(rowTokens.map((turn) => turn.outputTokens ?? 0)))
  const totals: WishTimeTotals = {
    totalMs,
    modelMs: Math.max(0, totalMs - toolMs),
    toolMs,
    checkMs,
    calls: calls.rows.length + calls.dropped,
    turns: usage?.turns ?? turns.length,
    ...(usage?.apiMs === undefined ? {} : { apiMs: Math.round(usage.apiMs) }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  }
  return {
    version: 1,
    wish,
    startedAt,
    totals,
    turns: turns.map((turn) => ({ ...turn, ...(turn.tools === undefined ? {} : { tools: [...turn.tools] }) })),
    calls: calls.rows.map((row) => ({
      tool: row.tool,
      startMs: Math.max(0, Math.round(row.start - t0)),
      ms: Math.round(row.ms),
      checkMs: Math.round(row.checkMs),
      ok: row.ok,
      ...(row.codeBytes === undefined ? {} : { codeBytes: row.codeBytes }),
    })),
    droppedCalls: calls.dropped,
  }
}
