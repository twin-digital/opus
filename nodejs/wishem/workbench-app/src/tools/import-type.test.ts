import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { IMPORT_TYPES, importTarget, importTypes, isAudioImport, mediaTypeOf, typesText } from './import-type.js'

const bytesType = (id: string, accept: string[], fieldId = `fld_${id}`): ComponentTypeDefinition => ({
  id,
  label: id,
  fields: [{ id: fieldId, label: 'bytes', type: 'bytes', accept }],
})

const textType: ComponentTypeDefinition = {
  id: 'ct_text',
  label: 'Text',
  fields: [{ id: 'fld_text', label: 'text', type: 'string' }],
}

const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values)
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const webp = (tag = 'WEBP'): number[] => [
  0x52,
  0x49,
  0x46,
  0x46,
  1,
  2,
  3,
  4,
  ...tag.split('').map((char) => char.charCodeAt(0)),
]

describe('IMPORT_TYPES', () => {
  it('lists the six types in order', () => {
    expect(IMPORT_TYPES).toEqual(['image/png', 'image/jpeg', 'image/webp', 'audio/ogg', 'audio/mpeg', 'audio/wav'])
  })

  it('isAudioImport is true for the audio types only', () => {
    expect(IMPORT_TYPES.filter(isAudioImport)).toEqual(['audio/ogg', 'audio/mpeg', 'audio/wav'])
  })
})

describe('mediaTypeOf', () => {
  it('finds the PNG, JPEG, and WebP signatures', () => {
    expect(mediaTypeOf(bytes(...PNG, 0, 0, 0, 0))).toBe('image/png')
    expect(mediaTypeOf(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1))).toBe('image/jpeg')
    expect(mediaTypeOf(bytes(...webp()))).toBe('image/webp')
  })

  it('gives no type for RIFF with another tag, for GIF, and for text', () => {
    expect(mediaTypeOf(bytes(...webp('WAVE')))).toBeUndefined()
    expect(mediaTypeOf(new TextEncoder().encode('GIF89a......'))).toBeUndefined()
    expect(mediaTypeOf(new TextEncoder().encode('hello world!'))).toBeUndefined()
  })

  it('does not match a signature that the head only starts', () => {
    expect(mediaTypeOf(bytes())).toBeUndefined()
    expect(mediaTypeOf(bytes(0xff, 0xd8))).toBeUndefined()
    expect(mediaTypeOf(bytes(0xff, 0xd8, 0xff))).toBe('image/jpeg')
    expect(mediaTypeOf(bytes(0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8))).toBe('image/jpeg')
    expect(mediaTypeOf(bytes(...webp().slice(0, 11)))).toBeUndefined()
    expect(mediaTypeOf(bytes(...PNG.slice(0, 7)))).toBeUndefined()
  })
})

describe('importTypes', () => {
  it('gives all three types for image/*', () => {
    expect(importTypes([bytesType('ct_image', ['image/*'])])).toEqual(['image/png', 'image/jpeg', 'image/webp'])
  })

  it('gives only image/png for a field of image/png', () => {
    expect(importTypes([bytesType('ct_icon', ['image/png'])])).toEqual(['image/png'])
  })

  it('keeps the order of D1 for two types', () => {
    expect(importTypes([bytesType('ct_webp', ['image/webp']), bytesType('ct_icon', ['image/png'])])).toEqual([
      'image/png',
      'image/webp',
    ])
    expect(importTypes([bytesType('ct_jpeg', ['image/jpeg']), bytesType('ct_icon', ['image/png'])])).toEqual([
      'image/png',
      'image/jpeg',
    ])
  })

  it('gives the audio types for audio/*, no type for a field of another type, and none for no definition', () => {
    expect(importTypes([bytesType('ct_sound', ['audio/*']), textType])).toEqual([
      'audio/ogg',
      'audio/mpeg',
      'audio/wav',
    ])
    expect(importTypes([textType])).toEqual([])
    expect(importTypes([])).toEqual([])
  })
})

describe('importTarget', () => {
  it('gives the first type that accepts the media type', () => {
    const definitions = [
      bytesType('ct_sound', ['audio/*']),
      bytesType('ct_image', ['image/*']),
      bytesType('ct_icon', ['image/png']),
    ]
    expect(importTarget(definitions, 'image/png')).toEqual({ type: 'ct_image', field: 'fld_ct_image' })
    expect(importTarget(definitions, 'image/jpeg')).toEqual({ type: 'ct_image', field: 'fld_ct_image' })
  })

  it('gives a type for each media type', () => {
    const definitions = [bytesType('ct_photo', ['image/jpeg']), bytesType('ct_icon', ['image/png'])]
    expect(importTarget(definitions, 'image/png')?.type).toBe('ct_icon')
    expect(importTarget(definitions, 'image/jpeg')?.type).toBe('ct_photo')
    expect(importTarget(definitions, 'image/webp')).toBeUndefined()
  })

  it('gives no target for a product that accepts only PNG and a JPEG file', () => {
    expect(importTarget([bytesType('ct_icon', ['image/png'])], 'image/jpeg')).toBeUndefined()
  })

  it('accepts a star pair', () => {
    expect(importTarget([bytesType('ct_any', ['*/*'])], 'image/webp')?.type).toBe('ct_any')
  })

  it('gives no target for another image type, a field of another type, or an empty list', () => {
    expect(importTarget([bytesType('ct_svg', ['image/svg+xml']), textType], 'image/png')).toBeUndefined()
    expect(importTarget([], 'image/png')).toBeUndefined()
  })

  it('gives the first field of a type with two bytes fields', () => {
    const type: ComponentTypeDefinition = {
      id: 'ct_two',
      label: 'Two',
      fields: [
        { id: 'fld_sound', label: 'sound', type: 'bytes', accept: ['audio/*'] },
        { id: 'fld_first', label: 'first', type: 'bytes', accept: ['image/*'] },
        { id: 'fld_second', label: 'second', type: 'bytes', accept: ['image/jpeg'] },
      ],
    }
    expect(importTarget([type], 'image/jpeg')).toEqual({ type: 'ct_two', field: 'fld_first' })
  })
})

describe('typesText', () => {
  it('joins one, two, and three types', () => {
    expect(typesText(['image/png'])).toBe('image/png')
    expect(typesText(['image/png', 'image/webp'])).toBe('image/png and image/webp')
    expect(typesText(['image/png', 'image/jpeg', 'image/webp'])).toBe('image/png, image/jpeg, and image/webp')
  })
})
