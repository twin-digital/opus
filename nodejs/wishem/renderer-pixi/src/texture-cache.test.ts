import { ImageSource } from 'pixi.js'
import { describe, expect, it, vi } from 'vitest'
import { createTextureCache } from './texture-cache.js'
import type { TextureCacheOptions } from './texture-cache.js'
import type { TextureState } from './types.js'

interface FakeBitmap {
  width: number
  height: number
  close: ReturnType<typeof vi.fn>
}

interface Load {
  url: string
  signal: AbortSignal
  resolve: (bitmap: FakeBitmap) => void
  reject: (reason: unknown) => void
}

const textureFlag = vi.hoisted(() => ({ throws: false }))

vi.mock('pixi.js', async (importOriginal) => {
  const pixi = await importOriginal<typeof import('pixi.js')>()
  return {
    ...pixi,
    Texture: class extends pixi.Texture {
      constructor(options: ConstructorParameters<typeof pixi.Texture>[0]) {
        if (textureFlag.throws) {
          throw new Error('no texture')
        }
        super(options)
      }
    },
  }
})

const set = (...hashes: string[]): ReadonlySet<string> => new Set(hashes)

const setup = (limits: TextureCacheOptions['limits'] = {}) => {
  const loads: Load[] = []
  const changes: string[] = []
  const errors: unknown[] = []
  let wake: () => void = () => undefined
  /**
   * Ends at the next change event or the next close of a bitmap.
   */
  const nextEvent = (): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('no change event and no close of a bitmap'))
      }, 1000)
      wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })
  const state = {
    index: {} as unknown,
    bytesUrl: ((hash: string) => `u/${hash}`) as ((hash: string) => string) | undefined,
  }
  const cache = createTextureCache({
    load: (url, signal) =>
      new Promise<ImageBitmap>((resolve, reject) => {
        loads.push({
          url,
          signal,
          resolve: (bitmap) => {
            resolve(bitmap as unknown as ImageBitmap)
          },
          reject,
        })
      }),
    bytesUrl: () => state.bytesUrl,
    index: () => state.index,
    onChange: (hash) => {
      changes.push(hash)
      wake()
    },
    onError: (error) => errors.push(error),
    limits,
  })
  /**
   * Ends the load at the index with a bitmap, and waits for the change event or the close of the bitmap.
   */
  const finish = async (index: number, width = 2, height = 2): Promise<FakeBitmap> => {
    const bitmap: FakeBitmap = {
      width,
      height,
      close: vi.fn(() => {
        wake()
      }),
    }
    const event = nextEvent()
    loads[index]?.resolve(bitmap)
    await event
    return bitmap
  }
  /**
   * Rejects the load at the index, and waits for the change event.
   */
  const fail = async (index: number, reason: unknown): Promise<void> => {
    const event = nextEvent()
    loads[index]?.reject(reason)
    await event
  }
  const urls = (): string[] => loads.map((load) => load.url)
  return { cache, loads, changes, errors, state, finish, fail, urls }
}

const ready = (value: TextureState) => {
  if (value.status !== 'ready') {
    throw new Error(`the state is ${value.status}`)
  }
  return value.texture
}

/**
 * Counts the unload events of the source of a texture.
 */
const countUnloads = (value: TextureState): (() => number) => {
  const texture = ready(value)
  let count = 0
  texture.source.on('unload', () => {
    count += 1
  })
  return () => count
}

describe('createTextureCache: loads', () => {
  it('makes one load for two get calls of one hash', async () => {
    const { cache, loads, changes, finish } = setup()
    expect(cache.get('h1').status).toBe('loading')
    expect(cache.get('h1').status).toBe('loading')
    cache.retain(set('h1'), set())
    expect(loads).toHaveLength(1)
    expect(loads[0]?.url).toBe('u/h1')
    await finish(0)
    expect(changes).toEqual(['h1'])
    const first = ready(cache.get('h1'))
    expect(ready(cache.get('h1'))).toBe(first)
  })

  it('runs four loads, and starts the fifth when one ends', async () => {
    const { cache, urls, finish } = setup()
    for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      expect(cache.get(hash).status).toBe('loading')
    }
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4'])
    await finish(1)
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4', 'u/h5'])
    await finish(0)
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4', 'u/h5', 'u/h6'])
  })

  it('aborts a loading entry that retain releases, and starts the next one', () => {
    const { cache, loads, urls } = setup()
    for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h3', 'h4', 'h5'), set())
    expect(loads[1]?.signal.aborted).toBe(true)
    expect(loads[0]?.signal.aborted).toBe(false)
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4', 'u/h5'])
  })

  it('drops a queued entry that retain releases, and never loads it', async () => {
    const { cache, urls, finish } = setup()
    for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h2', 'h3', 'h4', 'h6'), set())
    await finish(0)
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4', 'u/h6'])
  })

  it('closes a bitmap that arrives after an abort, with no change event', async () => {
    const { cache, changes, errors, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    cache.retain(set(), set())
    const bitmap = await finish(0)
    expect(bitmap.close).toHaveBeenCalledTimes(1)
    expect(changes).toEqual([])
    expect(errors).toEqual([])
  })

  it('gives no error and no change for a rejection after an abort', async () => {
    const { cache, loads, changes, errors, finish } = setup()
    cache.get('h1')
    cache.retain(set(), set())
    cache.get('h2')
    loads[0]?.reject(new Error('aborted'))
    // the load of h2 ends after the rejection of h1, so the handler of h1 has run
    await finish(1)
    expect(changes).toEqual(['h2'])
    expect(errors).toEqual([])
  })

  it('makes a failed entry with one error for a rejected load, and loads it again only after its use ends', async () => {
    const { cache, loads, changes, errors, fail } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await fail(0, new Error('the status 404'))
    expect(changes).toEqual(['h1'])
    expect(errors).toHaveLength(1)
    expect((errors[0] as Error).message).toContain('h1')
    expect((errors[0] as Error).message).toContain('404')
    expect(cache.get('h1').status).toBe('failed')
    cache.retain(set('h1'), set())
    expect(cache.get('h1').status).toBe('failed')
    expect(loads).toHaveLength(1)
    expect(errors).toHaveLength(1)
    cache.retain(set(), set())
    expect(cache.get('h1').status).toBe('loading')
    expect(loads).toHaveLength(2)
  })

  it('gives one error for a refused entry that loads again and then fails', async () => {
    const { cache, errors, fail, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(0, 10, 9)
    await finish(1, 10, 6)
    expect(errors).toHaveLength(1)
    cache.retain(set('h2'), set())
    await fail(2, new Error('the status 500'))
    expect(cache.get('h2').status).toBe('failed')
    expect(errors).toHaveLength(1)
  })

  it('makes the texture with premultiplied alpha', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    expect(ready(cache.get('h1')).source.alphaMode).toBe('premultiply-alpha-on-upload')
  })
})

describe('createTextureCache: a texture that cannot be made', () => {
  it('unloads the new source one time, and gives failed with one error', async () => {
    const unload = vi.spyOn(ImageSource.prototype, 'unload')
    textureFlag.throws = true
    try {
      const { cache, errors, finish } = setup()
      cache.get('h1')
      cache.retain(set('h1'), set())
      const bitmap = await finish(0)
      expect(cache.get('h1').status).toBe('failed')
      expect(errors).toHaveLength(1)
      expect((errors[0] as Error).message).toContain('no texture')
      expect(bitmap.close).toHaveBeenCalledTimes(1)
      expect(unload).toHaveBeenCalledTimes(1)
      cache.retain(set(), set())
      cache.stop()
      expect(unload).toHaveBeenCalledTimes(1)
    } finally {
      textureFlag.throws = false
      unload.mockRestore()
    }
  })
})

describe('createTextureCache: the limit of hashes', () => {
  it('accepts 256 hashes and refuses the 257th with one error and no request', () => {
    const { cache, loads, errors } = setup()
    for (let i = 0; i < 256; i++) {
      expect(cache.get(`h${String(i)}`).status).toBe('loading')
    }
    expect(errors).toEqual([])
    expect(cache.get('h256').status).toBe('failed')
    expect(cache.get('h256').status).toBe('failed')
    expect(errors).toHaveLength(1)
    expect((errors[0] as Error).message).toContain('h256')
    expect(loads.map((load) => load.url)).not.toContain('u/h256')
  })

  it('gives failed first and queued after the release for a replacement at the limit', async () => {
    const { cache, loads, errors, finish } = setup({ hashes: 3 })
    for (const hash of ['h1', 'h2', 'h3']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h2', 'h3'), set())
    expect(cache.get('h4').status).toBe('failed')
    expect(errors).toHaveLength(1)
    cache.retain(set('h1', 'h2', 'h4'), set())
    expect(loads[2]?.signal.aborted).toBe(true)
    expect(cache.get('h4').status).toBe('loading')
    expect(loads.map((load) => load.url)).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h4'])
    await finish(3)
    expect(cache.get('h4').status).toBe('ready')
    expect(errors).toHaveLength(1)
  })

  it('loads a refused hash after a later release, with no second error', async () => {
    const { cache, loads, errors, finish } = setup({ hashes: 2 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    expect(cache.get('h3').status).toBe('failed')
    cache.retain(set('h1', 'h3'), set())
    expect(loads.map((load) => load.url)).toEqual(['u/h1', 'u/h2', 'u/h3'])
    await finish(2)
    expect(cache.get('h3').status).toBe('ready')
    expect(errors).toHaveLength(1)
  })

  it('forgets a refused hash that leaves asked, so a new use gives a new error', () => {
    const { cache, errors } = setup({ hashes: 2 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    cache.get('h3')
    expect(errors).toHaveLength(1)
    cache.retain(set('h1', 'h2'), set())
    cache.get('h3')
    expect(errors).toHaveLength(2)
  })

  it('gives one error for a second refusal of one use', () => {
    const { cache, errors } = setup({ hashes: 1 })
    cache.get('h1')
    cache.retain(set('h1'), set())
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    cache.get('h2')
    expect(errors).toHaveLength(1)
  })

  it('loads only the first of two refused hashes when a release gives room for one', async () => {
    const { cache, loads, finish } = setup({ hashes: 2 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(0)
    expect(cache.get('h3').status).toBe('failed')
    expect(cache.get('h4').status).toBe('failed')
    cache.retain(set('h1', 'h3', 'h4'), set())
    expect(loads.map((load) => load.url)).toEqual(['u/h1', 'u/h2', 'u/h3'])
    expect(cache.get('h4').status).toBe('failed')
  })
})

describe('createTextureCache: the limit of pixels', () => {
  it('accepts exactly the limit and refuses one more pixel, and keeps the others', async () => {
    const { cache, errors, finish, changes } = setup({ pixels: 100 })
    for (const hash of ['h1', 'h2', 'h3']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h2', 'h3'), set())
    await finish(0, 10, 5)
    await finish(1, 10, 5)
    expect(cache.get('h1').status).toBe('ready')
    expect(cache.get('h2').status).toBe('ready')
    expect(errors).toEqual([])
    const refused = await finish(2, 1, 1)
    expect(refused.close).toHaveBeenCalledTimes(1)
    expect(cache.get('h3').status).toBe('failed')
    expect(cache.get('h1').status).toBe('ready')
    expect(cache.get('h2').status).toBe('ready')
    expect(errors).toHaveLength(1)
    expect(changes).toContain('h3')
  })

  it('lets a ready entry of kept only use the second limit of two times the pixels', async () => {
    const { cache, errors, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0, 10, 6)
    cache.get('h2')
    cache.retain(set('h2'), set('h1'))
    await finish(1, 10, 6)
    expect(cache.get('h2').status).toBe('ready')
    cache.get('h3')
    cache.retain(set('h3'), set('h1', 'h2'))
    await finish(2, 10, 6)
    expect(cache.get('h3').status).toBe('ready')
    cache.get('h4')
    cache.retain(set('h4'), set('h1', 'h2', 'h3'))
    const refused = await finish(3, 10, 6)
    expect(refused.close).toHaveBeenCalledTimes(1)
    expect(cache.get('h4').status).toBe('failed')
    expect(errors).toHaveLength(1)
  })

  it('gives ready at once for a replacement at exactly the limit when H1 is in kept', async () => {
    const { cache, errors, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0, 10, 10)
    const unloads = countUnloads(cache.get('h1'))
    cache.get('h2')
    cache.retain(set('h2'), set('h1'))
    const bitmap = await finish(1, 10, 10)
    expect(bitmap.close).not.toHaveBeenCalled()
    expect(cache.get('h2').status).toBe('ready')
    expect(cache.get('h1').status).toBe('ready')
    expect(errors).toEqual([])
    cache.retain(set('h2'), set())
    expect(unloads()).toBe(1)
  })

  it('loads a refused entry after a release, and gives no second error', async () => {
    const { cache, loads, errors, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(0, 10, 6)
    await finish(1, 10, 6)
    expect(cache.get('h2').status).toBe('failed')
    expect(errors).toHaveLength(1)
    cache.retain(set('h2'), set())
    expect(cache.get('h2').status).toBe('loading')
    expect(loads.map((load) => load.url)).toEqual(['u/h1', 'u/h2', 'u/h2'])
    await finish(2, 10, 6)
    expect(cache.get('h2').status).toBe('ready')
    expect(errors).toHaveLength(1)
  })

  it('does not count the old pixels of a refused entry that waits in the queue', async () => {
    const { cache, loads, errors, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(0, 10, 9)
    await finish(1, 10, 6)
    expect(cache.get('h2').status).toBe('failed')
    for (const hash of ['h3', 'h4', 'h5', 'h6']) {
      cache.get(hash)
    }
    // h1 leaves asked: h2 waits in the queue, because four loads run
    cache.retain(set('h2', 'h3', 'h4', 'h5', 'h6'), set())
    expect(loads).toHaveLength(6)
    expect(errors).toHaveLength(1)
    await finish(2, 10, 6)
    expect(cache.get('h3').status).toBe('ready')
    expect(errors).toHaveLength(1)
    expect(loads).toHaveLength(7)
    expect(loads[6]?.url).toBe('u/h2')
  })

  it('sends no request when a release gives too little room', async () => {
    const { cache, loads, errors, finish } = setup({ pixels: 100 })
    for (const hash of ['h1', 'h3', 'h2']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h3', 'h2'), set())
    await finish(0, 8, 5)
    await finish(1, 10, 5)
    await finish(2, 10, 6)
    expect(cache.get('h2').status).toBe('failed')
    cache.retain(set('h2', 'h3'), set())
    expect(cache.get('h2').status).toBe('failed')
    expect(loads).toHaveLength(3)
    expect(errors).toHaveLength(1)
  })

  it('accepts only the first of two refused entries when the room is enough for one', async () => {
    const { cache, urls, finish } = setup({ pixels: 100 })
    for (const hash of ['h1', 'h2', 'h3']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h2', 'h3'), set())
    await finish(0, 10, 9)
    await finish(1, 10, 6)
    await finish(2, 10, 6)
    expect(cache.get('h2').status).toBe('failed')
    expect(cache.get('h3').status).toBe('failed')
    cache.retain(set('h2', 'h3'), set())
    expect(urls()).toEqual(['u/h1', 'u/h2', 'u/h3', 'u/h2'])
    expect(cache.get('h3').status).toBe('failed')
  })

  it('forgets a refused entry that leaves asked', async () => {
    const { cache, loads, finish } = setup({ pixels: 100 })
    cache.get('h1')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(0, 10, 6)
    await finish(1, 10, 6)
    cache.retain(set('h1'), set())
    expect(loads).toHaveLength(2)
    expect(cache.get('h2').status).toBe('loading')
    expect(loads).toHaveLength(3)
  })

  it('accepts exactly the default limit of pixels and refuses one more', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0, 16384, 8192)
    expect(cache.get('h1').status).toBe('ready')
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(1, 1, 1)
    expect(cache.get('h2').status).toBe('failed')
  })

  it('sends no request for a refused entry when room appears and nothing is released', async () => {
    const { cache, loads, finish } = setup({ pixels: 8 })
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0, 2, 2)
    cache.get('h2')
    cache.retain(set('h1', 'h2'), set())
    await finish(1, 2, 4)
    expect(cache.get('h2').status).toBe('failed')
    cache.retain(set('h2'), set('h1'))
    expect(loads).toHaveLength(2)
    expect(cache.get('h2').status).toBe('failed')
  })
})

describe('createTextureCache: the byte index', () => {
  it.each([
    ['null', null, 'h1'],
    ['a text', 'text', 'h1'],
    ['a missing entry', {}, 'h1'],
    ['an inherited key', {}, 'constructor'],
    ['an entry that is null', { h1: null }, 'h1'],
    ['an inherited entry', Object.create({ h1: { width: 4097, height: 5, size: 5 } }), 'h1'],
    ['a width that is a text', { h1: { width: '5', height: 5, size: 5 } }, 'h1'],
    ['a width that is NaN', { h1: { width: NaN, height: 5, size: 5 } }, 'h1'],
    ['a negative width', { h1: { width: -5, height: 5, size: 5 } }, 'h1'],
    ['a size that is a text', { h1: { width: 5, height: 5, size: '99999999999' } }, 'h1'],
  ])('ignores %s and loads with no error', (_name, index, hash) => {
    const { cache, loads, errors, state } = setup()
    state.index = index
    expect(cache.get(hash).status).toBe('loading')
    expect(loads).toHaveLength(1)
    expect(errors).toEqual([])
  })

  it.each([
    ['a width of 4097', { width: 4097, height: 5, size: 5 }],
    ['a height of 4097', { width: 5, height: 4097, size: 5 }],
    ['a width of 0', { width: 0, height: 5, size: 5 }],
    ['a height of 0', { width: 5, height: 0, size: 5 }],
    ['a size of 33554433', { width: 5, height: 5, size: 33_554_433 }],
  ])('refuses %s with one error and no request', (_name, entry) => {
    const { cache, loads, errors, state } = setup()
    state.index = { h1: entry }
    expect(cache.get('h1').status).toBe('failed')
    expect(cache.get('h1').status).toBe('failed')
    expect(loads).toHaveLength(0)
    expect(errors).toHaveLength(1)
    expect((errors[0] as Error).message).toContain('h1')
  })

  it('accepts the limits exactly', () => {
    const { cache, loads, errors, state } = setup()
    state.index = { h1: { width: 4096, height: 4096, size: 33_554_432 } }
    expect(cache.get('h1').status).toBe('loading')
    expect(loads).toHaveLength(1)
    expect(errors).toEqual([])
  })

  it('ignores a size and a side that are not finite', () => {
    const { cache, loads, state } = setup()
    state.index = { h1: { size: Infinity, width: Infinity, height: Infinity } }
    expect(cache.get('h1').status).toBe('loading')
    expect(loads).toHaveLength(1)
  })

  it('loads the image when the byte index throws', () => {
    const { cache, loads, errors, state } = setup()
    Object.defineProperty(state, 'index', {
      get: () => {
        throw new Error('no index')
      },
    })
    expect(cache.get('h1').status).toBe('loading')
    expect(loads).toHaveLength(1)
    expect(errors).toHaveLength(0)
  })
})

describe('createTextureCache: the URL', () => {
  it('gives failed with one error and no request when there is no bytesUrl', () => {
    const { cache, loads, errors, state } = setup()
    state.bytesUrl = undefined
    expect(cache.get('h1').status).toBe('failed')
    expect(cache.get('h1').status).toBe('failed')
    expect(loads).toHaveLength(0)
    expect(errors).toHaveLength(1)
  })

  it('gives failed with one error when bytesUrl throws', () => {
    const { cache, loads, errors, state } = setup()
    state.bytesUrl = () => {
      throw new Error('no link')
    }
    expect(cache.get('h1').status).toBe('failed')
    expect(loads).toHaveLength(0)
    expect(errors).toHaveLength(1)
  })

  it('gives failed with one error when bytesUrl gives no text', () => {
    const { cache, loads, errors, state } = setup()
    state.bytesUrl = (() => 42) as unknown as (hash: string) => string
    expect(cache.get('h1').status).toBe('failed')
    expect(loads).toHaveLength(0)
    expect(errors).toHaveLength(1)
  })
})

describe('createTextureCache: a texture that a view destroys', () => {
  const destroyers = {
    'texture.destroy()': (value: TextureState) => {
      ready(value).destroy()
    },
    'texture.destroy(true)': (value: TextureState) => {
      ready(value).destroy(true)
    },
    'texture.source.destroy()': (value: TextureState) => {
      ready(value).source.destroy()
    },
  }

  describe.each(Object.entries(destroyers))('%s', (_name, destroy) => {
    it('gives failed and one error at the next get, and its pixels do not count', async () => {
      const { cache, errors, finish } = setup({ pixels: 100 })
      cache.get('h1')
      cache.retain(set('h1'), set())
      await finish(0, 10, 10)
      destroy(cache.get('h1'))
      expect(cache.get('h1').status).toBe('failed')
      expect(cache.get('h1').status).toBe('failed')
      expect(errors).toHaveLength(1)
      expect((errors[0] as Error).message).toContain('h1')
      cache.get('h2')
      cache.retain(set('h1', 'h2'), set())
      const bitmap = await finish(1, 10, 10)
      expect(bitmap.close).not.toHaveBeenCalled()
      expect(cache.get('h2').status).toBe('ready')
    })

    it('gives one error at the next retain that finds it in use', async () => {
      const { cache, errors, finish } = setup()
      cache.get('h1')
      cache.retain(set('h1'), set())
      await finish(0)
      destroy(cache.get('h1'))
      cache.retain(set('h1'), set())
      expect(errors).toHaveLength(1)
      expect(cache.get('h1').status).toBe('failed')
      expect(errors).toHaveLength(1)
    })

    it('does not throw at a release or at stop, and does not load again', async () => {
      const { cache, loads, finish } = setup()
      cache.get('h1')
      cache.get('h2')
      cache.retain(set('h1', 'h2'), set())
      await finish(0)
      await finish(1)
      destroy(cache.get('h1'))
      destroy(cache.get('h2'))
      expect(() => {
        cache.retain(set('h2'), set())
      }).not.toThrow()
      expect(() => {
        cache.stop()
      }).not.toThrow()
      expect(loads).toHaveLength(2)
    })
  })

  it('unloads a source that is not destroyed one time', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    const unloads = countUnloads(cache.get('h1'))
    ready(cache.get('h1')).destroy()
    cache.retain(set(), set())
    cache.stop()
    expect(unloads()).toBe(1)
  })

  it('unloads the source one time when the texture is destroyed and the source is not', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    const texture = ready(cache.get('h1'))
    const unload = vi.spyOn(texture.source, 'unload')
    texture.destroy()
    expect(cache.get('h1').status).toBe('failed')
    expect(unload).toHaveBeenCalledTimes(1)
  })

  it('does not unload a source that a view destroyed, at a release', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    const source = ready(cache.get('h1')).source
    source.destroy()
    const unload = vi.spyOn(source, 'unload')
    cache.retain(set(), set())
    expect(unload).not.toHaveBeenCalled()
  })
})

describe('createTextureCache: release and stop', () => {
  it('unloads the source one time for a release, and does not destroy the texture', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    const texture = ready(cache.get('h1'))
    const unloads = countUnloads(cache.get('h1'))
    cache.retain(set(), set())
    expect(unloads()).toBe(1)
    expect(texture.destroyed).toBe(false)
    expect(texture.source.destroyed).toBe(false)
    cache.stop()
    expect(unloads()).toBe(1)
  })

  it('unloads its own source, also when a view gives the texture a different source', async () => {
    const { cache, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    const texture = ready(cache.get('h1'))
    const own = texture.source
    let unloads = 0
    own.on('unload', () => {
      unloads += 1
    })
    texture.source = new ImageSource({ resource: { width: 1, height: 1, close: vi.fn() } })
    cache.retain(set(), set())
    expect(unloads).toBe(1)
  })

  it('drops a ready entry that is released, so a new use loads again', async () => {
    const { cache, loads, finish } = setup()
    cache.get('h1')
    cache.retain(set('h1'), set())
    await finish(0)
    cache.retain(set(), set())
    expect(cache.get('h1').status).toBe('loading')
    expect(loads).toHaveLength(2)
  })

  it('stops with ready, loading, queued, and failed entries, and stops two times', async () => {
    const { cache, loads, changes, errors, finish, fail } = setup()
    for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5']) {
      cache.get(hash)
    }
    cache.retain(set('h1', 'h2', 'h3', 'h4', 'h5'), set())
    await finish(0)
    await fail(1, new Error('the status 500'))
    // h1 ready, h2 failed, h3 and h4 and h5 load or wait
    expect(loads).toHaveLength(5)
    const unloads = countUnloads(cache.get('h1'))
    const texture = ready(cache.get('h1'))
    const errorCount = errors.length
    const changeCount = changes.length
    cache.stop()
    expect(unloads()).toBe(1)
    expect(texture.destroyed).toBe(false)
    expect(loads[2]?.signal.aborted).toBe(true)
    expect(loads[3]?.signal.aborted).toBe(true)
    expect(loads[4]?.signal.aborted).toBe(true)
    cache.stop()
    expect(unloads()).toBe(1)
    expect(loads).toHaveLength(5)
    const late = await finish(2)
    expect(late.close).toHaveBeenCalledTimes(1)
    expect(errors).toHaveLength(errorCount)
    expect(changes).toHaveLength(changeCount)
  })

  it('does not start a queued load after stop', async () => {
    const { cache, loads, finish } = setup()
    for (const hash of ['h1', 'h2', 'h3', 'h4', 'h5']) {
      cache.get(hash)
    }
    cache.stop()
    await finish(0)
    expect(loads).toHaveLength(4)
  })
  it('gives failed and sends no request for a get after stop', () => {
    const { cache, loads } = setup()
    cache.stop()
    expect(cache.get('h1')).toEqual({ status: 'failed' })
    expect(loads).toHaveLength(0)
  })
})
