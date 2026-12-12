// The share of the reads of the time record of a wish (#2269).
import { describe, expect, it } from 'vitest'
import type { CallTime, TurnTime, WishTimes } from '@thrashplay/wishem-agent'
import { median, readCodeBytes, readShare } from './read-share.ts'

const record = (turns: TurnTime[], calls: CallTime[]): WishTimes => ({
  version: 1,
  wish: 'w',
  startedAt: '2026-12-12T00:00:00.000Z',
  totals: { totalMs: 0, modelMs: 0, toolMs: 0, checkMs: 0, calls: 0, turns: 0 },
  turns,
  calls,
  droppedCalls: 0,
})

const call = (tool: string, startMs: number, ms: number, codeBytes?: number): CallTime => ({
  tool,
  startMs,
  ms,
  checkMs: 0,
  ok: true,
  ...(codeBytes === undefined ? {} : { codeBytes }),
})

// A turn at 4000 ms that reads (10000 tokens), a call from 4100 to 4200 ms, a turn at 10200 ms (30000 tokens).
const twoTurns = () =>
  record(
    [
      { id: 'a', atMs: 4000, inputTokens: 10000, tools: ['readScript'] },
      { id: 'b', atMs: 10200, inputTokens: 30000 },
    ],
    [call('readScript', 4100, 100, 500)],
  )

describe('readShare', () => {
  it('gives the shares of two turns, one of which reads', () => {
    const share = readShare(twoTurns())
    expect(share).toMatchObject({
      turns: 2,
      readingTurns: 1,
      turnsWithNoTokens: 0,
      modelMs: 10000,
      readModelMs: 4000,
      afterReadModelMs: 6000,
      inputTokens: 40000,
      readInputTokens: 10000,
      afterReadInputTokens: 20000,
    })
    expect(share?.timeShare).toBeCloseTo(0.4)
    expect(share?.tokenShare).toBeCloseTo(0.25)
    expect(share?.afterReadTimeShare).toBeCloseTo(0.6)
    expect(share?.afterReadTokenShare).toBeCloseTo(0.5)
  })

  it('gives undefined for a record with no turn', () => {
    expect(readShare(record([], [call('readScript', 0, 5)]))).toBeUndefined()
  })

  it('counts a turn with no tokens as 0 tokens and reports it', () => {
    const share = readShare(
      record(
        [
          { id: 'a', atMs: 1000, tools: ['readView'] },
          { id: 'b', atMs: 3000, inputTokens: 100 },
        ],
        [],
      ),
    )
    expect(share?.turnsWithNoTokens).toBe(1)
    expect(share?.inputTokens).toBe(100)
    expect(share?.readInputTokens).toBe(0)
    expect(share?.timeShare).toBeCloseTo(1 / 3)
  })

  it('gives a token share of 0 when no turn has tokens', () => {
    const share = readShare(record([{ id: 'a', atMs: 1000, tools: ['readScript'] }], []))
    expect(share?.tokenShare).toBe(0)
    expect(share?.afterReadTokenShare).toBe(0)
    expect(share?.timeShare).toBe(1)
  })

  it('does not count a turn with another tool as a reading turn', () => {
    const share = readShare(record([{ id: 'a', atMs: 1000, tools: ['writeScript'], inputTokens: 5 }], []))
    expect(share?.readingTurns).toBe(0)
    expect(share?.timeShare).toBe(0)
  })

  it('moves the ready time of a turn to the end of a call that starts before it and ends after it', () => {
    // The call starts in the window of turn 2 (at 1500) and ends at 5000, after turn 2 (at 2000): model time 0.
    const share = readShare(
      record(
        [
          { id: 'a', atMs: 1000, inputTokens: 1, tools: ['readScript'] },
          { id: 'b', atMs: 2000, inputTokens: 2 },
          { id: 'c', atMs: 6000, inputTokens: 3 },
        ],
        [call('readScript', 1500, 3500)],
      ),
    )
    // Turn b: ready 5000, model 0. Turn c: ready max(2000, none in [2000,6000)) = 2000, model 4000.
    expect(share?.modelMs).toBe(1000 + 0 + 4000)
    // The call ends at 5000, in [2000, 6000): turn c is an after-read turn.
    expect(share?.afterReadModelMs).toBe(4000)
    expect(share?.afterReadInputTokens).toBe(1)
  })

  it('counts the model time of the first turn from 0', () => {
    const share = readShare(record([{ id: 'a', atMs: 800, tools: ['readScript'], inputTokens: 7 }], []))
    expect(share?.modelMs).toBe(800)
    expect(share?.afterReadModelMs).toBe(0)
  })
})

describe('readCodeBytes', () => {
  it('sums the code bytes of the call rows', () => {
    expect(
      readCodeBytes(record([], [call('readScript', 0, 1, 15), call('readView', 1, 1, 30), call('writeScript', 2, 1)])),
    ).toBe(45)
  })
})

describe('median', () => {
  it('gives the middle of an odd count, the mean of an even count, and 0 of none', () => {
    expect(median([5, 1, 3])).toBe(3)
    expect(median([1, 2, 3, 10])).toBe(2.5)
    expect(median([])).toBe(0)
  })
})
