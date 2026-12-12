import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const head = ['..ooo..', '.ottto.', '.ottto.', '..ooo..', '.......']
const clear = { rule: 'clear-area', piece: 'pod', areas: [{ x: 1, y: 1, w: 2, h: 2 }], join: 1, ink: '#222222' }
const goClear = (after: string[]) => run({ start: { pod: head }, before: {}, after: { pod: after } }, [clear])

describe('clear-area', () => {
  it('passes when the area is empty and the new edge has the ink color', () => {
    const result = goClear(['..ooo..', '...oto.', '...oto.', '..ooo..', '.......'])
    expect(result).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different edge inside the join', () => {
    expect(goClear(['..ooo..', '...oto.', '...oto.', '..o.o..', '.......']).pass).toBe(true)
  })

  it('fails with no change: the area is not empty', () => {
    const result = goClear(head)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('not empty')
  })

  it('fails when the new edge is not ink (the area is cleared and the join is not)', () => {
    const result = goClear(['..ooo..', '...tto.', '...tto.', '..ooo..', '.......'])
    expect(result.failures[0]?.message).toContain('ink')
    expect(result.damage).toBe(false)
  })

  it('fails as damage when a pixel changed outside the area and its join', () => {
    const result = goClear(['..ooo..', '...oto.', '...oto.', '..ooo..', '.....o.'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails as damage when the whole picture is erased', () => {
    const result = goClear(['.......', '.......', '.......', '.......', '.......'])
    expect(result.damage).toBe(true)
  })
})

const ship = ['.mmmm.', 'ttwwtt', '.mttm.']
const glows = [
  { x: 0, y: 1, w: 2, h: 2 },
  { x: 4, y: 1, w: 2, h: 2 },
]
const amber = {
  rule: 'recolor-area',
  piece: 'ship',
  areas: glows,
  from: ['#00a0a0', '#80ffd0'],
  to: ['#f0a000', '#ffd040'],
}
const goArea = (after: string[]) => run({ start: { ship }, before: {}, after: { ship: after } }, [amber])

describe('recolor-area', () => {
  it('passes when the glows are amber', () => {
    expect(goArea(['.mmmm.', 'aawwaa', '.gttg.'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with amber and gold mixed', () => {
    expect(goArea(['.mmmm.', 'agwwga', '.gttg.']).pass).toBe(true)
  })

  it('fails with no change, and without damage', () => {
    const result = goArea(ship)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails as damage when the hull changed', () => {
    const result = goArea(['.mmmm.', 'aawwaa', '.gaag.'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails as damage when the core outside the areas turned amber', () => {
    const result = goArea(['.mmmm.', 'aaaaaa', '.gttg.'])
    expect(result.damage).toBe(true)
  })

  it('fails when a changed pixel has a color outside the group', () => {
    const result = goArea(['.mmmm.', 'rrwwrr', '.gttg.'])
    expect(result.failures.some((f) => f.message.includes('wrong color'))).toBe(true)
    expect(result.damage).toBe(false)
  })

  it('fails when a clear pixel of the area is filled', () => {
    const result = goArea(['.mmmm.', 'aawwaa', 'agttga'])
    expect(result.pass).toBe(false)
  })
})

describe('has-color-at', () => {
  const has = { rule: 'has-color-at', piece: 'ship', areas: glows, colors: ['#f0a000'], min: 2 }
  const goHas = (after: string[]) => run({ start: { ship }, before: {}, after: { ship: after } }, [has])

  it('passes with enough pixels of the color in the areas', () => {
    expect(goHas(['.mmmm.', 'aawwaa', '.gttg.']).pass).toBe(true)
    expect(goHas(['.mmmm.', 'attwaa', '.gttg.']).pass).toBe(true)
  })

  it('fails with no change, and with amber outside the areas', () => {
    expect(goHas(ship).pass).toBe(false)
    expect(goHas(['.aaaa.', 'ttwwtt', '.mttm.']).pass).toBe(false)
  })

  it('fails with a color near amber (gold)', () => {
    expect(goHas(['.mmmm.', 'ggwwgg', '.gttg.']).pass).toBe(false)
  })
})
