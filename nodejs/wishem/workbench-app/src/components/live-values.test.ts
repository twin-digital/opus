import { describe, expect, it } from 'vitest'
import type { FieldDefinition, FieldType, FieldValue } from '@thrashplay/wishem-core'
import { liveRow, savedText } from './live-values.js'

const field = (type: FieldType): FieldDefinition => ({ id: 'f_x', label: 'x', type })

describe('liveRow', () => {
  it('shows the saved value with no live component', () => {
    expect(liveRow({ f_x: 0 }, undefined, 'f_x')).toEqual({ value: 0 })
  })

  it('gives no saved value when the two values are equal', () => {
    expect(liveRow({ f_x: '#1d4ed8' }, { f_x: '#1d4ed8' }, 'f_x')).toEqual({ value: '#1d4ed8' })
  })

  it('gives the saved value when the values are different', () => {
    expect(liveRow({ f_x: 0 }, { f_x: 7 }, 'f_x')).toEqual({ value: 7, saved: { value: 0 } })
  })

  it('compares a list by its items', () => {
    expect(liveRow({ f_x: ['a', 'b'] }, { f_x: ['a', 'b'] }, 'f_x')).toEqual({ value: ['a', 'b'] })
    expect(liveRow({ f_x: ['a', 'b'] }, { f_x: ['b', 'a'] }, 'f_x')).toEqual({
      value: ['b', 'a'],
      saved: { value: ['a', 'b'] },
    })
  })

  it('compares the items of an image list by their content', () => {
    const item = { image: 'h', notes: { a: 1, b: 2 } }
    const same = { notes: { b: 2, a: 1 }, image: 'h' }
    expect(liveRow({ f_x: [item] }, { f_x: [same] }, 'f_x').saved).toBeUndefined()
  })

  it('gives a live row with no value when the live field has no value', () => {
    expect(liveRow({ f_x: 3 }, {}, 'f_x')).toEqual({ value: undefined, saved: { value: 3 } })
  })

  it('gives a saved row with no value when only the live field has a value', () => {
    expect(liveRow({}, { f_x: 'a' }, 'f_x')).toEqual({ value: 'a', saved: { value: undefined } })
  })

  it('gives no saved value when neither side has a value', () => {
    expect(liveRow({}, {}, 'f_x')).toEqual({ value: undefined })
  })
})

describe('savedText', () => {
  const text = (type: FieldType, value: FieldValue | undefined, context = {}) => savedText(field(type), value, context)

  it('gives `no value` for no value', () => {
    expect(text('number', undefined)).toBe('no value')
    expect(text('reference-list', undefined)).toBe('no value')
  })

  it('gives the text of a string, a number, and bytes', () => {
    expect(text('string', '#1d4ed8')).toBe('#1d4ed8')
    expect(text('number', 0)).toBe('0')
    expect(text('bytes', 'ring.png')).toBe('ring.png')
  })

  it('gives `on` or `off` for a boolean', () => {
    expect(text('boolean', true)).toBe('on')
    expect(text('boolean', false)).toBe('off')
  })

  it('gives the text of the option of a reference, else the short ID', () => {
    const options = [{ id: 'e_99969ed3-aaaa', text: 'Counter · e_99969ed3' }]
    expect(text('reference', 'e_99969ed3-aaaa', { options })).toBe('Counter · e_99969ed3')
    expect(text('reference', 'e_5f0c1d2e-bbbb', { options })).toBe('e_5f0c1d2e')
  })

  it('gives the text of the option of a component, else the short ID', () => {
    const groups = [{ label: 'Product' as const, options: [{ id: 'c_9d8c7b6a-1', text: 'Sprite · c_9d8c7b6a' }] }]
    expect(text('component', 'c_9d8c7b6a-1', { groups })).toBe('Sprite · c_9d8c7b6a')
    expect(text('component', 'c_00000000-1', { groups })).toBe('c_00000000')
  })

  it('gives the text of the option of an asset, else the short ID', () => {
    const groups = [{ options: [{ id: 'a_5f0e1d2c-1', text: 'iron-ring · a_5f0e1d2c' }] }]
    expect(text('asset', 'a_5f0e1d2c-1', { groups })).toBe('iron-ring · a_5f0e1d2c')
    expect(text('asset', 'a_11111111-1', { groups })).toBe('a_11111111')
  })

  it('counts the items of a list', () => {
    expect(text('reference-list', ['a', 'b'])).toBe('2 items')
    expect(text('asset-list', ['a'])).toBe('1 item')
    expect(text('image-list', [])).toBe('0 items')
  })
})
