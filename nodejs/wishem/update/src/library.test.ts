import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createRestartLibrary, createScriptLibrary, createVersionLibrary } from './library.js'

const set = (digest: string, names: string[] = ['Count']): ScriptSet => ({
  scripts: names.map((name) => ({ name, code: '', componentType: 'ct_x', props: {}, handlers: {} })),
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

describe('createVersionLibrary', () => {
  it('holds a gap: no set for a version that the map does not have', () => {
    const library = createVersionLibrary(
      new Map([
        [1, set('d1')],
        [4, set('d4')],
      ]),
    )
    expect(library.get(1)?.digest).toBe('d1')
    expect(library.get(4)?.digest).toBe('d4')
    expect(library.get(2)).toBeUndefined()
    expect(library.get(3)).toBeUndefined()
    expect(library.get(5)).toBeUndefined()
    expect(library.latest).toBe(4)
  })

  it('gives an added set the version after the last version, also after a gap', () => {
    const library = createVersionLibrary(
      new Map([
        [1, set('d1')],
        [4, set('d4')],
      ]),
    )
    expect(library.add(set('d5'))).toBe(5)
    expect(library.latest).toBe(5)
    expect(library.get(5)?.digest).toBe('d5')
    expect(library.add(set('d6'))).toBe(6)
  })

  it('takes the last version from the largest key, not from the order of the map', () => {
    const library = createVersionLibrary(
      new Map([
        [3, set('d3')],
        [1, set('d1')],
      ]),
    )
    expect(library.latest).toBe(3)
    expect(library.add(set('d4'))).toBe(4)
  })

  it('gives the version 1 an empty set with the digest "" when the map has no version 1', () => {
    const library = createVersionLibrary(new Map([[3, set('d3')]]))
    expect(library.get(1)).toEqual({ scripts: [], digests: {}, digest: '' })
    expect(library.get(2)).toBeUndefined()
    expect(library.get(3)?.digest).toBe('d3')
    expect(library.latest).toBe(3)
  })

  it('keeps the version 1 of the map', () => {
    const library = createVersionLibrary(new Map([[1, set('d1')]]))
    expect(library.get(1)?.digest).toBe('d1')
    expect(library.latest).toBe(1)
  })

  it('makes a library with the empty version 1 from an empty map', () => {
    const library = createVersionLibrary(new Map())
    expect(library.get(1)).toEqual({ scripts: [], digests: {}, digest: '' })
    expect(library.latest).toBe(1)
    expect(library.add(set('d2'))).toBe(2)
  })

  it('freezes the sets, and does not follow a later change of the map', () => {
    const sets = new Map([[1, set('d1')]])
    const library = createVersionLibrary(sets)
    sets.set(2, set('d2'))
    expect(library.get(2)).toBeUndefined()
    expect(library.latest).toBe(1)
    const kept = library.get(1) as ScriptSet
    expect(Object.isFrozen(kept)).toBe(true)
    expect(Object.isFrozen(kept.scripts)).toBe(true)
    expect(Object.isFrozen(kept.digests)).toBe(true)
  })

  it('gives undefined for a version that is not a positive integer', () => {
    const library = createVersionLibrary(new Map([[1, set('d1')]]))
    expect(library.get(0)).toBeUndefined()
    expect(library.get(-1)).toBeUndefined()
    expect(library.get(1.5)).toBeUndefined()
  })
})

describe('createRestartLibrary', () => {
  const digests = (digest: string) => ({ digest, digests: { Count: `${digest}-Count` } })
  const earlier = () =>
    new Map([
      [1, digests('d1')],
      [2, digests('d2')],
      [3, digests('d3')],
    ])

  it('gives a set with a new digest the next version', () => {
    const library = createRestartLibrary(earlier(), set('d4'))
    expect(library.latest).toBe(4)
    expect(library.get(4)?.digest).toBe('d4')
    expect([1, 2, 3].map((version) => library.get(version))).toEqual([undefined, undefined, undefined])
  })

  it('gives a set with the digest of an earlier version that version', () => {
    const library = createRestartLibrary(earlier(), set('d2'))
    expect(library.get(2)).toEqual(set('d2'))
    expect(library.latest).toBe(3)
    expect(library.get(1)).toBeUndefined()
    expect(library.get(3)).toBeUndefined()
  })

  it('gives the set the last of the earlier versions with its digest', () => {
    const library = createRestartLibrary(new Map([...earlier(), [4, digests('d2')], [5, digests('d5')]]), set('d2'))
    expect(library.get(4)?.digest).toBe('d2')
    expect(library.get(2)).toBeUndefined()
  })

  it('gives the digests of each earlier version', () => {
    const library = createRestartLibrary(earlier(), set('d4'))
    expect([1, 2, 3].map((version) => library.digestsOf?.(version))).toEqual(['d1', 'd2', 'd3'].map(digests))
    expect(library.digestsOf?.(4)).toBeUndefined()
  })

  it('does not follow a later change of the map', () => {
    const versions = earlier()
    const library = createRestartLibrary(versions, set('d4'))
    versions.set(5, digests('d5'))
    expect(library.digestsOf?.(5)).toBeUndefined()
  })

  it('gives an added set the version after latest', () => {
    const library = createRestartLibrary(earlier(), set('d2'))
    expect(library.add(set('d4'))).toBe(4)
    expect(library.latest).toBe(4)
    expect(library.get(4)?.digest).toBe('d4')
  })

  it('gives the set the version 1 with no earlier version', () => {
    const library = createRestartLibrary(new Map(), set('d1'))
    expect(library.latest).toBe(1)
    expect(library.get(1)?.digest).toBe('d1')
  })

  it('freezes the set', () => {
    const kept = createRestartLibrary(earlier(), set('d4')).get(4) as ScriptSet
    expect(Object.isFrozen(kept)).toBe(true)
    expect(Object.isFrozen(kept.scripts)).toBe(true)
    expect(Object.isFrozen(kept.digests)).toBe(true)
  })
})
