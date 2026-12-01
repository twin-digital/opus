import { describe, expect, it } from 'vitest'
import { assetComponent, enabledComponents } from './enabled.js'
import type { Asset, Component, Entity, Model } from './model.js'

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
    const first = component('1', CT, false)
    const second = component('2')
    const e = entity([first, second])
    enabledComponents(e)
    expect(e.components).toEqual([first, second])
    expect(e.components[0]).toBe(first)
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

describe('assetComponent with a list of assets', () => {
  it('reads an object that holds only the assets', () => {
    const id = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const a = component('1')
    const assets: readonly Asset[] = [{ id, enabled: true, components: [a] }]
    expect(assetComponent({ assets }, id, CT)).toBe(a)
  })
})

describe('assetComponent', () => {
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const ASSET2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const modelOf = (...assets: Asset[]): Model => ({ definitions: [], entities: [], assets })
  const assetOf = (components: Component[], enabled = true, id = ASSET): Asset => ({ id, enabled, components })

  it('gives the enabled component of an enabled asset', () => {
    const a = component('1')
    expect(assetComponent(modelOf(assetOf([a])), ASSET, CT)).toBe(a)
  })

  it('gives no component for a disabled asset', () => {
    expect(assetComponent(modelOf(assetOf([component('1')], false)), ASSET, CT)).toBeUndefined()
  })

  it('gives the second component when the first one is disabled', () => {
    const first = component('1', CT, false)
    const second = component('2')
    expect(assetComponent(modelOf(assetOf([first, second])), ASSET, CT)).toBe(second)
  })

  it('gives the first of two enabled components of the type', () => {
    const first = component('1')
    expect(assetComponent(modelOf(assetOf([first, component('2')])), ASSET, CT)).toBe(first)
  })

  it('gives no component when the asset has no component of the type', () => {
    expect(assetComponent(modelOf(assetOf([component('1', CT2)])), ASSET, CT)).toBeUndefined()
  })

  it('gives no component when each component of the type is disabled', () => {
    expect(assetComponent(modelOf(assetOf([component('1', CT, false)])), ASSET, CT)).toBeUndefined()
  })

  it('gives no component for an ID that no asset has', () => {
    expect(assetComponent(modelOf(assetOf([component('1')])), ASSET2, CT)).toBeUndefined()
  })

  it('finds the asset among others', () => {
    const wanted = component('2')
    const model = modelOf(assetOf([component('1')], true, ASSET2), assetOf([wanted]))
    expect(assetComponent(model, ASSET, CT)).toBe(wanted)
  })

  it('does not read the entities', () => {
    const model: Model = { definitions: [], entities: [{ ...entity([component('1')]), id: ASSET }], assets: [] }
    expect(assetComponent(model, ASSET, CT)).toBeUndefined()
  })
})
