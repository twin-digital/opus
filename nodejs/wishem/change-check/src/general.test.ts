import { describe, expect, it } from 'vitest'
import { PALETTE, png, run, useWorlds } from './test-world.js'

useWorlds()

const pod = ['ott', 'orr']
const ship = ['mmm', 'mm.']
const general = { rule: 'general', palette: PALETTE }
const named = { rule: 'equals', piece: 'pod', state: 'before' }
const base = { start: { pod, ship }, before: {} }
const messages = (result: { failures: { message: string }[] }) => result.failures.map((f) => f.message).join('\n')

describe('general', () => {
  it('passes when only the named piece changed, with the palette and the size', () => {
    const result = run({ ...base, after: { pod: ['ovv', 'orr'] } }, [{ ...general, named: ['pod'] }])
    expect(result).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes with no change', () => {
    expect(run({ ...base, after: {} }, [named, general]).pass).toBe(true)
  })

  it('takes the named pieces from the other rules of the request', () => {
    const result = run({ ...base, after: { ship: ['mmm', 'mmm'] } }, [named, general])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('ship: the piece changed')
  })

  it('fails as damage when a piece that is not named has the same pixels and other bytes', () => {
    const result = run({ ...base, after: { ship: png(ship, { m: 254 }) } }, [named, general])
    expect(result.damage).toBe(true)
  })

  it('fails as damage when a piece is missing after the request', () => {
    const result = run({ ...base, after: { ship: null } }, [named, general])
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('pieces are missing: ship')
  })

  it('fails as damage when a piece is new', () => {
    const result = run({ ...base, after: { extra: ship } }, [named, general])
    expect(result.damage).toBe(true)
    expect(messages(result)).toContain('pieces are new: extra')
  })

  it('fails when a named piece is not a PNG file, and does not stop', () => {
    const text = new TextEncoder().encode('not a picture')
    const result = run({ ...base, after: { pod: text } }, [{ ...general, named: ['pod'] }])
    expect(result.pass).toBe(false)
    expect(messages(result)).toContain('not a PNG file')
  })

  it('fails with a half clear pixel in the named piece', () => {
    const result = run({ ...base, after: { pod: png(['ovv', 'orr'], { v: 128 }) } }, [{ ...general, named: ['pod'] }])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
    expect(messages(result)).toContain('half clear')
  })

  it('fails with a color that is not in the palette', () => {
    const rules = [{ rule: 'general', palette: ['#222222'], named: ['pod'] }]
    const result = run({ ...base, after: { pod: ['ovv', 'orr'] } }, rules)
    expect(messages(result)).toContain('not in the palette')
  })

  it('fails with a wrong size', () => {
    const result = run({ ...base, after: { pod: ['ovv'] } }, [{ ...general, named: ['pod'] }])
    expect(messages(result)).toContain('size')
  })
})
