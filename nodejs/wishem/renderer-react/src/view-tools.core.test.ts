import type { Component } from '@thrashplay/wishem-core'
import { describe, expect, it, vi } from 'vitest'

const COMPONENT: Component = { id: 'c_00000000-0000-4000-8000-0000000000f1', type: 'ct_x', enabled: true, fields: {} }

vi.mock('@thrashplay/wishem-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@thrashplay/wishem-core')>()),
  assetComponent: vi.fn(() => COMPONENT),
}))

const { assetComponent } = await import('@thrashplay/wishem-core')
const { createViewTools } = await import('./view-tools.js')

const make = (assets?: never[] | { id: string; enabled: boolean; components: never[] }[]) =>
  createViewTools({
    input: undefined,
    component: 'c_x',
    definition: { id: 'ct_x', name: 'X', fields: [] } as never,
    props: {},
    assets,
  })

describe('assetComponent of createViewTools', () => {
  it('is the function of the core, called with the assets and no copy of the list', () => {
    const assets = [{ id: 'a_x', enabled: true, components: [] }]
    expect(make(assets).assetComponent('a_x', 'ct_x')).toBe(COMPONENT)
    const [model, asset, type] = vi.mocked(assetComponent).mock.calls[0] ?? []
    expect(model.assets).toBe(assets)
    expect([asset, type]).toEqual(['a_x', 'ct_x'])
  })

  it('gives no value for an argument that is not a string, with no call of the core', () => {
    vi.mocked(assetComponent).mockClear()
    for (const value of [undefined, 5, true, ['a_x']]) {
      expect(make().assetComponent(value as never, 'ct_x')).toBeUndefined()
    }
    expect(assetComponent).not.toHaveBeenCalled()
  })
})
