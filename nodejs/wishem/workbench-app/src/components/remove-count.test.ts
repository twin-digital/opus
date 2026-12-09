import type { Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { countText, fieldUse, typeUse } from './remove-count.js'

const comp = (id: string, type: string, fields: Record<string, string | number> = {}) => ({
  id,
  type,
  enabled: true,
  fields,
})

const model: Model = {
  definitions: [
    {
      id: 'ct_a',
      label: 'A',
      fields: [
        { id: 'fld_x', label: 'x', type: 'number' },
        { id: 'fld_y', label: 'y', type: 'string' },
      ],
    },
    { id: 'ct_b', label: 'B', fields: [] },
  ],
  entities: [
    { id: 'e_1', enabled: true, components: [comp('c_1', 'ct_a', { fld_x: 1 }), comp('c_2', 'ct_a', { fld_x: 2 })] },
    { id: 'e_2', enabled: true, components: [comp('c_3', 'ct_a', { fld_y: 'a' })] },
    { id: 'e_3', enabled: true, components: [comp('c_4', 'ct_b')] },
  ],
  assets: [
    { id: 'a_1', enabled: true, components: [comp('c_5', 'ct_a', { fld_x: 3 })] },
    { id: 'a_2', enabled: true, components: [comp('c_6', 'ct_b')] },
  ],
}

describe('typeUse', () => {
  it('counts each entity and each asset with a component of the type, once', () => {
    expect(typeUse(model, 'ct_a')).toEqual({ entities: 2, assets: 1 })
  })

  it('counts 0 for a type that no component uses', () => {
    expect(typeUse(model, 'ct_none')).toEqual({ entities: 0, assets: 0 })
  })
})

describe('fieldUse', () => {
  it('counts each entity and each asset with a value for the field', () => {
    expect(fieldUse(model, 'ct_a', 'fld_x')).toEqual({ entities: 1, assets: 1 })
    expect(fieldUse(model, 'ct_a', 'fld_y')).toEqual({ entities: 1, assets: 0 })
  })

  it('counts 0 for a field with no value', () => {
    expect(fieldUse(model, 'ct_b', 'fld_x')).toEqual({ entities: 0, assets: 0 })
  })
})

describe('countText', () => {
  it('gives the text of each count', () => {
    expect(countText({ entities: 0, assets: 0 })).toBe('0 entities have')
    expect(countText({ entities: 1, assets: 0 })).toBe('1 entity has')
    expect(countText({ entities: 2, assets: 0 })).toBe('2 entities have')
    expect(countText({ entities: 0, assets: 1 })).toBe('1 asset has')
    expect(countText({ entities: 2, assets: 1 })).toBe('2 entities and 1 asset have')
  })
})
