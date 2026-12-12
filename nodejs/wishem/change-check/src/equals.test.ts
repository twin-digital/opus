import { describe, expect, it } from 'vitest'
import { png, run, useWorlds } from './test-world.js'

useWorlds()

const piece_a = ['ottmo', 'orrro']
const altered = ['ovvlo', 'orrro']

describe('equals', () => {
  const rule = { rule: 'equals', piece: 'piece_a', state: 'start' }

  it('passes when the piece is the same as at the start, after other work', () => {
    const world = { start: { piece_a }, before: { piece_a: altered }, after: { piece_a } }
    expect(run(world, [rule])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes when the pixels are the same and the PNG bytes are not', () => {
    const data = png(piece_a)
    const other = new Uint8Array(data)
    const world = { start: { piece_a }, before: { piece_a: altered }, after: { piece_a: other } }
    expect(run(world, [rule]).pass).toBe(true)
  })

  it('passes for a clear pixel with other color bytes', () => {
    const hidden = png(['o.t'], { o: 0 })
    expect(run({ start: { piece_a: ['..t'] }, before: {}, after: { piece_a: hidden } }, [rule]).pass).toBe(true)
  })

  it('fails with no change (the colors are still the colors before the request)', () => {
    const result = run({ start: { piece_a }, before: { piece_a: altered }, after: {} }, [rule])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails when the piece is only a change back to the start (one pixel is wrong)', () => {
    const result = run({ start: { piece_a }, before: { piece_a: altered }, after: { piece_a: ['ottmo', 'orrmo'] } }, [
      rule,
    ])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('1 pixels differ')
  })

  it('fails when the piece is the state before the request (the wrong state)', () => {
    const world = { start: { piece_a }, before: { piece_a: altered }, after: { piece_a: altered } }
    expect(run(world, [rule]).pass).toBe(false)
    expect(run(world, [{ ...rule, state: 'before' }]).pass).toBe(true)
  })

  it('fails when the size changed', () => {
    expect(run({ start: { piece_a }, before: {}, after: { piece_a: ['ottmo'] } }, [rule]).pass).toBe(false)
  })

  it('fails when the state is not known', () => {
    const result = run({ start: { piece_a }, before: {}, after: {} }, [{ ...rule, state: 'later' }])
    expect(result.failures[0]?.message).toContain('"state"')
  })
})
