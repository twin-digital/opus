import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const piece_c = ['ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', '........', '........']
const small = ['ttmm', 'ttmm', 'ttmm', '....']
const rule = { rule: 'derived-from', piece: 'piece_d', source: 'piece_c', minOverlap: 0.8, minColors: 0.8 }
const go = (smallAfter: string[], largeAfter = piece_c) =>
  run({ start: { piece_c, piece_d: small }, before: {}, after: { piece_d: smallAfter, piece_c: largeAfter } }, [rule])

describe('derived-from', () => {
  it('passes when the piece_d is the piece_c at a small size', () => {
    expect(go(['ttmm', 'ttmm', 'ttmm', '....'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with one pixel different', () => {
    expect(go(['ttmm', 'ttmm', 'tt.m', '....']).pass).toBe(true)
  })

  it('passes with a smaller piece_c and a larger piece_d (the same rule scales up)', () => {
    const result = run(
      {
        start: { piece_c: ['tm', 'tm'], piece_d: small },
        before: {},
        after: { piece_d: ['ttmm', 'ttmm', 'ttmm', 'ttmm'] },
      },
      [rule],
    )
    expect(result.pass).toBe(true)
  })

  it('fails with no change (the piece_d is not the piece_c)', () => {
    const result = go(['rrrr', 'rrrr', 'rrrr', 'rrrr'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message).join()).toContain('shape overlap')
  })

  it('fails when the shape is right and the colors are old (the piece_d did not follow the piece_c)', () => {
    const result = go(['tttt', 'tttt', 'tttt', '....'])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('color share')
  })

  it('fails when the piece_d is empty', () => {
    expect(go(['....', '....', '....', '....']).pass).toBe(false)
  })

  it('fails when the piece of the source is missing', () => {
    const result = run({ start: { piece_d: small }, before: {}, after: {} }, [rule])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('piece_c')
  })
})
