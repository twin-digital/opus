// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel, moverScript } from '../full-size.ts'
import {
  checkCommit,
  drawnXCount,
  frameCommitSamples,
  frameSamples,
  motionSamples,
  type PageData,
} from './check-commit.ts'

const record = { attributeName: 'data-frame' }

describe('the check of a commit', () => {
  it('is valid when the commit wrote data-frame and the element shows the frame of the tick', () => {
    expect(checkCommit({ pending: [record], domFrame: 2, tickFrame: 2 })).toBe(true)
  })

  it('is not valid with no pending record: an earlier commit drew the tick', () => {
    expect(checkCommit({ pending: [], domFrame: 2, tickFrame: 2 })).toBe(false)
  })

  it('is not valid with the frame of the tick before: the commit does not draw the tick', () => {
    expect(checkCommit({ pending: [record], domFrame: 1, tickFrame: 2 })).toBe(false)
  })

  it('is not valid with no frame for the tick', () => {
    expect(checkCommit({ pending: [record], domFrame: undefined, tickFrame: undefined })).toBe(false)
  })

  it('is not valid when only data-x changed', () => {
    expect(checkCommit({ pending: [{ attributeName: 'data-x' }], domFrame: 2, tickFrame: 2 })).toBe(false)
  })

  it('is valid for the frame 0', () => {
    expect(checkCommit({ pending: [record], domFrame: 0, tickFrame: 0 })).toBe(true)
  })

  it.each([50, 33, 16])('has a first mover whose frame changes at each tick of %i ms', (step) => {
    const hero = fullSizeModel()
      .entities.flatMap((entity) => entity.components)
      .find((component) => component.id === fullSizeIds.movers[0])
    const props = Object.fromEntries(
      Object.entries(fullSizeIds.fields.mover).map(([name, id]) => [name, hero?.fields[id]]),
    )
    const handler = moverScript({ frame: true }).handlers['time/advance']
    let last = props.frame
    const same: number[] = []
    // 20,000 ticks are more than 18 times the 1,100 ticks of a case.
    for (let ticks = 1; ticks <= 20_000; ticks++) {
      const context = { event: { type: 'time/advance', now: ticks * step, ticks } }
      const next = handler(props, context as unknown as Parameters<typeof handler>[1]) as { frame: number }
      if (next.frame === last) {
        same.push(ticks)
      }
      last = next.frame
    }

    expect(same).toEqual([])
  })
})

describe('the samples of a frame case', () => {
  const arrivals = [1, 2, 3, 4, 5, 6].map((seq) => ({ seq, at: seq * 100, frame: seq }))
  const commits = {
    1: { at: 101, valid: false },
    2: { at: 203, valid: true },
    3: { at: 304, valid: true },
    4: { at: 405, valid: false },
    6: { at: 606, valid: true },
  }

  // The sequence number of each tick that the construct applied.
  const applied = [1, 2, 3, 4, 5, 6]

  it('gives the time of each valid tick after the discarded ticks, and counts each other tick as not valid', () => {
    // Tick 4 failed the check, and tick 5 has no commit of its own. Tick 6 is after the measured ticks.
    expect(frameSamples({ arrivals, commits }, 1, 4, applied)).toEqual({
      seqs: [2, 3, 4, 5],
      samples: [3, 4],
      notValid: 2,
      lost: 0,
    })
  })

  it('counts as not valid each tick of the construct that is missing between the first and the last measured tick', () => {
    // The page got no message for the ticks 3, 4, and 6. The input 5 is not a tick.
    const gaps = [1, 2, 7, 8].map((seq) => ({ seq, at: seq * 100, frame: seq }))
    const valid = Object.fromEntries(gaps.map(({ seq, at }) => [seq, { at: at + 1, valid: true }]))

    expect(frameSamples({ arrivals: gaps, commits: valid }, 1, 2, [1, 2, 3, 4, 6, 7, 8])).toEqual({
      seqs: [2, 7],
      samples: [1, 1],
      notValid: 3,
      lost: 3,
    })
  })

  it('does not count a missing tick before the first or after the last measured tick', () => {
    const gaps = [1, 3, 4, 6].map((seq) => ({ seq, at: seq * 100, frame: seq }))

    expect(frameSamples({ arrivals: gaps, commits }, 1, 2, applied).lost).toBe(0)
  })

  it('throws when the page holds too few ticks', () => {
    expect(() => frameSamples({ arrivals, commits }, 1, 6, applied)).toThrow('The page holds 6 ticks, not 7.')
  })
})

describe('the samples of the commits and of the motion', () => {
  const data = (): PageData => ({
    arrivals: [],
    commits: {},
    drawnBeforeProbe: 0,
    frameCommits: [
      { at: 90, ms: 1 },
      { at: 100, ms: 2 },
      { at: 130, ms: 3 },
      { at: 200, ms: 4 },
      { at: 201, ms: 5 },
    ],
    positions: [
      { at: 80, x: 0, y: 0 },
      { at: 100, x: 3, y: 4 },
      { at: 120, x: 3, y: 4 },
      { at: 140, x: 6, y: 8 },
      { at: 200, x: 6, y: 12 },
      { at: 220, x: 99, y: 99 },
    ],
  })

  it('keeps the frame commits from the first to the last arrival', () => {
    expect(frameCommitSamples(data(), 100, 200)).toEqual([2, 3, 4])
  })

  it('gives the distance of each pair of positions in the window', () => {
    expect(motionSamples(data(), 100, 200)).toEqual([0, 5, 4])
  })

  it('gives no sample for an empty window or one position', () => {
    expect(motionSamples(data(), 210, 300)).toEqual([])
    expect(motionSamples(data(), 130, 150)).toEqual([])
    expect(frameCommitSamples(data(), 300, 400)).toEqual([])
  })

  it('counts the distinct x of the window', () => {
    expect(drawnXCount(data(), 100, 200)).toBe(2)
    expect(drawnXCount(data(), 0, 1000)).toBe(4)
  })
})
