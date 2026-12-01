import { describe, expect, it } from 'vitest'
import { parseSidecar, PIXI_KIND } from './sidecar.js'

describe('parseSidecar', () => {
  it('gives a sidecar for a correct object', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1' })).toEqual({ kind: 'pixi', componentType: 'ct_1' })
  })

  it('permits an extra entry', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1', note: 3 })).toEqual({
      kind: 'pixi',
      componentType: 'ct_1',
    })
  })

  it('gives the props of a correct map, in order', () => {
    const sidecar = parseSidecar({ kind: 'pixi', componentType: 'ct_1', props: { maxHealth: 'fld_2', color: 'fld_1' } })
    expect(sidecar).toEqual({ kind: 'pixi', componentType: 'ct_1', props: { color: 'fld_1', maxHealth: 'fld_2' } })
    expect(Object.keys(sidecar?.props ?? {})).toEqual(['maxHealth', 'color'])
  })

  it('accepts a name of one letter', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1', props: { a: 'fld_1' } })?.props).toEqual({ a: 'fld_1' })
  })

  it('gives a copy of the map', () => {
    const props = { color: 'fld_1' }
    const sidecar = parseSidecar({ kind: 'pixi', componentType: 'ct_1', props })

    props.color = 'fld_2'

    expect(sidecar?.props).toEqual({ color: 'fld_1' })
  })

  it('gives an empty map for an empty map', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1', props: {} })).toEqual({
      kind: 'pixi',
      componentType: 'ct_1',
      props: {},
    })
  })

  it('gives no props for a sidecar with no entry props', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1' })?.props).toBeUndefined()
  })

  it('gives a sidecar with a reserved name in the map', () => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1', props: { wishem: 'fld_1' } })?.props).toEqual({
      wishem: 'fld_1',
    })
  })

  it.each<[string, unknown]>([
    ['an array', []],
    ['null', null],
    ['text', 'fld_1'],
    ['a value that is not text', { color: 1 }],
    ['a name that starts with a digit', { '2ndLine': 'fld_1' }],
    ['a name with an underscore', { max_health: 'fld_1' }],
    ['an empty name', { '': 'fld_1' }],
  ])('gives no value for an entry props that is %s', (_name, props) => {
    expect(parseSidecar({ kind: 'pixi', componentType: 'ct_1', props })).toBeUndefined()
  })

  it.each([
    ['null', null],
    ['text', 'pixi'],
    ['an array', [{ kind: 'pixi', componentType: 'ct_1' }]],
    ['an object with no kind', { componentType: 'ct_1' }],
    ['an object with no componentType', { kind: 'pixi' }],
    ['a kind that is not text', { kind: 1, componentType: 'ct_1' }],
    ['a componentType that is not text', { kind: 'pixi', componentType: 1 }],
  ])('gives no value for %s', (_name, value) => {
    expect(parseSidecar(value)).toBeUndefined()
  })

  it('names the kind pixi', () => {
    expect(PIXI_KIND).toBe('pixi')
  })
})
