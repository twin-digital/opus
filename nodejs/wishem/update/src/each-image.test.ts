import type { ImageResult } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createEachImage, createImageCache, type ImageCache, type ImageCacheValue } from './each-image.js'

const value = (size = 0): ImageCacheValue => ({
  ...(size === 0 ? {} : { image: { hash: `h${String(size)}`, bytes: new Uint8Array(size) } }),
  notes: {},
})

const MIB = 1024 * 1024

/**
 * The keys that the cache holds. The reads follow the order of `keys`.
 */
const held = (cache: ImageCache, keys: readonly string[]) => keys.filter((key) => cache.get(key) !== undefined)

describe('createImageCache', () => {
  it('gives the value of a key, and no value for another key', () => {
    const cache = createImageCache()
    const kept = value(3)
    cache.set('K1', kept)
    expect(cache.get('K1')).toBe(kept)
    expect(cache.get('K2')).toBeUndefined()
  })

  it('keeps 4096 values by default', () => {
    const cache = createImageCache()
    for (let index = 0; index <= 4096; index += 1) {
      cache.set(`K${String(index)}`, value())
    }
    expect(held(cache, ['K0', 'K1', 'K4096'])).toEqual(['K1', 'K4096'])
  })

  it('keeps 64 MiB of bytes by default', () => {
    const cache = createImageCache()
    cache.set('K1', value(64 * MIB))
    expect(held(cache, ['K1'])).toEqual(['K1'])
    cache.set('K2', value(1))
    expect(held(cache, ['K1', 'K2'])).toEqual(['K2'])
    cache.set('K3', value(64 * MIB + 1))
    expect(held(cache, ['K2', 'K3'])).toEqual(['K2'])
  })

  it('removes the least recent value at the entry limit', () => {
    const cache = createImageCache({ entries: 2 })
    cache.set('K1', value())
    cache.set('K2', value())
    cache.set('K3', value())
    expect(held(cache, ['K1', 'K2', 'K3'])).toEqual(['K2', 'K3'])
  })

  it('makes a value the most recent at a hit', () => {
    const cache = createImageCache({ entries: 2 })
    cache.set('K1', value())
    cache.set('K2', value())
    cache.get('K1')
    cache.set('K3', value())
    expect(held(cache, ['K1', 'K2', 'K3'])).toEqual(['K1', 'K3'])
  })

  it('removes the least recent values until the bytes are in the limit', () => {
    const cache = createImageCache({ bytes: 10 })
    cache.set('K1', value(4))
    cache.set('K2', value(4))
    cache.set('K3', value(2))
    cache.get('K1')
    cache.set('K4', value(5))
    expect(held(cache, ['K1', 'K2', 'K3', 'K4'])).toEqual(['K1', 'K4'])
  })

  it('does not keep a value that is larger than the byte limit, and removes no other value for it', () => {
    const cache = createImageCache({ bytes: 10 })
    cache.set('K1', value(10))
    cache.set('K2', value(11))
    expect(held(cache, ['K1', 'K2'])).toEqual(['K1'])
  })

  it('counts the bytes of a replaced value one time', () => {
    const cache = createImageCache({ bytes: 10 })
    cache.set('K1', value(6))
    cache.set('K2', value(4))
    cache.set('K1', value(5))
    expect(held(cache, ['K1', 'K2'])).toEqual(['K1', 'K2'])
  })
})

describe('createEachImage', () => {
  it.each([
    ['an array', ['a', 'b']],
    ['a string', 'ab'],
  ])('rejects notes that are %s with a TypeError', async (_name, notes) => {
    const { eachImage } = createEachImage({
      bytes: { get: () => Promise.resolve(new Uint8Array(1)), put: () => Promise.resolve('H2') },
      signal: { aborted: false },
    })
    const made = eachImage([{ image: 'H1', notes: {} }], () => ({ notes }) as unknown as ImageResult)
    await expect(made).rejects.toThrow(new TypeError('The notes of a result of eachImage are not an object.'))
  })
})
