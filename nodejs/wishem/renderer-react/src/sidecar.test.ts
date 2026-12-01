import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isPropName, parseSidecar, REACT_KIND } from './sidecar.js'

describe('parseSidecar', () => {
  it('gives a sidecar for a correct object', () => {
    expect(parseSidecar({ kind: 'react', componentType: 'ct_1' })).toEqual({ kind: 'react', componentType: 'ct_1' })
  })

  it('permits an extra entry', () => {
    expect(parseSidecar({ kind: 'react', componentType: 'ct_1', note: 3 })).toEqual({
      kind: 'react',
      componentType: 'ct_1',
    })
  })

  it('gives props for a correct map, in the order of the map', () => {
    const sidecar = parseSidecar({ kind: 'react', componentType: 'ct_1', props: { title: 'fld_1', subTitle: 'fld_2' } })

    expect(sidecar).toEqual({ kind: 'react', componentType: 'ct_1', props: { title: 'fld_1', subTitle: 'fld_2' } })
    expect(Object.keys(sidecar?.props ?? {})).toEqual(['title', 'subTitle'])
  })

  it('gives a copy of the map, not the map of the input', () => {
    const props = { title: 'fld_1' }
    const sidecar = parseSidecar({ kind: 'react', componentType: 'ct_1', props })

    expect(sidecar?.props).not.toBe(props)
    props.title = 'fld_2'
    expect(sidecar?.props).toEqual({ title: 'fld_1' })
  })

  it('gives an empty map for the entry props {}', () => {
    expect(parseSidecar({ kind: 'react', componentType: 'ct_1', props: {} })).toEqual({
      kind: 'react',
      componentType: 'ct_1',
      props: {},
    })
  })

  it('gives no props for a sidecar with no entry props', () => {
    const sidecar = parseSidecar({ kind: 'react', componentType: 'ct_1' })

    expect(sidecar).toBeDefined()
    expect(sidecar).not.toHaveProperty('props')
  })

  it.each([
    ['an array', []],
    ['null', null],
    ['text', 'title'],
    ['a value that is not text', { title: 7 }],
    ['a name that starts with a digit', { '2ndLine': 'fld_1' }],
    ['a name with an underscore', { max_health: 'fld_1' }],
    ['an empty name', { '': 'fld_1' }],
  ])('gives no value for an entry props that is %s', (_name, props) => {
    expect(parseSidecar({ kind: 'react', componentType: 'ct_1', props })).toBeUndefined()
  })

  it.each([
    ['title', true],
    ['maxHealth2', true],
    ['A', true],
    ['2ndLine', false],
    ['max_health', false],
    ['max-health', false],
    ['', false],
    ['é', false],
    ['title\n', false],
  ])('isPropName(%j) is %s', (name, expected) => {
    expect(isPropName(name)).toBe(expected)
  })

  it.each([
    ['null', null],
    ['text', 'react'],
    ['an array', [{ kind: 'react', componentType: 'ct_1' }]],
    ['an object with no kind', { componentType: 'ct_1' }],
    ['an object with no componentType', { kind: 'react' }],
    ['a kind that is not text', { kind: 1, componentType: 'ct_1' }],
    ['a componentType that is not text', { kind: 'react', componentType: 1 }],
  ])('gives no value for %s', (_name, value) => {
    expect(parseSidecar(value)).toBeUndefined()
  })

  it('names the kind react', () => {
    expect(REACT_KIND).toBe('react')
  })

  it('has no relative import', () => {
    const source = readFileSync(join(import.meta.dirname, 'sidecar.ts'), 'utf8')
    expect(source).not.toMatch(/from '\.{1,2}\//)
  })
})
