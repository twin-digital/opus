import { describe, expect, it } from 'vitest'
import { propsHash } from './props-hash.js'

const F1 = 'fld_11111111-1111-4111-8111-111111111111'
const F2 = 'fld_22222222-2222-4222-8222-222222222222'

describe('propsHash', () => {
  it('gives fnv1a64- and 16 lowercase hexadecimal digits', () => {
    expect(propsHash([F1], ['a red ring'])).toMatch(/^fnv1a64-[0-9a-f]{16}$/)
  })

  it('gives the same text for equal lists', () => {
    expect(propsHash([F1, F2], ['a red ring', 3])).toBe(propsHash([F1, F2], ['a red ring', 3]))
  })

  it('gives a different text for one different value', () => {
    expect(propsHash([F1, F2], ['a red ring', 3])).not.toBe(propsHash([F1, F2], ['a blue ring', 3]))
  })

  it('gives a different text for a different field ID', () => {
    expect(propsHash([F1], ['a'])).not.toBe(propsHash([F2], ['a']))
  })

  it('treats no value as null', () => {
    expect(propsHash([F1], [undefined])).toBe(propsHash([F1], [null as unknown as undefined]))
    expect(propsHash([F1], [undefined])).not.toBe(propsHash([F1], ['']))
  })

  it('hashes the JSON text of the pairs with FNV-1a over the UTF-16 code units', () => {
    const text = JSON.stringify([[F1, 'a red ring']])
    let hash = 0xcbf29ce484222325n
    for (let index = 0; index < text.length; index += 1) {
      hash = ((hash ^ BigInt(text.charCodeAt(index))) * 0x100000001b3n) & 0xffffffffffffffffn
    }
    expect(propsHash([F1], ['a red ring'])).toBe(`fnv1a64-${hash.toString(16).padStart(16, '0')}`)
  })

  it('hashes an empty list', () => {
    expect(propsHash([], [])).toMatch(/^fnv1a64-[0-9a-f]{16}$/)
  })

  it('hashes a value with a character outside the basic plane', () => {
    expect(propsHash([F1], ['\u{1F600}'])).not.toBe(propsHash([F1], ['\u{1F601}']))
  })
})
