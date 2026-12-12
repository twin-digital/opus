import { describe, expect, it } from 'vitest'
import { PALETTE, png, run, useWorlds } from './test-world.js'

useWorlds()

const piece_b = ['ott', 'orr']
const piece_c = ['mmm', 'mm.']
const general = { rule: 'general', palette: PALETTE }
const named = { rule: 'equals', piece: 'piece_b', state: 'before' }
const base = { start: { piece_b, piece_c }, before: {} }
const messages = (result: { failures: { message: string }[] }) => result.failures.map((f) => f.message).join('\n')

describe('general', () => {
  it('passes when only the named piece changed, with the palette and the size', () => {
    const result = run({ ...base, after: { piece_b: ['ovv', 'orr'] } }, [{ ...general, named: ['piece_b'] }])
    expect(result).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with no change', () => {
    expect(run({ ...base, after: {} }, [named, general]).pass).toBe(true)
  })

  it('takes the named pieces from the other rules of the request', () => {
    const result = run({ ...base, after: { piece_c: ['mmm', 'mmm'] } }, [named, general])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('piece_c: the piece changed')
  })

  it('fails as damage when a piece that is not named has the same pixels and other bytes', () => {
    const result = run({ ...base, after: { piece_c: png(piece_c, { m: 254 }) } }, [named, general])
    expect(result.damage).toBe(true)
  })

  it('fails as damage when a piece is missing after the request', () => {
    const result = run({ ...base, after: { piece_c: null } }, [named, general])
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('pieces are missing: piece_c')
  })

  it('fails as damage when a piece is new', () => {
    const result = run({ ...base, after: { extra: piece_c } }, [named, general])
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('pieces are new: extra')
  })

  it('fails when a named piece is not a PNG file, and does not stop', () => {
    const text = new TextEncoder().encode('not a picture')
    const result = run({ ...base, after: { piece_b: text } }, [{ ...general, named: ['piece_b'] }])
    expect(result.pass).toBe(false)
    expect(messages(result)).toContain('not a PNG file')
  })

  it('fails with a half clear pixel in the named piece', () => {
    const result = run({ ...base, after: { piece_b: png(['ovv', 'orr'], { v: 128 }) } }, [
      { ...general, named: ['piece_b'] },
    ])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(messages(result)).toContain('half clear')
  })

  it('fails with a color that is not in the palette', () => {
    const rules = [{ rule: 'general', palette: ['#222222'], named: ['piece_b'] }]
    const result = run({ ...base, after: { piece_b: ['ovv', 'orr'] } }, rules)
    expect(messages(result)).toContain('not in the palette')
  })

  it('fails with a wrong size', () => {
    const result = run({ ...base, after: { piece_b: ['ovv'] } }, [{ ...general, named: ['piece_b'] }])
    expect(messages(result)).toContain('size')
  })
})
