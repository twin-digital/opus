import { describe, expect, it } from 'vitest'
import type { FieldDefinition, Model } from '@thrashplay/wishem-core'
import { assetFieldView } from './asset-field.js'

const IMAGE = 'ct_image'
const SOUND = 'ct_sound'
const NOTE = 'ct_note'
const UNKNOWN = 'ct_unknown'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A3 = 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A4 = 'a_aa11cc22-3b4a-4c5d-9e8f-7a6b5c4d3e2f'

const component = (id: string, type: string, enabled = true) => ({ id, type, enabled, fields: {} })
const asset = (id: string, types: string[], enabled = true) => ({
  id,
  enabled,
  components: types.map((type, index) => component(`c_${id.slice(2, 6)}${String(index)}`, type)),
})

const definitions = [
  { id: IMAGE, label: 'Image', fields: [] },
  { id: SOUND, label: 'Sound', fields: [] },
  { id: NOTE, label: 'Note', fields: [] },
]
const model = (assets: unknown[]) => ({ definitions, assets, entities: [] }) as unknown as Model

const requiring: FieldDefinition = { id: 'fld_a', label: 'picture', type: 'asset', requires: IMAGE }
const any: FieldDefinition = { id: 'fld_b', label: 'any', type: 'asset' }

const texts = (view: ReturnType<typeof assetFieldView>) =>
  view.groups.flatMap((group) => group.options.map((option) => option.text))

describe('assetFieldView', () => {
  it('lists only the assets that have a component of the required type, in the order of the model', () => {
    const view = assetFieldView(
      model([asset(A1, [SOUND]), asset(A2, [IMAGE]), asset(A3, [NOTE, IMAGE])]),
      requiring,
      undefined,
    )
    expect(view.groups).toHaveLength(1)
    expect(view.groups[0]?.label).toBeUndefined()
    expect(view.groups[0]?.options.map((option) => option.id)).toEqual([A2, A3])
  })

  it('lists each asset when the field has no requires', () => {
    const view = assetFieldView(model([asset(A1, [SOUND]), asset(A2, [IMAGE])]), any, undefined)
    expect(view.groups[0]?.options.map((option) => option.id)).toEqual([A1, A2])
  })

  it('keeps a disabled asset as an option', () => {
    const view = assetFieldView(model([asset(A1, [IMAGE], false)]), requiring, undefined)
    expect(view.groups[0]?.options.map((option) => option.id)).toEqual([A1])
  })

  it('keeps an asset with a disabled component as an option, with its label', () => {
    const disabled = { id: A1, enabled: true, components: [component('c_x', IMAGE, false)] }
    expect(texts(assetFieldView(model([disabled]), requiring, undefined))).toEqual(['Image · a_5f0e1d2c'])
  })

  it('joins the labels of two components with a comma, then the short ID', () => {
    expect(texts(assetFieldView(model([asset(A1, [IMAGE, SOUND])]), requiring, undefined))).toEqual([
      'Image, Sound · a_5f0e1d2c',
    ])
  })

  it('names an asset with no component `Asset`', () => {
    expect(texts(assetFieldView(model([asset(A1, [])]), any, undefined))).toEqual(['Asset · a_5f0e1d2c'])
  })

  it('skips a component type with no definition in the label', () => {
    expect(texts(assetFieldView(model([asset(A1, [UNKNOWN, IMAGE])]), any, undefined))).toEqual(['Image · a_5f0e1d2c'])
    expect(texts(assetFieldView(model([asset(A1, [UNKNOWN])]), any, undefined))).toEqual(['Asset · a_5f0e1d2c'])
  })

  it('gives no group and no reference when no asset meets the requirement and there is no value', () => {
    expect(assetFieldView(model([asset(A1, [SOUND])]), requiring, undefined)).toEqual({ groups: [] })
  })

  it('gives no reference for a value that is not a string', () => {
    expect(assetFieldView(model([asset(A1, [IMAGE])]), requiring, 3).reference).toBeUndefined()
  })

  it('gives the text of the asset as the reference of a value that names an asset', () => {
    const view = assetFieldView(model([asset(A1, [IMAGE]), asset(A2, [IMAGE])]), requiring, A2)
    expect(view.reference).toEqual({ text: 'Image · a_77aa12bc' })
  })

  it('gives the text of an asset that does not meet the requirement, with no option for it', () => {
    const view = assetFieldView(model([asset(A1, [IMAGE]), asset(A4, [SOUND])]), requiring, A4)
    expect(view.reference).toEqual({ text: 'Sound · a_aa11cc22' })
    expect(view.groups[0]?.options.map((option) => option.id)).toEqual([A1])
  })

  it('gives the short ID of a value with no asset', () => {
    const view = assetFieldView(model([asset(A1, [IMAGE])]), requiring, A3)
    expect(view.reference).toEqual({ text: 'a_99bb34de' })
    expect(view.reference?.problem).toBeUndefined()
  })
})

describe('assetFieldView with asset files', () => {
  const files = { [A1]: ['assets/gold-ring.png'], [A4]: ['assets/tune.ogg'] }

  it('gives the options and the reference the stem of the asset file', () => {
    const view = assetFieldView(model([asset(A1, [IMAGE]), asset(A2, [IMAGE])]), requiring, A1, files)
    expect(texts(view)).toEqual(['gold-ring · a_5f0e1d2c', 'Image · a_77aa12bc'])
    expect(view.reference).toEqual({ text: 'gold-ring · a_5f0e1d2c' })
  })

  it('gives the text of an asset that does not meet the requirement the stem of its file', () => {
    expect(assetFieldView(model([asset(A4, [SOUND])]), requiring, A4, files).reference).toEqual({
      text: 'tune · a_aa11cc22',
    })
  })
})
