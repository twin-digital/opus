import { describe, expect, it } from 'vitest'
import { changedScripts } from './script-set.js'
import type { LoadedScript, ScriptSet } from './types.js'

const script = (name: string): LoadedScript => ({
  name,
  code: '',
  componentType: `ct_${name}`,
  props: {},
  handlers: {},
})

const set = (digests: Record<string, string>, names = Object.keys(digests)): ScriptSet => ({
  scripts: names.map(script),
  digests,
  digest: Object.values(digests).join(','),
})

describe('changedScripts', () => {
  it('gives no name for equal digests', () => {
    expect(changedScripts(set({ Color: 'a', Count: 'b' }), set({ Color: 'a', Count: 'b' }))).toEqual([])
  })

  it('gives a script whose digest changed', () => {
    expect(changedScripts(set({ Color: 'a', Count: 'b' }), set({ Color: 'a', Count: 'c' }))).toEqual(['Count'])
  })

  it('gives a new script', () => {
    expect(changedScripts(set({ Count: 'b' }), set({ Color: 'a', Count: 'b' }))).toEqual(['Color'])
  })

  it('gives a removed script', () => {
    expect(changedScripts(set({ Color: 'a', Count: 'b' }), set({ Count: 'b' }))).toEqual(['Color'])
  })

  it('gives a removed script and a changed script in the order of the names', () => {
    expect(changedScripts(set({ A: 'a', C: 'c', Z: 'z' }), set({ B: 'b', C: 'x', Z: 'z' }))).toEqual(['A', 'B', 'C'])
  })

  it('gives each script when the earlier set has no digests', () => {
    expect(changedScripts(set({}, ['Color', 'Count']), set({}, ['Color', 'Count']))).toEqual(['Color', 'Count'])
  })

  it('gives each script when the next set has no digests', () => {
    expect(changedScripts(set({ Color: 'a' }), set({}, ['Color', 'Count']))).toEqual(['Color', 'Count'])
  })

  it('gives the names in the order of the names', () => {
    expect(changedScripts(set({}, []), set({}, ['b', 'a']))).toEqual(['a', 'b'])
  })
})
