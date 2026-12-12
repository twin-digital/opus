import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const piece_a = ['ottmo', 'orrro', 'ottmo']
const rule = { rule: 'recolor', piece: 'piece_a', from: ['#00a0a0', '#80ffd0'], to: ['#7030a0', '#401060', '#c090e0'] }
const go = (after: string[]) => run({ start: { piece_a }, before: {}, after: { piece_a: after } }, [rule])

describe('recolor', () => {
  it('passes when the colors of group 1 become the colors of group 2', () => {
    expect(go(['ovvlo', 'orrro', 'ovvlo'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different color of group 2 for a pixel', () => {
    expect(go(['oVVlo', 'orrro', 'oVVlo']).pass).toBe(true)
  })

  it('fails with no change, and without damage', () => {
    const result = go(piece_a)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails as damage when a pixel outside the group changed', () => {
    const result = go(['ovvlo', 'ovrro', 'ovvlo'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails when the new color is not in the group (an unrelated color)', () => {
    const result = go(['oaalo', 'orrro', 'oaalo'])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('no color of the new group')
  })

  it('fails when the light and dark colors swap', () => {
    const result = go(['olvvo', 'orrro', 'olvvo'])
    expect(result.failures.map((f) => f.message)).toContain(
      'piece_a: the order of the colors from light to dark is not kept',
    )
  })

  it('fails when the two colors become one color', () => {
    const result = go(['ovvvo', 'orrro', 'ovvvo'])
    expect(result.failures.map((f) => f.message)).toContain(
      'piece_a: the order of the colors from light to dark is not kept',
    )
  })

  it('fails when a pixel is erased (the outline changed), and it is no damage', () => {
    const result = go(['ovvlo', 'orrro', 'o.vlo'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures.some((f) => f.message.includes('outline'))).toBe(true)
  })
})
