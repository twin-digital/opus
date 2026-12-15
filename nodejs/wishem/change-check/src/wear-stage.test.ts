import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const whole = ['mmmm', 'mmmm', 'mmmm', 'mmmm']
const two = { rule: 'wear-stage', piece: 'piece_f_2', earlier: 'piece_f', min: 0.6, max: 0.9 }
const three = { rule: 'wear-stage', piece: 'piece_f_3', earlier: 'piece_f_2', base: 'piece_f', min: 0.25, max: 0.6 }
const stage2 = ['..mm', '.mmm', 'mmmm', 'mmmm']
const stage3 = ['....', '..mm', '..mm', 'mmmm']
const goTwo = (after: string[]) =>
  run({ start: { piece_f: whole, piece_f_2: whole }, before: {}, after: { piece_f_2: after } }, [two])
const goThree = (after: string[]) =>
  run(
    {
      start: { piece_f: whole, piece_f_2: whole, piece_f_3: whole },
      before: {},
      after: { piece_f_2: stage2, piece_f_3: after },
    },
    [three],
  )

describe('wear-stage', () => {
  it('passes for a stage with 81% of the base piece', () => {
    expect(goTwo(stage2)).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes for a different damage, and for a changed color next to the new edge', () => {
    expect(goTwo(['mmmm', 'mmmm', 'mmm.', 'mm..']).pass).toBe(true)
    expect(goTwo(['..mm', '.tmm', 'mmmm', 'mmmm']).pass).toBe(true)
  })

  it('passes for the third stage, with a share of the base piece and not of the stage before', () => {
    expect(goThree(stage3)).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('fails with no change (the share is too high)', () => {
    const result = goTwo(whole)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('100%')
  })

  it('fails when the stage is erased', () => {
    expect(goTwo(['....', '....', '....', '....']).pass).toBe(false)
  })

  it('fails when the stage has a pixel that the earlier stage has not', () => {
    const result = goThree(['m...', '..mm', '..mm', 'mmmm'])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('not in piece_f_2')
  })

  it('fails as damage when a pixel far from the new edge changed color', () => {
    const result = goTwo(['..mm', '.mmm', 'mmmm', 'mmmt'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails when the stage is another shape (a shifted piece)', () => {
    expect(goTwo(['mmm.', 'mmm.', 'mmm.', '....']).pass).toBe(false)
  })
})
