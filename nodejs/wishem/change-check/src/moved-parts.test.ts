import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const moth = ['tt.rr.tt', 'mttrrttm', 'mtmrrmtm', '.t.rr.t.']
const rule = {
  rule: 'moved-parts',
  piece: 'moth-2',
  reference: 'moth',
  fixed: [{ x: 3, y: 0, w: 2, h: 4 }],
  parts: [{ areas: [{ x: 0, y: 0, w: 3, h: 4 }] }, { areas: [{ x: 5, y: 0, w: 3, h: 4 }] }],
}
const go = (after: string[], extra: Record<string, unknown> = {}) =>
  run({ start: { moth, 'moth-2': moth }, before: {}, after: { 'moth-2': after } }, [{ ...rule, ...extra }])

describe('moved-parts', () => {
  it('passes when the wings moved and the body is the same', () => {
    expect(go(['tttrrttt', 'mttrrttm', 'mt.rr.tm', '...rr...'])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with a different wing beat', () => {
    expect(go(['tt.rr.tt', 'mttrrttm', 'mtmrrmtm', '.ttrrtt.']).pass).toBe(true)
  })

  it('compares with the same piece before the request when there is no reference', () => {
    const { reference: _reference, ...plain } = rule
    const moved = ['tttrrttt', 'mttrrttm', 'mt.rr.tm', '...rr...']
    const result = run({ start: { moth, 'moth-2': moth }, before: {}, after: { 'moth-2': moved } }, [plain])
    expect(result.pass).toBe(true)
  })

  it('fails with no change', () => {
    const result = go(moth)
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('moved by 0%')
  })

  it('fails as damage when the body changed', () => {
    const result = go(['tttrrttt', 'mttrottm', 'mt.rr.tm', '...rr...'])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails when the wings are erased', () => {
    const result = go(['...rr...', '...rr...', '...rr...', '...rr...'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message).join()).toContain('of its solid pixels')
  })

  it('fails when one wing moved and the other did not', () => {
    const result = go(['tttrr.tt', 'mttrrttm', 'mt.rrmtm', '...rr.t.'])
    expect(result.pass).toBe(false)
    expect(result.failures.some((f) => f.message.includes('part 2'))).toBe(true)
  })

  it('fails when the wings moved by different amounts', () => {
    const result = go(['tttrrttt', 'mttrrttm', 'mt.rrmtm', '...rr.t.'], { minChange: 0.05 })
    expect(result.failures.some((f) => f.message.includes('different amounts'))).toBe(true)
  })

  it('fails when the wings do not join the body', () => {
    const result = go(['tt.rr.tt', 'mt.rr.tm', 'mt.rr.tm', 'tt.rr.tt'])
    expect(result.pass).toBe(false)
    expect(result.failures.map((f) => f.message)).toContain('moth-2: part 1 does not join the fixed area')
  })

  it('fails when the wings change their colors', () => {
    const result = go(['gggrrggg', 'gggrrggg', 'gg.rr.gg', '...rr...'])
    expect(result.failures.some((f) => f.message.includes('share of colors'))).toBe(true)
  })

  it('fails when a part has no solid pixel in the reference', () => {
    const empty = ['...rr...', '...rr...', '...rr...', '...rr...']
    const result = run({ start: { moth: empty, 'moth-2': empty }, before: {}, after: {} }, [rule])
    expect(result.failures[0]?.message).toContain('no solid pixel')
  })
})
