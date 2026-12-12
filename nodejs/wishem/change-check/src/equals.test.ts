import { describe, expect, it } from 'vitest'
import { png, run, useWorlds } from './test-world.js'

useWorlds()

const shell = ['ottmo', 'orrro']
const violet = ['ovvlo', 'orrro']

describe('equals', () => {
  const rule = { rule: 'equals', piece: 'shell', state: 'start' }

  it('passes when the piece is the same as at the start, after other work', () => {
    const world = { start: { shell }, before: { shell: violet }, after: { shell } }
    expect(run(world, [rule])).toEqual({ pass: true, damage: false, failures: [] })
  })

  it('passes when the pixels are the same and the PNG bytes are not', () => {
    const data = png(shell)
    const other = new Uint8Array(data)
    const world = { start: { shell }, before: { shell: violet }, after: { shell: other } }
    expect(run(world, [rule]).pass).toBe(true)
  })

  it('passes for a clear pixel with other color bytes', () => {
    const hidden = png(['o.t'], { o: 0 })
    expect(run({ start: { shell: ['..t'] }, before: {}, after: { shell: hidden } }, [rule]).pass).toBe(true)
  })

  it('fails with no change (the colors are still violet)', () => {
    const result = run({ start: { shell }, before: { shell: violet }, after: {} }, [rule])
    expect(result.pass).toBe(false)
    expect(result.damage).toBe(false)
  })

  it('fails when the piece is only a simple color change back (one pixel is wrong)', () => {
    const result = run({ start: { shell }, before: { shell: violet }, after: { shell: ['ottmo', 'orrmo'] } }, [rule])
    expect(result.pass).toBe(false)
    expect(result.failures[0]?.message).toContain('1 pixels differ')
  })

  it('fails when the piece is the state before the request (the wrong state)', () => {
    const world = { start: { shell }, before: { shell: violet }, after: { shell: violet } }
    expect(run(world, [rule]).pass).toBe(false)
    expect(run(world, [{ ...rule, state: 'before' }]).pass).toBe(true)
  })

  it('fails when the size changed', () => {
    expect(run({ start: { shell }, before: {}, after: { shell: ['ottmo'] } }, [rule]).pass).toBe(false)
  })

  it('fails when the state is not known', () => {
    const result = run({ start: { shell }, before: {}, after: {} }, [{ ...rule, state: 'later' }])
    expect(result.failures[0]?.message).toContain('"state"')
  })
})
