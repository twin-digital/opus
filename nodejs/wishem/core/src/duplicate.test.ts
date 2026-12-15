import { describe, expect, it } from 'vitest'
import { duplicateEntity } from './duplicate.js'
import type { DuplicateIdPrefix } from './duplicate.js'
import type { ComponentTypeDefinition, Entity } from './model.js'

const definitions: ComponentTypeDefinition[] = [
  { id: 'ct_counter', label: 'Counter', fields: [{ id: 'fld_count', label: 'count', type: 'number' }] },
  { id: 'ct_color', label: 'Color', fields: [{ id: 'fld_color', label: 'color', type: 'string' }] },
  {
    id: 'ct_link',
    label: 'Link',
    fields: [
      { id: 'fld_to', label: 'to', type: 'component' },
      { id: 'fld_text', label: 'text', type: 'string' },
      { id: 'fld_cl', label: 'cl', type: 'component-list' },
      { id: 'fld_ref', label: 'ref', type: 'reference' },
      { id: 'fld_refs', label: 'refs', type: 'reference-list' },
      { id: 'fld_asset', label: 'asset', type: 'asset' },
      { id: 'fld_assets', label: 'assets', type: 'asset-list' },
      { id: 'fld_bytes', label: 'bytes', type: 'bytes', accept: ['*/*'] },
      { id: 'fld_images', label: 'images', type: 'image-list' },
    ],
  },
]

const counter = () => {
  const next = { e: 0, c: 0 }
  return (prefix: DuplicateIdPrefix) => `${prefix}_${String(++next[prefix])}`
}

const original = (): Entity => ({
  id: 'e_orig',
  enabled: true,
  components: [
    { id: 'c_counter', type: 'ct_counter', enabled: true, fields: { fld_count: 3 } },
    { id: 'c_color', type: 'ct_color', enabled: false, fields: { fld_color: '#b91c1c' } },
  ],
})

describe('duplicateEntity', () => {
  it('copies the components in order with new IDs', () => {
    const entity = original()
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy).toEqual({
      id: 'e_1',
      enabled: true,
      components: [
        { id: 'c_1', type: 'ct_counter', enabled: true, fields: { fld_count: 3 } },
        { id: 'c_2', type: 'ct_color', enabled: false, fields: { fld_color: '#b91c1c' } },
      ],
    })
  })

  it('does not change the original', () => {
    const entity = original()
    const copy = duplicateEntity(entity, definitions, counter())
    expect(entity).toEqual(original())
    expect(copy.components[0]?.fields).not.toBe(entity.components[0]?.fields)
  })

  it('keeps the flag of a disabled entity', () => {
    const copy = duplicateEntity({ ...original(), enabled: false }, definitions, counter())
    expect(copy.enabled).toBe(false)
  })

  it('a link inside the entity names the copy', () => {
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [
        { id: 'c_counter', type: 'ct_counter', enabled: true, fields: { fld_count: 1 } },
        { id: 'c_link', type: 'ct_link', enabled: true, fields: { fld_to: 'c_counter' } },
      ],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[1]?.fields.fld_to).toBe(copy.components[0]?.id)
    expect(copy.components[1]?.fields.fld_to).toBe('c_1')
  })

  it('a link to a different entity names the same component', () => {
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [{ id: 'c_link', type: 'ct_link', enabled: true, fields: { fld_to: 'c_other' } }],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[0]?.fields.fld_to).toBe('c_other')
  })

  it('keeps a reference to the original entity and the other value types', () => {
    const images = [{ image: 'sha256-' + 'a'.repeat(64), notes: {} }]
    const fields = {
      fld_ref: 'e_orig',
      fld_refs: ['e_orig'],
      fld_asset: 'a_1',
      fld_assets: ['a_1'],
      fld_bytes: 'sha256-' + 'b'.repeat(64),
      fld_images: images,
    }
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [{ id: 'c_link', type: 'ct_link', enabled: true, fields }],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[0]?.fields).toEqual(fields)
  })

  it('keeps the values of a component whose type the definitions do not hold', () => {
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [{ id: 'c_a', type: 'ct_unknown', enabled: true, fields: { fld_x: 'c_a', fld_y: 2 } }],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[0]).toEqual({
      id: 'c_1',
      type: 'ct_unknown',
      enabled: true,
      fields: { fld_x: 'c_a', fld_y: 2 },
    })
  })

  it('keeps a string field with the text of a component ID', () => {
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [
        { id: 'c_counter', type: 'ct_counter', enabled: true, fields: {} },
        { id: 'c_link', type: 'ct_link', enabled: true, fields: { fld_text: 'c_counter', fld_to: 'c_counter' } },
      ],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[1]?.fields).toEqual({ fld_text: 'c_counter', fld_to: 'c_1' })
  })

  it('a component-list inside the entity names the copies', () => {
    const entity: Entity = {
      id: 'e_orig',
      enabled: true,
      components: [
        { id: 'c_n', type: 'ct_counter', enabled: true, fields: { fld_count: 1 } },
        {
          id: 'c_l',
          type: 'ct_link',
          enabled: true,
          fields: { fld_cl: ['c_n', 'c_other', 'c_l'] },
        },
      ],
    }
    const copy = duplicateEntity(entity, definitions, counter())
    expect(copy.components[1]?.fields.fld_cl).toEqual(['c_1', 'c_other', 'c_2'])
    expect(entity.components[1]?.fields.fld_cl).toEqual(['c_n', 'c_other', 'c_l'])
  })
})
