import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'
import type { RuleSpec } from './types.js'

useWorlds()

const shape = ['..ooo..', '.ottto.', '.ottto.', '..ooo..', '.......']
const clear = { rule: 'clear-area', piece: 'piece_b', areas: [{ x: 1, y: 1, w: 2, h: 2 }], join: 1, ink: '#222222' }
const goClear = (after: string[]) => run({ start: { piece_b: shape }, before: {}, after: { piece_b: after } }, [clear])

describe('clear-area', () => {
  it('passes when the area is empty and the new edge has the ink color', () => {
    const result = goClear(['..ooo..', '...oto.', '...oto.', '..ooo..', '.......'])
    expect(result).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different edge inside the join', () => {
    expect(goClear(['..ooo..', '...oto.', '...oto.', '..o.o..', '.......']).pass).toBe(true)
  })

  it('fails with no change: the area is not empty', () => {
    const result = goClear(shape)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('not empty')
    expect(result.failures.map((f) => f.key)).toEqual(['clear-area-gone'])
  })

  it('gives both keys when the area is not empty and the edge has not the ink color', () => {
    const result = goClear(['..ooo..', '.tttto.', '.tttto.', '..ooo..', '.......'])
    expect(result.failures.map((f) => f.key)).toEqual(['clear-area-gone', 'clear-area-outline'])
  })

  it('gives only the gone key when the area is not empty and the edge has the ink color', () => {
    const result = goClear(['..ooo..', '.oooto.', '.oooto.', '..ooo..', '.......'])
    expect(result.failures.map((f) => f.key)).toEqual(['clear-area-gone'])
  })

  it('fails when the new edge is not ink (the area is cleared and the join is not)', () => {
    const result = goClear(['..ooo..', '...tto.', '...tto.', '..ooo..', '.......'])
    expect(result.failures[0]?.message).toContain('ink')
    expect(result.failures.map((f) => f.key)).toEqual(['clear-area-outline'])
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

describe('clear-area with a list of ink colors', () => {
  const block = ['........', '.oooooo.', '.otttto.', '.otttto.', '.otttto.', '.oooooo.', '........', '........']
  const ring = (letter: string) => [
    '........',
    `.${letter.repeat(6)}.`,
    `.${letter}....${letter}.`,
    `.${letter}....${letter}.`,
    `.${letter}....${letter}.`,
    `.${letter.repeat(6)}.`,
    '........',
    '........',
  ]
  const listed: RuleSpec = { ...clear, areas: [{ x: 2, y: 2, w: 4, h: 3 }], ink: ['#222222', '#f0a000'] }
  const goList = (after: string[], rule: RuleSpec = listed) =>
    run({ start: { block }, before: {}, after: { block: after } }, [{ ...rule, piece: 'block' }])

  it('passes with the first listed color on the edge', () => {
    expect(goList(ring('o'))).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with the second listed color on the edge', () => {
    expect(goList(ring('a'))).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('fails when the edge has a color that is not listed', () => {
    const result = goList(ring('r'))
    expect(result.failures.map((f) => f.key)).toEqual(['clear-area-outline'])
  })

  it('fails when a stump is left in the area', () => {
    const stump = ring('a')
    stump[3] = '.a.tt.a.'
    expect(goList(stump).failures.map((f) => f.key)).toContain('clear-area-gone')
  })

  it('still accepts one color as a string', () => {
    const one = { ...listed, ink: '#f0a000' }
    expect(goList(ring('a'), one).pass).toBe(true)
    expect(goList(ring('o'), one).pass).toBe(false)
  })

  it('refuses an empty list', () => {
    expect(goList(ring('o'), { ...listed, ink: [] }).failures[0]?.message).toContain('ink')
  })
})

const piece_c = ['.mmmm.', 'ttwwtt', '.mttm.']
const areas1 = [
  { x: 0, y: 1, w: 2, h: 2 },
  { x: 4, y: 1, w: 2, h: 2 },
]
const toGroup2 = {
  rule: 'recolor-area',
  piece: 'piece_c',
  areas: areas1,
  from: ['#00a0a0', '#80ffd0'],
  to: ['#f0a000', '#ffd040'],
}
const goArea = (after: string[]) => run({ start: { piece_c }, before: {}, after: { piece_c: after } }, [toGroup2])

describe('recolor-area', () => {
  it('passes when the areas have the colors of group 2', () => {
    expect(goArea(['.mmmm.', 'aawwaa', '.gttg.'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with the colors of group 2 mixed', () => {
    expect(goArea(['.mmmm.', 'agwwga', '.gttg.']).pass).toBe(true)
  })

  it('fails with no change, and without damage', () => {
    const result = goArea(piece_c)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails as damage when a pixel outside the areas changed', () => {
    const result = goArea(['.mmmm.', 'aawwaa', '.gaag.'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails as damage when a pixel outside the areas took a color of group 2', () => {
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
  const has = { rule: 'has-color-at', piece: 'piece_c', areas: areas1, colors: ['#f0a000'], min: 2 }
  const goHas = (after: string[]) => run({ start: { piece_c }, before: {}, after: { piece_c: after } }, [has])

  it('passes with enough pixels of the color in the areas', () => {
    expect(goHas(['.mmmm.', 'aawwaa', '.gttg.']).pass).toBe(true)
    expect(goHas(['.mmmm.', 'attwaa', '.gttg.']).pass).toBe(true)
  })

  it('fails with no change, and with the color outside the areas', () => {
    expect(goHas(piece_c).pass).toBe(false)
    expect(goHas(['.aaaa.', 'ttwwtt', '.mttm.']).pass).toBe(false)
  })

  it('fails with a color near the wanted color', () => {
    expect(goHas(['.mmmm.', 'ggwwgg', '.gttg.']).pass).toBe(false)
  })
})
