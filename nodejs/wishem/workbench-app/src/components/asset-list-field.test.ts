import { describe, expect, it } from 'vitest'
import type { FieldDefinition, Model } from '@thrashplay/wishem-core'
import { assetListView } from './asset-list-field.js'

const HASH_A = `sha256-${'a'.repeat(64)}`
const HASH_B = `sha256-${'b'.repeat(64)}`
const IMAGE = 'ct_image'
const SOUND = 'ct_sound'
const GENERATION = 'ct_generation'
const PICTURE = 'fld_picture'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A3 = 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A4 = 'a_aa11cc22-3b4a-4c5d-9e8f-7a6b5c4d3e2f'

const definitions = [
  {
    id: IMAGE,
    label: 'Image',
    fields: [{ id: PICTURE, label: 'picture', type: 'bytes' as const, accept: ['image/png'] }],
  },
  { id: SOUND, label: 'Sound', fields: [] },
  { id: GENERATION, label: 'Generation', fields: [] },
]
const part = (type: string, index: number, fields: Record<string, string> = {}) => ({
  id: `c_${String(index)}`,
  type,
  enabled: true,
  fields,
})
const model = (assets: Model['assets']): Model => ({ definitions, assets, entities: [] })

const requiring: FieldDefinition = { id: 'fld_out', label: 'outputs', type: 'asset-list', requires: IMAGE }
const any: FieldDefinition = { id: 'fld_any', label: 'any', type: 'asset-list' }

describe('assetListView', () => {
  it('lists each asset that meets requires, in the order of the model', () => {
    const view = assetListView(
      model([
        { id: A1, enabled: true, components: [part(SOUND, 0)] },
        { id: A2, enabled: true, components: [part(IMAGE, 1)] },
        { id: A3, enabled: true, components: [part(GENERATION, 2), part(IMAGE, 3)] },
      ]),
      requiring,
    )
    expect(view.assets.map((option) => option.id)).toEqual([A2, A3])
  })

  it('lists each asset when the field has no requires', () => {
    const view = assetListView(
      model([
        { id: A1, enabled: true, components: [part(SOUND, 0)] },
        { id: A2, enabled: true, components: [] },
      ]),
      any,
    )
    expect(view.assets.map((option) => option.id)).toEqual([A1, A2])
  })

  it('gives the labels of the components, a dot, and the short ID as the text', () => {
    const view = assetListView(
      model([
        { id: A1, enabled: true, components: [part(IMAGE, 0), part(GENERATION, 1)] },
        { id: A2, enabled: true, components: [] },
      ]),
      any,
    )
    expect(view.assets.map((option) => option.text)).toEqual(['Image, Generation · a_5f0e1d2c', 'Asset · a_77aa12bc'])
  })

  it('keeps a disabled asset as an option', () => {
    const view = assetListView(model([{ id: A1, enabled: false, components: [part(IMAGE, 0)] }]), requiring)
    expect(view.assets.map((option) => option.id)).toEqual([A1])
  })

  it('gives the hash of the first image of the asset, and no hash for an asset with no image', () => {
    const view = assetListView(
      model([
        {
          id: A1,
          enabled: true,
          components: [part(IMAGE, 0, { [PICTURE]: HASH_B }), part(IMAGE, 1, { [PICTURE]: HASH_A })],
        },
        { id: A2, enabled: true, components: [part(IMAGE, 2)] },
      ]),
      requiring,
    )
    expect(view.assets[0]?.hash).toBe(HASH_B)
    expect(view.assets[1] && 'hash' in view.assets[1]).toBe(false)
  })

  it('gives no option for a model with no asset', () => {
    expect(assetListView(model([]), requiring)).toEqual({ assets: [] })
  })

  it('does not give the first state of a thumbnail', () => {
    const view = assetListView(model([{ id: A4, enabled: true, components: [part(IMAGE, 0)] }]), requiring)
    expect(view.assets[0] && 'initial' in view.assets[0]).toBe(false)
  })
})

describe('assetListView with asset files', () => {
  it('gives each option the stem of its asset file, and the labels with no path', () => {
    const view = assetListView(
      model([
        { id: A1, enabled: true, components: [part(IMAGE, 0)] },
        { id: A2, enabled: true, components: [part(IMAGE, 1)] },
      ]),
      requiring,
      { [A1]: ['assets/first.png'] },
    )
    expect(view.assets.map((option) => option.text)).toEqual(['first · a_5f0e1d2c', 'Image · a_77aa12bc'])
  })
})
