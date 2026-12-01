import { describe, expect, it } from 'vitest'
import { bytesUrl } from './bytes-url.js'

const NO_ADDRESS = 'This link has no address, so it gives no URL of bytes.'

describe('bytesUrl', () => {
  it.each([
    ['ws://127.0.0.1:4749/link', 'sha256-ab', 'http://127.0.0.1:4749/bytes/sha256-ab'],
    ['WSS://example.com', 'sha256-ab', 'https://example.com/bytes/sha256-ab'],
    ['ws://h:1/constructs/pl%20ay/link?x=/a#b', 'sha256-ab', 'http://h:1/constructs/pl%20ay/bytes/sha256-ab'],
    ['ws://127.0.0.1:4747/link', 'a/b c', 'http://127.0.0.1:4747/bytes/a%2Fb%20c'],
    ['ws://h:1?x=/a', 'sha256-ab', 'http://h:1/bytes/sha256-ab'],
    ['ws://h:1#f/x', 'sha256-ab', 'http://h:1/bytes/sha256-ab'],
    ['ws://h/a/link#x/y', 'sha256-ab', 'http://h/a/bytes/sha256-ab'],
    ['ws://Example.COM:1/link', 'sha256-ab', 'http://Example.COM:1/bytes/sha256-ab'],
  ])('%s gives a URL', (address, hash, expected) => {
    expect(bytesUrl(address, hash)).toBe(expected)
  })

  it.each(['http://h/link', '', 'ws:/h/link', 'xws://h/link'])('%j throws', (address) => {
    expect(() => bytesUrl(address, 'sha256-ab')).toThrow(NO_ADDRESS)
  })

  it('throws with no address', () => {
    expect(() => bytesUrl(undefined, 'sha256-ab')).toThrow(NO_ADDRESS)
  })
})
