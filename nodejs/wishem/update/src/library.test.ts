import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'

const set = (digest: string, names: string[] = ['Count']): ScriptSet => ({
  scripts: names.map((name) => ({ name, componentType: 'ct_x', props: {}, handlers: {} })),
  digests: Object.fromEntries(names.map((name) => [name, `${digest}-${name}`])),
  digest,
})

describe('createScriptLibrary', () => {
  it('gives the version 1 to the first set', () => {
    const library = createScriptLibrary(set('d1'))
    expect(library.latest).toBe(1)
    expect(library.get(1)?.digest).toBe('d1')
  })

  it('gives the versions 2 and 3 to the next sets', () => {
    const library = createScriptLibrary(set('d1'))
    expect(library.add(set('d2'))).toBe(2)
    expect(library.latest).toBe(2)
    expect(library.add(set('d3'))).toBe(3)
    expect(library.latest).toBe(3)
    expect([1, 2, 3].map((version) => library.get(version)?.digest)).toEqual(['d1', 'd2', 'd3'])
  })

  it('gives undefined for a version that does not exist', () => {
    const library = createScriptLibrary(set('d1'))
    expect(library.get(0)).toBeUndefined()
    expect(library.get(2)).toBeUndefined()
    expect(library.get(1.5)).toBeUndefined()
  })

  it('keeps the digests of a set', () => {
    const library = createScriptLibrary(set('d1', ['Count', 'Color']))
    expect(library.get(1)?.digests).toEqual({ Count: 'd1-Count', Color: 'd1-Color' })
  })

  it('freezes the sets', () => {
    const library = createScriptLibrary(set('d1'))
    library.add(set('d2'))
    for (const version of [1, 2]) {
      const kept = library.get(version) as ScriptSet
      expect(Object.isFrozen(kept)).toBe(true)
      expect(Object.isFrozen(kept.scripts)).toBe(true)
      expect(Object.isFrozen(kept.digests)).toBe(true)
    }
  })
})
