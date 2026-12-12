import { describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import {
  countText,
  fieldFromDraft,
  fieldLabelError,
  typeLabelError,
  useCount,
  valueCount,
  type FieldDraft,
} from './type-edit.js'

const draft = (patch: Partial<FieldDraft> = {}): FieldDraft => ({
  label: 'x',
  type: 'number',
  accept: '',
  assetType: '',
  ...patch,
})
const player: ComponentTypeDefinition = {
  id: 'ct_player',
  label: 'Player',
  fields: [{ id: 'fld_x', label: 'x', type: 'number' }],
}

describe('fieldFromDraft', () => {
  it('trims the label and keeps the ID and the type', () => {
    expect(fieldFromDraft(draft({ label: '  speed ' }), player, 'fld_new')).toEqual({
      ok: true,
      field: { id: 'fld_new', label: 'speed', type: 'number' },
    })
  })

  it('splits accept at commas, trims, and drops empty items', () => {
    const result = fieldFromDraft(
      draft({ label: 'p', type: 'bytes', accept: ' image/png, ,image/webp,' }),
      player,
      'fld_p',
    )
    expect(result).toEqual({
      ok: true,
      field: { id: 'fld_p', label: 'p', type: 'bytes', accept: ['image/png', 'image/webp'] },
    })
  })

  it('refuses an empty accept list on the accept input', () => {
    expect(fieldFromDraft(draft({ label: 'p', type: 'bytes', accept: ' , ' }), player, 'fld_p')).toEqual({
      ok: false,
      error: 'Type one media type or more.',
      on: 'accept',
    })
  })

  it.each(['asset', 'asset-list'] as const)('sets requires for a selected type of %s', (type) => {
    const result = fieldFromDraft(draft({ label: 's', type, assetType: 'ct_image' }), player, 'fld_s')
    expect(result).toEqual({ ok: true, field: { id: 'fld_s', label: 's', type, requires: 'ct_image' } })
  })

  it('sets no requires for Any asset', () => {
    expect(fieldFromDraft(draft({ label: 's', type: 'asset' }), player, 'fld_s')).toEqual({
      ok: true,
      field: { id: 'fld_s', label: 's', type: 'asset' },
    })
  })

  it.each(['string', 'number', 'boolean', 'reference', 'reference-list', 'image-list', 'component'] as const)(
    'sets no accept and no requires for %s',
    (type) => {
      const result = fieldFromDraft(
        draft({ label: 'o', type, accept: 'image/*', assetType: 'ct_image' }),
        player,
        'fld_o',
      )
      expect(result).toEqual({ ok: true, field: { id: 'fld_o', label: 'o', type } })
    },
  )

  it('sets no requires and no accept on a bytes field beyond accept', () => {
    const result = fieldFromDraft(
      draft({ label: 'b', type: 'bytes', accept: 'image/*', assetType: 'ct_image' }),
      player,
      'fld_b',
    )
    expect(result).toEqual({ ok: true, field: { id: 'fld_b', label: 'b', type: 'bytes', accept: ['image/*'] } })
  })

  it('refuses an empty label and a label of the type on the label input', () => {
    expect(fieldFromDraft(draft({ label: '  ' }), player, 'fld_n')).toEqual({
      ok: false,
      error: 'Type a label.',
      on: 'label',
    })
    expect(fieldFromDraft(draft({ label: ' x ' }), player, 'fld_n')).toEqual({
      ok: false,
      error: 'The type Player has a field with the label x.',
      on: 'label',
    })
  })
})

const model = {
  definitions: [player, { id: 'ct_other', label: 'Other', fields: [{ id: 'fld_x', label: 'x', type: 'number' }] }],
  entities: [
    { id: 'e_1', enabled: true, components: [{ id: 'c_1', type: 'ct_player', enabled: true, fields: { fld_x: 1 } }] },
    { id: 'e_2', enabled: true, components: [{ id: 'c_2', type: 'ct_player', enabled: true, fields: {} }] },
    { id: 'e_3', enabled: true, components: [{ id: 'c_3', type: 'ct_other', enabled: true, fields: { fld_x: 3 } }] },
    {
      id: 'e_4',
      enabled: true,
      components: [
        { id: 'c_4', type: 'ct_player', enabled: true, fields: { fld_x: 4 } },
        { id: 'c_5', type: 'ct_player', enabled: true, fields: { fld_x: 5 } },
      ],
    },
  ],
  assets: [
    { id: 'a_1', enabled: true, components: [{ id: 'c_6', type: 'ct_player', enabled: true, fields: { fld_x: 6 } }] },
    { id: 'a_2', enabled: true, components: [{ id: 'c_7', type: 'ct_other', enabled: true, fields: { fld_x: 7 } }] },
  ],
} as unknown as Model

describe('typeLabelError', () => {
  it('refuses an empty label', () => {
    expect(typeLabelError('  ', model)).toBe('Type a label.')
  })

  it('refuses a label of another type, after a trim', () => {
    expect(typeLabelError(' Other ', model)).toBe('A component type has the label Other.')
  })

  it('accepts a new label and the own label of the type with self', () => {
    expect(typeLabelError('Enemy', model)).toBeUndefined()
    expect(typeLabelError('Player', model, 'ct_player')).toBeUndefined()
    expect(typeLabelError('Player', model)).toBe('A component type has the label Player.')
  })
})

describe('fieldLabelError', () => {
  it('refuses an empty label and a label of another field', () => {
    expect(fieldLabelError(' ', player)).toBe('Type a label.')
    expect(fieldLabelError('x', player)).toBe('The type Player has a field with the label x.')
  })

  it('accepts a rename to the own label with self', () => {
    expect(fieldLabelError('x', player, 'fld_x')).toBeUndefined()
    expect(fieldLabelError('y', player, 'fld_x')).toBeUndefined()
  })
})

describe('valueCount', () => {
  it('counts the entities and assets of the type with a value, not the other types', () => {
    expect(valueCount(model, 'ct_player', 'fld_x')).toEqual({ entities: 2, assets: 1 })
  })

  it('counts zero for a field with no value', () => {
    expect(valueCount(model, 'ct_player', 'fld_none')).toEqual({ entities: 0, assets: 0 })
  })
})

describe('useCount', () => {
  it('counts each owner once', () => {
    expect(useCount(model, 'ct_player')).toEqual({ entities: 3, assets: 1 })
    expect(useCount(model, 'ct_other')).toEqual({ entities: 1, assets: 1 })
    expect(useCount(model, 'ct_none')).toEqual({ entities: 0, assets: 0 })
  })
})

describe('countText', () => {
  it.each([
    [{ entities: 1, assets: 0 }, '1 entity'],
    [{ entities: 2, assets: 0 }, '2 entities'],
    [{ entities: 1, assets: 1 }, '1 entity and 1 asset'],
    [{ entities: 0, assets: 2 }, '2 assets'],
    [{ entities: 2, assets: 3 }, '2 entities and 3 assets'],
  ])('writes %j as %s', (count, text) => {
    expect(countText(count)).toBe(text)
  })
})
