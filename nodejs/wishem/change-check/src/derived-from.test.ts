import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const ship = ['ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', 'ttttmmmm', '........', '........']
const small = ['ttmm', 'ttmm', 'ttmm', '....']
const rule = { rule: 'derived-from', piece: 'icon', source: 'ship', minOverlap: 0.8, minColors: 0.8 }
const go = (iconAfter: string[], shipAfter = ship) =>
  run({ start: { ship, icon: small }, before: {}, after: { icon: iconAfter, ship: shipAfter } }, [rule])

describe('derived-from', () => {
  it('passes when the icon is the ship at a small size', () => {
    expect(go(['ttmm', 'ttmm', 'ttmm', '....'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with one pixel different', () => {
    expect(go(['ttmm', 'ttmm', 'tt.m', '....']).pass).toBe(true)
  })

  it('passes with a smaller ship and a larger icon (the same rule scales up)', () => {
    const result = run(
      { start: { ship: ['tm', 'tm'], icon: small }, before: {}, after: { icon: ['ttmm', 'ttmm', 'ttmm', 'ttmm'] } },
      [rule],
    )
    expect(result.pass).toBe(true)
  })

  it('fails with no change (the icon is not the ship)', () => {
    const result = go(['rrrr', 'rrrr', 'rrrr', 'rrrr'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message).join()).toContain('shape overlap')
  })

  it('fails when the shape is right and the colors are old (the icon did not follow the ship)', () => {
    const result = go(['tttt', 'tttt', 'tttt', '....'])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('color share')
  })

  it('fails when the icon is empty', () => {
    expect(go(['....', '....', '....', '....']).pass).toBe(false)
  })

  it('fails when the piece of the source is missing', () => {
    const result = run({ start: { icon: small }, before: {}, after: {} }, [rule])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('ship')
  })
})
