import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const sample = ['tt.rr.tt', 'mttrrttm', 'mtmrrmtm', '.t.rr.t.']
const wide = sample.map((row) => `${row}.`)
const rule = {
  rule: 'moved-parts',
  piece: 'piece_e_2',
  reference: 'piece_e',
  fixed: [{ x: 3, y: 0, w: 2, h: 4 }],
  minChange: 0.1,
  minShare: 0.7,
  maxShare: 1.2,
  colorTolerance: 0.2,
  spread: 0.45,
  parts: [{ areas: [{ x: 0, y: 0, w: 3, h: 4 }] }, { areas: [{ x: 5, y: 0, w: 3, h: 4 }] }],
}
const go = (after: string[], extra: Record<string, unknown> = {}) =>
  run({ start: { piece_e: sample, piece_e_2: sample }, before: {}, after: { piece_e_2: after } }, [
    { ...rule, ...extra },
  ])

describe('moved-parts', () => {
  it('passes when the parts moved and the fixed area is the same', () => {
    expect(go(['tttrrttt', 'mttrrttm', 'mt.rr.tm', '...rr...'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different change of the parts', () => {
    expect(go(['tt.rr.tt', 'mttrrttm', 'mtmrrmtm', '.ttrrtt.']).pass).toBe(true)
  })

  it('compares with the same piece before the request when there is no reference', () => {
    const { reference: _reference, ...plain } = rule
    const moved = ['tttrrttt', 'mttrrttm', 'mt.rr.tm', '...rr...']
    const result = run({ start: { piece_e: sample, piece_e_2: sample }, before: {}, after: { piece_e_2: moved } }, [
      plain,
    ])
    expect(result.pass).toBe(true)
  })

  it('fails with no change', () => {
    const result = go(sample)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('moved by 0%')
  })

  it('fails as damage when the fixed area changed', () => {
    const result = go(['tttrrttt', 'mttrottm', 'mt.rr.tm', '...rr...'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails as damage when a pixel outside the parts changed', () => {
    const result = run(
      {
        start: { piece_e: wide, piece_e_2: wide },
        before: {},
        after: { piece_e_2: ['tttrrttt.', 'mttrrttm.', 'mt.rr.tm.', '...rr...x'] },
      },
      [{ ...rule, fixed: [{ x: 3, y: 0, w: 2, h: 4 }] }],
    )
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
    expect(result.failures.map((f) => f.message)).toContain('piece_e_2: 1 pixels outside the parts changed')
  })

  it('fails when the parts are erased', () => {
    const result = go(['...rr...', '...rr...', '...rr...', '...rr...'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message).join()).toContain('of its solid pixels')
  })

  it('fails when one part moved and the other did not', () => {
    const result = go(['tttrr.tt', 'mttrrttm', 'mt.rrmtm', '...rr.t.'])
    expect(result.pass).toBe(false)
    expect(result.failures.some((f) => f.message.includes('part 2'))).toBe(true)
  })

  it('fails when the parts moved by different amounts', () => {
    const result = go(['tttrrttt', 'mttrrttm', 'mt.rrmtm', '...rr.t.'], { minChange: 0.05 })
    expect(result.failures.some((f) => f.message.includes('different amounts'))).toBe(true)
  })

  it('fails when the parts do not join the fixed area', () => {
    const result = go(['tt.rr.tt', 'mt.rr.tm', 'mt.rr.tm', 'tt.rr.tt'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message)).toContain('piece_e_2: part 1 does not join the fixed area')
  })

  it('fails when the parts change their colors', () => {
    const result = go(['gggrrggg', 'gggrrggg', 'gg.rr.gg', '...rr...'])
    expect(result.failures.some((f) => f.message.includes('share of colors'))).toBe(true)
  })

  it('fails when a part has no solid pixel in the reference', () => {
    const empty = ['...rr...', '...rr...', '...rr...', '...rr...']
    const result = run({ start: { piece_e: empty, piece_e_2: empty }, before: {}, after: {} }, [rule])
    expect(result.failures[0]?.message).toContain('no solid pixel')
  })
})
