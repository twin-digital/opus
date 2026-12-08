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

  it('gives the time of each valid tick after the discarded ticks, and counts each other tick as not valid', () => {
    // Tick 4 failed the check, and tick 5 has no commit of its own. Tick 6 is after the measured ticks.
    expect(frameSamples({ arrivals, commits }, 1, 4)).toEqual({ seqs: [2, 3, 4, 5], samples: [3, 4], notValid: 2 })
  })

  it('throws when the page holds too few ticks', () => {
    expect(() => frameSamples({ arrivals, commits }, 1, 6)).toThrow('The page holds 6 ticks, not 7.')
  })
})
