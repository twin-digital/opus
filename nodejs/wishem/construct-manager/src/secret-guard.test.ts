import { inspect } from 'node:util'
import { describe, expect, it } from 'vitest'
import { createSecretGuard } from './secret-guard.js'

const ENCODED = 'fake-key/5f2c+9b='
const ESCAPED = 'fake-"key"\\9b03'
const QUOTES = `fake-'key"5f2c\`9b`
const BACKSLASH = 'fake-"key\\5f2c'

describe('the secret guard', () => {
  describe('found and mask', () => {
    it('masks a value at the start, at the end, and two times in a line', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': 'fake-key-5f2c' })
      expect(guard.found('x fake-key-5f2c y')).toBe('fake-image')
      expect(guard.found('nothing')).toBeUndefined()
      expect(guard.mask('fake-key-5f2c is')).toBe('[secret fake-image] is')
      expect(guard.mask('is fake-key-5f2c')).toBe('is [secret fake-image]')
      expect(guard.mask('fake-key-5f2c and fake-key-5f2c')).toBe('[secret fake-image] and [secret fake-image]')
    })

    it('replaces the longest value first when one value holds the other', () => {
      const guard = createSecretGuard()
      guard.add({ short: 'fake-key-5f2c', long: 'fake-key-5f2c-9b03' })
      expect(guard.mask('a fake-key-5f2c-9b03 b')).toBe('a [secret long] b')
      expect(guard.mask('a fake-key-5f2c b')).toBe('a [secret short] b')
    })

    it('names the first name in the sorted order when two names share one value', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-zeta': 'fake-key-5f2c', 'fake-image': 'fake-key-5f2c' })
      expect(guard.found('fake-key-5f2c')).toBe('fake-image')
      expect(guard.mask('fake-key-5f2c')).toBe('[secret fake-image]')
      const reverse = createSecretGuard()
      reverse.add({ 'fake-image': 'fake-key-5f2c', 'fake-zeta': 'fake-key-5f2c' })
      expect(reverse.found('fake-key-5f2c')).toBe('fake-image')
    })

    it('names the first name in the sorted order when a text holds two values', () => {
      const guard = createSecretGuard()
      guard.add({ b: 'fake-key-9b03', a: 'fake-key-7a91' })
      expect(guard.found('fake-key-9b03 fake-key-7a91')).toBe('a')
    })

    it('keeps the old value after a replace', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': 'fake-key-5f2c' })
      guard.add({ 'fake-image': 'fake-key-7a91' })
      expect(guard.found('fake-key-5f2c')).toBe('fake-image')
      expect(guard.found('fake-key-7a91')).toBe('fake-image')
    })

    it('finds and masks the URL-encoded form', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': ENCODED })
      const encoded = encodeURIComponent(ENCODED)
      expect(encoded).not.toBe(ENCODED)
      expect(guard.found(`/v1?key=${encoded}`)).toBe('fake-image')
      expect(guard.mask(`/v1?key=${encoded}&a=${ENCODED}`)).toBe('/v1?key=[secret fake-image]&a=[secret fake-image]')
    })

    it('finds and masks the JSON-escaped form', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': ESCAPED })
      const escaped = JSON.stringify({ key: ESCAPED })
      expect(guard.found(escaped)).toBe('fake-image')
      expect(guard.mask(escaped)).toBe('{"key":"[secret fake-image]"}')
    })

    it('adds no extra form for a value that equals its encoded form', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': 'fake-key-5f2c' })
      expect(guard.mask('fake-key-5f2c fake-key-5f2c')).toBe('[secret fake-image] [secret fake-image]')
    })

    it('does not match an upper-case copy', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': 'fake-key-5f2c' })
      expect(guard.found('FAKE-KEY-5F2C')).toBeUndefined()
      expect(guard.mask('FAKE-KEY-5F2C')).toBe('FAKE-KEY-5F2C')
    })

    it('does not mask again the name text of a replacement', () => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': 'fake-key-5f2c', other: 'fake-image' })
      expect(guard.mask('fake-key-5f2c')).toBe('[secret fake-image]')
    })

    it('masks no text and finds no value with no value added', () => {
      const guard = createSecretGuard()
      expect(guard.mask('text')).toBe('text')
      expect(guard.found('text')).toBeUndefined()
      expect(guard.resultHolds({ a: 'text' })).toBeUndefined()
    })
  })

  describe('resultHolds', () => {
    const guard = createSecretGuard()
    guard.add({ 'fake-image': 'fake-key-5f2c', numeric: '12345678' })

    it('finds a string, a longer string, and a key', () => {
      expect(guard.resultHolds({ note: 'fake-key-5f2c' })).toBe('fake-image')
      expect(guard.resultHolds({ note: 'key=fake-key-5f2c;' })).toBe('fake-image')
      expect(guard.resultHolds({ 'fake-key-5f2c': 1 })).toBe('fake-image')
      expect(guard.resultHolds({ list: [1, ['x', 'fake-key-5f2c']] })).toBe('fake-image')
    })

    it('finds a value under a nested through key and value', () => {
      expect(guard.resultHolds({ through: { next: { 'fake-key-5f2c': 1 } } })).toBe('fake-image')
      expect(guard.resultHolds({ through: { next: { note: 'fake-key-5f2c' } } })).toBe('fake-image')
    })

    it('finds a number whose text equals a value', () => {
      expect(guard.resultHolds({ n: 12345678 })).toBe('numeric')
    })

    it('finds the encoded and the escaped copy of a value', () => {
      const other = createSecretGuard()
      other.add({ a: ENCODED, b: ESCAPED })
      expect(other.resultHolds({ note: `GET /v1?key=${encodeURIComponent(ENCODED)}` })).toBe('a')
      expect(other.resultHolds({ note: JSON.stringify({ key: ESCAPED }) })).toBe('b')
    })

    it('finds nothing in an upper-case copy, a boolean, a null, and a short number', () => {
      expect(guard.resultHolds({ note: 'FAKE-KEY-5F2C', a: true, b: null, c: 1234567 })).toBeUndefined()
    })

    it('ends on a cycle with no throw', () => {
      const cycle: Record<string, unknown> = { a: 'text' }
      cycle.self = cycle
      expect(guard.resultHolds(cycle)).toBeUndefined()
      cycle.more = 'fake-key-5f2c'
      expect(guard.resultHolds(cycle)).toBe('fake-image')
    })

    it('ends on a result nested 100000 levels with no stack overflow', () => {
      let deep: unknown = 'fake-key-5f2c'
      for (let level = 0; level < 100_000; level += 1) {
        deep = { next: deep }
      }
      expect(guard.resultHolds(deep)).toBe('fake-image')
      let none: unknown = 'text'
      for (let level = 0; level < 100_000; level += 1) {
        none = [none]
      }
      expect(guard.resultHolds(none)).toBeUndefined()
    })

    it('skips a node that is not a plain object or an array', () => {
      expect(guard.resultHolds(new Map([['a', 'fake-key-5f2c']]))).toBeUndefined()
    })
  })

  describe('bytesHold', () => {
    it('finds the UTF-8 bytes of a value, also with a non-ASCII character', () => {
      const guard = createSecretGuard()
      guard.add({ plain: 'fake-key-5f2c', accent: 'fake-kéy-9b03' })
      expect(guard.bytesHold(new TextEncoder().encode('xx fake-key-5f2c yy'))).toBe('plain')
      expect(guard.bytesHold(new TextEncoder().encode('fake-kéy-9b03'))).toBe('accent')
      expect(guard.bytesHold(new TextEncoder().encode('fake-key-9b03'))).toBeUndefined()
    })

    it('finds the bytes inside a view with an offset', () => {
      const guard = createSecretGuard()
      guard.add({ plain: 'fake-key-5f2c' })
      const all = new TextEncoder().encode('fake-key-5f2c--')
      expect(guard.bytesHold(all.subarray(0, 8))).toBeUndefined()
      expect(guard.bytesHold(all.subarray(0, 13))).toBe('plain')
    })

    it('finds the encoded and the escaped form', () => {
      const guard = createSecretGuard()
      guard.add({ a: ENCODED, b: ESCAPED })
      expect(guard.bytesHold(new TextEncoder().encode(encodeURIComponent(ENCODED)))).toBe('a')
      expect(guard.bytesHold(new TextEncoder().encode(JSON.stringify({ key: ESCAPED })))).toBe('b')
    })
  })

  describe('add', () => {
    it('takes a value with a lone surrogate, with no URL form, and takes a later value', () => {
      const guard = createSecretGuard()
      const lone = 'fake-key-5f2c\ud800'
      guard.add({ 'fake-image': lone })
      expect(guard.found(`a ${lone}`)).toBe('fake-image')
      expect(guard.mask(JSON.stringify(lone))).toBe('"[secret fake-image]"')
      guard.add({})
      guard.add({ other: 'fake-key-9b03' })
      expect(guard.mask(`${lone} fake-key-9b03`)).toBe('[secret fake-image] [secret other]')
    })

    it('ignores an empty value, so that mask does not change a text', () => {
      const guard = createSecretGuard()
      guard.add({ empty: '' })
      expect(guard.mask('text')).toBe('text')
      expect(guard.found('text')).toBeUndefined()
    })
  })

  describe('the inspect form', () => {
    const guardOf = (value: string) => {
      const guard = createSecretGuard()
      guard.add({ 'fake-image': value })
      const form = inspect(value).slice(1, -1)
      expect(form).not.toBe(value)
      expect(form).not.toBe(JSON.stringify(value).slice(1, -1))
      return { guard, form }
    }

    it('finds and masks the inspect form of a value with three quote characters', () => {
      const { guard } = guardOf(QUOTES)
      const text = inspect({ key: QUOTES })
      expect(guard.found(text)).toBe('fake-image')
      expect(guard.mask(text)).toBe("{ key: '[secret fake-image]' }")
    })

    it('finds and masks the inspect form of a value with a double quote and a backslash', () => {
      const { guard } = guardOf(BACKSLASH)
      const text = inspect({ key: BACKSLASH })
      expect(guard.found(text)).toBe('fake-image')
      expect(guard.mask(text)).toBe("{ key: '[secret fake-image]' }")
    })

    it('finds the inspect form in a key and a string of a result', () => {
      for (const value of [QUOTES, BACKSLASH]) {
        const { guard, form } = guardOf(value)
        expect(guard.resultHolds({ note: inspect({ key: value }) })).toBe('fake-image')
        expect(guard.resultHolds({ [form]: 1 })).toBe('fake-image')
      }
    })

    it('finds the inspect form in bytes', () => {
      for (const value of [QUOTES, BACKSLASH]) {
        const { guard } = guardOf(value)
        expect(guard.bytesHold(Buffer.from(inspect([value])))).toBe('fake-image')
      }
    })
  })
})
