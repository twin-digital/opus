import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { importTarget } from './import-type.js'

const bytesType = (id: string, accept: string[], fieldId = `fld_${id}`): ComponentTypeDefinition => ({
  id,
  label: id,
  fields: [{ id: fieldId, label: 'bytes', type: 'bytes', accept }],
})

describe('importTarget', () => {
  it('gives the first type with a bytes field that accepts image/png', () => {
    const target = importTarget([
      bytesType('ct_sound', ['audio/*']),
      bytesType('ct_image', ['image/*']),
      bytesType('ct_icon', ['image/png']),
    ])
    expect(target).toEqual({ type: 'ct_image', field: 'fld_ct_image' })
  })

  it('accepts a star pair and the exact type', () => {
    expect(importTarget([bytesType('ct_any', ['*/*'])])?.type).toBe('ct_any')
    expect(importTarget([bytesType('ct_icon', ['image/png'])])?.type).toBe('ct_icon')
  })

  it('does not accept another image type, or a field of another type', () => {
    const other: ComponentTypeDefinition = {
      id: 'ct_text',
      label: 'Text',
      fields: [{ id: 'fld_text', label: 'text', type: 'string' }],
    }
    expect(importTarget([bytesType('ct_svg', ['image/svg+xml']), other])).toBeUndefined()
  })

  it('gives no target for an empty list', () => {
    expect(importTarget([])).toBeUndefined()
  })

  it('gives the first field of a type with two bytes fields', () => {
    const type: ComponentTypeDefinition = {
      id: 'ct_two',
      label: 'Two',
      fields: [
        { id: 'fld_sound', label: 'sound', type: 'bytes', accept: ['audio/*'] },
        { id: 'fld_first', label: 'first', type: 'bytes', accept: ['image/*'] },
        { id: 'fld_second', label: 'second', type: 'bytes', accept: ['image/png'] },
      ],
    }
    expect(importTarget([type])).toEqual({ type: 'ct_two', field: 'fld_first' })
  })
})
