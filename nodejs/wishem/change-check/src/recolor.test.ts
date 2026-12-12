import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const shell = ['ottmo', 'orrro', 'ottmo']
const rule = { rule: 'recolor', piece: 'shell', from: ['#00a0a0', '#80ffd0'], to: ['#7030a0', '#401060', '#c090e0'] }
const go = (after: string[]) => run({ start: { shell }, before: {}, after: { shell: after } }, [rule])

describe('recolor', () => {
  it('passes when teal and mint become violet and lilac', () => {
    expect(go(['ovvlo', 'orrro', 'ovvlo'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different violet for the teal pixels', () => {
    expect(go(['oVVlo', 'orrro', 'oVVlo']).pass).toBe(true)
  })

  it('fails with no change, and without damage', () => {
    const result = go(shell)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails as damage when the red belly changed', () => {
    const result = go(['ovvlo', 'ovrro', 'ovvlo'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails when the new color is not in the group (amber)', () => {
    const result = go(['oaalo', 'orrro', 'oaalo'])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('no color of the new group')
  })

  it('fails when the light and dark colors swap', () => {
    const result = go(['olvvo', 'orrro', 'olvvo'])
    expect(result.failures.map((f) => f.message)).toContain(
      'shell: the order of the colors from light to dark is not kept',
    )
  })

  it('fails when the two colors become one color', () => {
    const result = go(['ovvvo', 'orrro', 'ovvvo'])
    expect(result.failures.map((f) => f.message)).toContain(
      'shell: the order of the colors from light to dark is not kept',
    )
  })

  it('fails when a pixel is erased (the outline changed), and it is no damage', () => {
    const result = go(['ovvlo', 'orrro', 'o.vlo'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures.some((f) => f.message.includes('outline'))).toBe(true)
  })
})
