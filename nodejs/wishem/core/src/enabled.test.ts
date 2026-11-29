import { describe, expect, it } from 'vitest'
import { enabledComponents } from './enabled.js'
import type { Asset, Component, Entity } from './model.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT2 = 'ct_7d1e2f30-4a5b-4c6d-8e7f-90a1b2c3d4e5'

const component = (id: string, type = CT, enabled = true): Component => ({
  id: `c_00000000-0000-4000-8000-00000000000${id}`,
  type,
  enabled,
  fields: {},
})

const entity = (components: Component[], enabled = true): Entity => ({
  id: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
  enabled,
  components,
})

describe('enabledComponents', () => {
  it('gives no component for a disabled entity whose components are enabled', () => {
    expect(enabledComponents(entity([component('1'), component('2')], false))).toEqual([])
  })

  it('gives each component of an enabled entity, in order', () => {
    const a = component('1')
    const b = component('2', CT2)
    expect(enabledComponents(entity([b, a]))).toEqual([b, a])
  })

  it('leaves out one disabled component of three and keeps the order', () => {
    const a = component('1')
    const b = component('2', CT, false)
    const c = component('3')
    expect(enabledComponents(entity([a, b, c]))).toEqual([a, c])
  })

  it('gives two components of one type, each as its own object', () => {
    const a = component('1')
    const b = component('2')
    const result = enabledComponents(entity([a, b]))
    expect(result).toHaveLength(2)
    expect(result[0]).toBe(a)
    expect(result[1]).toBe(b)
  })

  it('gives an empty list for an entity with no component', () => {
    expect(enabledComponents(entity([]))).toEqual([])
  })

  it('does not change the entity', () => {
    const e = entity([component('1', CT, false), component('2')])
    enabledComponents(e)
    expect(e.components).toHaveLength(2)
  })
})

describe('enabledComponents for an asset', () => {
  it('gives no component for a disabled asset whose components are enabled', () => {
    const asset: Asset = {
      id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
      enabled: false,
      components: [component('1'), component('2')],
    }
    expect(enabledComponents(asset)).toEqual([])
  })

  it('gives the enabled components of an enabled asset', () => {
    const a = component('1')
    const asset: Asset = {
      id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
      enabled: true,
      components: [a, component('2', CT, false)],
    }
    expect(enabledComponents(asset)).toEqual([a])
  })
})
