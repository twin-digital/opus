import { describe, expect, it } from 'vitest'
import { STORED_WISH_LIMIT, codeMark, parseStoredWish, wishCodeMark } from './stored-wish.js'

const PROBLEM = 'The stored wish of Color.script.json is not correct.'
const parse = (sidecar: unknown) => parseStoredWish('Color.script.json', sidecar)

describe('codeMark', () => {
  it('marks the empty text', () => {
    expect(codeMark('')).toBe('fnv1a64-cbf29ce484222325')
  })

  it('marks a text', () => {
    expect(codeMark('a')).toBe('fnv1a64-af63dc4c8601ec8c')
  })

  it('hashes the UTF-8 bytes of non-ASCII text and surrogate pairs', () => {
    const text = 'é😀'
    const bytes = new TextEncoder().encode(text)
    expect(bytes.length).toBe(6)
    let hash = 0xcbf29ce484222325n
    for (const byte of bytes) {
      hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n)
    }
    expect(codeMark(text)).toBe(`fnv1a64-${hash.toString(16).padStart(16, '0')}`)
  })

  it('gives two marks for two texts', () => {
    expect(codeMark('a')).not.toBe(codeMark('b'))
  })
})

describe('wishCodeMark', () => {
  it('marks a wish text and a code text', () => {
    expect(wishCodeMark('a', 'b')).toBe('fnv1a64-e5d29919042666b2')
  })

  it('marks no wish and empty code', () => {
    expect(wishCodeMark(undefined, '')).toBe('fnv1a64-af63bd4c8601b7df')
  })

  it('gives two marks for two wish texts with one code', () => {
    expect(wishCodeMark('a', 'code')).not.toBe(wishCodeMark('b', 'code'))
  })
})

describe('parseStoredWish', () => {
  it('reads a correct stored wish', () => {
    expect(parse({ wish: { text: 'Flicker.', by: 'designer' } })).toEqual({
      wish: { text: 'Flicker.', by: 'designer' },
    })
    expect(parse({ wish: { text: 'x', by: 'agent' } })).toEqual({ wish: { text: 'x', by: 'agent' } })
  })

  it('gives a problem for an empty text', () => {
    expect(parse({ wish: { text: '', by: 'designer' } })).toEqual({ problem: PROBLEM })
  })

  it('accepts a text of the limit and refuses a longer text', () => {
    expect(STORED_WISH_LIMIT).toBe(20000)
    expect(parse({ wish: { text: 'a'.repeat(20000), by: 'agent' } }).problem).toBeUndefined()
    expect(parse({ wish: { text: 'a'.repeat(20001), by: 'agent' } })).toEqual({ problem: PROBLEM })
  })

  it('gives a problem for a value of by that is not allowed', () => {
    expect(parse({ wish: { text: 'x', by: 'someone' } })).toEqual({ problem: PROBLEM })
    expect(parse({ wish: { text: 'x' } })).toEqual({ problem: PROBLEM })
  })

  it('gives a problem for a wish that is not an object', () => {
    for (const wish of ['x', 1, null, [], true]) {
      expect(parse({ wish })).toEqual({ problem: PROBLEM })
    }
  })

  it('gives a problem for a text that is not a string', () => {
    expect(parse({ wish: { text: 1, by: 'agent' } })).toEqual({ problem: PROBLEM })
  })

  it('gives no wish and no problem with no key', () => {
    expect(parse({ componentType: 'ct_1' })).toEqual({})
    expect(parse(null)).toEqual({})
    expect(parse('x')).toEqual({})
  })
})
