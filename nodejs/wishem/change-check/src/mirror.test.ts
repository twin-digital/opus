import { describe, expect, it } from 'vitest'
import { run, useWorlds } from './test-world.js'

useWorlds()

const lopsided = ['omt..r', 'ott.m.']
const rule = { rule: 'mirror', piece: 'piece_b', half: 'left' }

describe('mirror', () => {
  it('passes when the right half mirrors the left half', () => {
    const result = run({ start: { piece_b: lopsided }, before: {}, after: { piece_b: ['omttmo', 'otttto'] } }, [rule])
    expect(result).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes when the left half mirrors the right half', () => {
    const start = { piece_b: ['.rtmmo', 'mmtttt'] }
    const result = run({ start, before: {}, after: { piece_b: ['ommmmo', 'tttttt'] } }, [{ ...rule, half: 'right' }])
    expect(result.pass).toBe(true)
  })

  it('passes for the top half, and keeps the middle line of an odd size', () => {
    const start = { piece_b: ['ot', 'mm', 'rr'] }
    const ok = run({ start, before: {}, after: { piece_b: ['ot', 'mm', 'ot'] } }, [{ ...rule, half: 'top' }])
    expect(ok.pass).toBe(true)
    const bad = run({ start, before: {}, after: { piece_b: ['ot', 'tt', 'ot'] } }, [{ ...rule, half: 'top' }])
    expect(bad.damage).toBe(true)
  })

  it('fails with no change, and without damage', () => {
    const result = run({ start: { piece_b: lopsided }, before: {}, after: {} }, [rule])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(result.failures[0]?.message).toContain('not the mirror')
  })

  it('fails as damage when the named half changed and the other half mirrors it', () => {
    const after = { piece_b: ['omttmo', 'orrrro'] }
    const result = run({ start: { piece_b: lopsided }, before: {}, after }, [rule])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails as damage when the right half is copied to the left half', () => {
    const result = run({ start: { piece_b: lopsided }, before: {}, after: { piece_b: ['r....r', '.m..m.'] } }, [rule])
    expect(result.damage).toBe(true)
  })

  it('fails as damage when the picture is erased', () => {
    const result = run({ start: { piece_b: lopsided }, before: {}, after: { piece_b: ['......', '......'] } }, [rule])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
  })

  it('fails when the size changed', () => {
    const result = run({ start: { piece_b: lopsided }, before: {}, after: { piece_b: ['omttmo'] } }, [rule])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('size')
  })
})
