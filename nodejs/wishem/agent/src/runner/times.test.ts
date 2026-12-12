import { describe, expect, it } from 'vitest'
import type { CallRow } from '../tools/types.js'
import { wishTimes } from './times.js'

const row = (tool: string, start: number, ms: number, checkMs = 0, ok = true): CallRow => ({
  tool,
  start,
  ms,
  checkMs,
  ok,
})

const base = { wish: 'wish-1', startedAt: '2026-12-12T09:14:03.120Z', t0: 1000, end: 1446000 }

describe('wishTimes', () => {
  it('makes the totals of the spec example', () => {
    const rows = [row('writeScript', 1100, 144800, 92300), ...Array.from({ length: 21 }, () => row('x', 1200, 0))]
    const times = wishTimes({
      ...base,
      end: 1000 + 446000,
      turns: Array.from({ length: 31 }, (_, index) => ({ id: `m${String(index)}`, atMs: index })),
      calls: { rows, dropped: 0 },
    })
    expect(times).toMatchObject({ version: 1, wish: 'wish-1', startedAt: base.startedAt, droppedCalls: 0 })
    expect(times.totals).toEqual({
      totalMs: 446000,
      modelMs: 301200,
      toolMs: 144800,
      checkMs: 92300,
      calls: 22,
      turns: 31,
    })
  })

  it('copies the input tokens and the tools of a turn, and the code bytes of a call', () => {
    const times = wishTimes({
      ...base,
      turns: [
        { id: 'a', atMs: 1, inputTokens: 300, tools: ['readView'] },
        { id: 'b', atMs: 2 },
      ],
      calls: { rows: [{ ...row('readView', 1100, 5), codeBytes: 5120 }, row('writeView', 1200, 5)], dropped: 0 },
    })
    expect(times.turns).toEqual([
      { id: 'a', atMs: 1, inputTokens: 300, tools: ['readView'] },
      { id: 'b', atMs: 2 },
    ])
    expect(times.calls[0]).toMatchObject({ tool: 'readView', codeBytes: 5120 })
    expect(times.calls[1]).not.toHaveProperty('codeBytes')
  })

  it('rounds each ms value and the start of a call, and the start is not less than 0', () => {
    const times = wishTimes({
      ...base,
      end: 1010.6,
      turns: [{ id: 'm1', atMs: 3 }],
      calls: { rows: [row('a', 1000.4, 2.4, 1.6), row('b', 990, 0.5)], dropped: 0 },
    })
    expect(times.totals).toMatchObject({ totalMs: 11, toolMs: 3, checkMs: 2, modelMs: 8 })
    expect(times.calls).toEqual([
      { tool: 'a', startMs: 0, ms: 2, checkMs: 2, ok: true },
      { tool: 'b', startMs: 0, ms: 1, checkMs: 0, ok: true },
    ])
  })

  it('does not let the model time go below 0, and counts the dropped calls', () => {
    const times = wishTimes({
      ...base,
      end: 1100,
      turns: [],
      calls: { rows: [row('a', 1010, 500)], dropped: 3 },
    })
    expect(times.totals).toMatchObject({ modelMs: 0, calls: 4, turns: 0 })
    expect(times.droppedCalls).toBe(3)
  })

  it('takes turns, apiMs, and outputTokens from usage, else turns from the rows', () => {
    const turns = [
      { id: 'a', atMs: 1, outputTokens: 10 },
      { id: 'b', atMs: 2 },
      { id: 'c', atMs: 3, outputTokens: 5 },
    ]
    const withUsage = wishTimes({
      ...base,
      turns,
      usage: { type: 'usage', apiMs: 288.4, turns: 7, outputTokens: 99 },
      calls: { rows: [], dropped: 0 },
    })
    expect(withUsage.totals).toMatchObject({ turns: 7, apiMs: 288, outputTokens: 99 })
    const without = wishTimes({ ...base, turns, calls: { rows: [], dropped: 0 } })
    expect(without.totals).toMatchObject({ turns: 3, outputTokens: 15 })
    expect(without.totals).not.toHaveProperty('apiMs')
    const none = wishTimes({ ...base, turns: [{ id: 'a', atMs: 1 }], calls: { rows: [], dropped: 0 } })
    expect(none.totals).not.toHaveProperty('outputTokens')
    const usageNoTurns = wishTimes({
      ...base,
      turns,
      usage: { type: 'usage', apiMs: 5 },
      calls: { rows: [], dropped: 0 },
    })
    expect(usageNoTurns.totals).toMatchObject({ turns: 3, apiMs: 5, outputTokens: 15 })
  })
})
