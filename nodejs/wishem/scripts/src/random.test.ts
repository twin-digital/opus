import { describe, expect, it } from 'vitest'
import { createRandom } from './random.js'

const COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const OTHER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

const take = (random: () => number, count: number): number[] => Array.from({ length: count }, () => random())

describe('createRandom', () => {
  it('gives the same numbers for the same input', () => {
    expect(take(createRandom(7, COMPONENT), 3)).toEqual(take(createRandom(7, COMPONENT), 3))
  })

  it('gives numbers from 0 to less than 1', () => {
    const numbers = take(createRandom(1, COMPONENT), 2000)
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...numbers)).toBeLessThan(1)
    expect(new Set(numbers).size).toBeGreaterThan(1990)
  })

  it('gives a different first number for a different sequence number', () => {
    expect(createRandom(7, COMPONENT)()).not.toBe(createRandom(8, COMPONENT)())
  })

  it('gives different sequences to two components of one input', () => {
    expect(take(createRandom(7, COMPONENT), 3)).not.toEqual(take(createRandom(7, OTHER), 3))
  })

  it('does not join the sequence number and the component in an ambiguous way', () => {
    expect(createRandom(1, '2:x')()).not.toBe(createRandom(12, 'x')())
  })

  it('gives the numbers of the fixed algorithm', () => {
    expect(take(createRandom(7, COMPONENT), 3)).toMatchInlineSnapshot(`
      [
        0.6886929948814213,
        0.08824179274961352,
        0.3436182257719338,
      ]
    `)
  })

  it('gives a new generator that restarts at each call', () => {
    const first = createRandom(7, COMPONENT)
    first()
    first()
    expect(createRandom(7, COMPONENT)()).toBe(take(createRandom(7, COMPONENT), 1)[0])
  })

  it('gives a value that differs after a step back, with a new sequence number', () => {
    const firstRun = take(createRandom(7, COMPONENT), 5)
    const afterStepBack = take(createRandom(8, COMPONENT), 5)
    expect(afterStepBack).not.toEqual(firstRun)
  })
})
