// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel, moverScript } from '../full-size.ts'
import { checkCommit, frameSamples } from './check-commit.ts'

const record = { attributeName: 'data-x' }

describe('the check of a commit', () => {
  it('is valid when the commit wrote data-x and the element shows the x of the tick', () => {
    expect(checkCommit({ pending: [record], domX: 111.5, tickX: 111.5 })).toBe(true)
  })

  it('is not valid with no pending record: an earlier commit drew the tick', () => {
    expect(checkCommit({ pending: [], domX: 111.5, tickX: 111.5 })).toBe(false)
  })

  it('is not valid with the x of the tick before: the commit does not draw the tick', () => {
    expect(checkCommit({ pending: [record], domX: 108, tickX: 111.5 })).toBe(false)
  })

  it('is not valid with no x for the tick', () => {
    expect(checkCommit({ pending: [record], domX: undefined, tickX: undefined })).toBe(false)
  })

  it.each([50, 33, 16])('has a first mover whose x changes at each tick of %i ms', (step) => {
    const hero = fullSizeModel()
      .entities.flatMap((entity) => entity.components)
      .find((component) => component.id === fullSizeIds.movers[0])
    const props = Object.fromEntries(
      Object.entries(fullSizeIds.fields.mover).map(([name, id]) => [name, hero?.fields[id]]),
    )
    const handler = moverScript().handlers['time/advance']
    let last = props.x
    const same: number[] = []
    // 20,000 ticks are more than 18 times the 1,100 ticks of a case.
    for (let ticks = 1; ticks <= 20_000; ticks++) {
      const context = { event: { type: 'time/advance', now: ticks * step, ticks } }
      const next = handler(props, context as unknown as Parameters<typeof handler>[1]) as { x: number }
      if (next.x === last) {
        same.push(ticks)
      }
      last = next.x
    }

    expect(same).toEqual([])
  })
})

describe('the samples of a frame case', () => {
  const arrivals = [1, 2, 3, 4, 5, 6].map((seq) => ({ seq, at: seq * 100, x: seq }))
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
    const gaps = [1, 2, 7, 8].map((seq) => ({ seq, at: seq * 100, x: seq }))
    const valid = Object.fromEntries(gaps.map(({ seq, at }) => [seq, { at: at + 1, valid: true }]))

    expect(frameSamples({ arrivals: gaps, commits: valid }, 1, 2, [1, 2, 3, 4, 6, 7, 8])).toEqual({
      seqs: [2, 7],
      samples: [1, 1],
      notValid: 3,
      lost: 3,
    })
  })

  it('does not count a missing tick before the first or after the last measured tick', () => {
    const gaps = [1, 3, 4, 6].map((seq) => ({ seq, at: seq * 100, x: seq }))

    expect(frameSamples({ arrivals: gaps, commits }, 1, 2, applied).lost).toBe(0)
  })

  it('throws when the page holds too few ticks', () => {
    expect(() => frameSamples({ arrivals, commits }, 1, 6, applied)).toThrow('The page holds 6 ticks, not 7.')
  })
})
