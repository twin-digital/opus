import { ImageSource, Texture } from 'pixi.js'
import type { ImageLoader } from './image-loader.js'
import type { TextureState } from './types.js'

export interface TextureCacheOptions {
  load: ImageLoader
  bytesUrl: () => ((hash: string) => string) | undefined
  /**
   * The part `bytes` now. Not trusted.
   */
  index: () => unknown
  /**
   * Called after a load ended and its entry changed.
   */
  onChange: (hash: string) => void
  onError: (error: unknown) => void
  limits?: Partial<{ loads: number; hashes: number; pixels: number; bytes: number; side: number }>
}

export interface TextureCache {
  get(hash: string): TextureState
  /**
   * Releases each entry that is in no set, then tries the refused hashes of `asked` again.
   */
  retain(asked: ReadonlySet<string>, kept: ReadonlySet<string>): void
  stop(): void
}

const DEFAULT_LIMITS = { loads: 4, hashes: 256, pixels: 134_217_728, bytes: 33_554_432, side: 4096 }

const LOADING: TextureState = { status: 'loading' }
const FAILED: TextureState = { status: 'failed' }

type Status = 'queued' | 'loading' | 'ready' | 'failed'

interface Entry {
  hash: string
  status: Status
  url: string
  abort?: AbortController
  /**
   * True while the entry holds one of the places for loads.
   */
  slot: boolean
  /**
   * The source of the entry. A view can destroy the texture and set its own source to `null`.
   */
  source?: ImageSource
  texture?: Texture
  /**
   * The decoded pixels of a ready entry, or of an entry that the limit of pixels refused.
   */
  pixels: number
  /**
   * The limit of pixels refused the entry.
   */
  refused: boolean
  /**
   * The error handler got an error for the entry.
   */
  reported: boolean
}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * A number that is finite and not negative. Other values give `undefined`.
 */
const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined

/**
 * Makes the cache of the textures of one renderer: one entry for each content hash.
 * The cache loads at most a few images at a time, keeps the limits of hashes and pixels,
 * and unloads (never destroys) the source of an entry that is not in use.
 */
export const createTextureCache = (options: TextureCacheOptions): TextureCache => {
  const limits = { ...DEFAULT_LIMITS, ...options.limits }
  const entries = new Map<string, Entry>()
  const queue: Entry[] = []
  /**
   * The hashes that a limit refused, in the order of the refusal.
   */
  const refusals = new Set<string>()
  let lastAsked: ReadonlySet<string> = new Set()
  let active = 0
  let stopped = false

  const report = (hash: string, message: string): void => {
    options.onError(new Error(`${hash}: ${message}`))
  }

  const fail = (entry: Entry, message: string): void => {
    entry.status = 'failed'
    if (entry.reported) {
      return
    }
    entry.reported = true
    report(entry.hash, message)
  }

  const freeSlot = (entry: Entry): void => {
    if (!entry.slot) {
      return
    }
    entry.slot = false
    active -= 1
  }

  const unloadSource = (entry: Entry): void => {
    const source = entry.source
    entry.source = undefined
    if (source && !source.destroyed) {
      source.unload()
    }
  }

  /**
   * A ready entry whose texture or source a view destroyed becomes failed.
   */
  const checkDestroyed = (entry: Entry): void => {
    if (entry.status !== 'ready') {
      return
    }
    if (!entry.texture?.destroyed && !entry.source?.destroyed) {
      return
    }
    unloadSource(entry)
    entry.texture = undefined
    entry.pixels = 0
    fail(entry, 'a view destroyed the texture')
  }

  /**
   * The pixels of the entries that count, without `except`. `onlyAsked` leaves out the entries of `kept`.
   */
  const pixelsOf = (except: Entry, onlyAsked: boolean): number => {
    let total = 0
    for (const entry of entries.values()) {
      if (entry === except || entry.status === 'failed') {
        continue
      }
      if (onlyAsked && !lastAsked.has(entry.hash)) {
        continue
      }
      total += entry.pixels
    }
    return total
  }

  const fits = (entry: Entry): boolean =>
    pixelsOf(entry, true) + entry.pixels <= limits.pixels && pixelsOf(entry, false) + entry.pixels <= 2 * limits.pixels

  const view = (entry: Entry): TextureState => {
    if (entry.status === 'ready' && entry.texture) {
      return { status: 'ready', texture: entry.texture }
    }
    return entry.status === 'failed' ? FAILED : LOADING
  }

  const isCurrent = (entry: Entry): boolean =>
    !stopped && entries.get(entry.hash) === entry && entry.status === 'loading'

  const pump = (): void => {
    while (active < limits.loads) {
      const entry = queue.shift()
      if (!entry) {
        return
      }
      start(entry)
    }
  }

  const settle = (entry: Entry): void => {
    freeSlot(entry)
    pump()
    options.onChange(entry.hash)
  }

  const start = (entry: Entry): void => {
    const abort = new AbortController()
    entry.abort = abort
    entry.status = 'loading'
    entry.slot = true
    active += 1
    new Promise<ImageBitmap>((resolve) => {
      resolve(options.load(entry.url, abort.signal))
    }).then(
      (bitmap) => {
        if (!isCurrent(entry)) {
          bitmap.close()
          return
        }
        entry.pixels = bitmap.width * bitmap.height
        if (!fits(entry)) {
          bitmap.close()
          entry.refused = true
          refusals.add(entry.hash)
          fail(entry, `the image has ${String(entry.pixels)} pixels, and the textures have no room for it`)
        } else {
          try {
            const source = new ImageSource({ resource: bitmap, alphaMode: 'premultiply-alpha-on-upload' })
            entry.source = source
            entry.texture = new Texture({ source })
            entry.status = 'ready'
          } catch (error) {
            bitmap.close()
            unloadSource(entry)
            entry.pixels = 0
            fail(entry, errorMessage(error))
          }
        }
        settle(entry)
      },
      (error: unknown) => {
        if (!isCurrent(entry)) {
          return
        }
        fail(entry, errorMessage(error))
        settle(entry)
      },
    )
  }

  /**
   * The entry of the byte index for a hash. Not trusted.
   */
  const indexEntry = (hash: string): Record<string, unknown> | undefined => {
    try {
      const index = options.index()
      if (typeof index !== 'object' || index === null || !Object.hasOwn(index, hash)) {
        return undefined
      }
      const entry = (index as Record<string, unknown>)[hash]
      return typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : undefined
    } catch {
      return undefined
    }
  }

  const checkIndex = (hash: string): string | undefined => {
    const entry = indexEntry(hash)
    if (!entry) {
      return undefined
    }
    const size = count(entry.size)
    if (size !== undefined && size > limits.bytes) {
      return `the image has ${String(size)} bytes, above ${String(limits.bytes)}`
    }
    for (const side of [count(entry.width), count(entry.height)]) {
      if (side !== undefined && (side < 1 || side > limits.side)) {
        return `a side of ${String(side)} pixels is not from 1 to ${String(limits.side)}`
      }
    }
    return undefined
  }

  const create = (hash: string): Entry => {
    const entry: Entry = { hash, status: 'queued', url: '', slot: false, pixels: 0, refused: false, reported: false }
    entries.set(hash, entry)
    let url: unknown
    try {
      const makeUrl = options.bytesUrl()
      if (typeof makeUrl !== 'function') {
        fail(entry, 'the port gives no URL for bytes')
        return entry
      }
      url = makeUrl(hash)
    } catch (error) {
      fail(entry, `the port cannot give a URL for bytes: ${errorMessage(error)}`)
      return entry
    }
    if (typeof url !== 'string') {
      fail(entry, 'the port gives a URL that is not a text')
      return entry
    }
    const problem = checkIndex(hash)
    if (problem) {
      fail(entry, problem)
      return entry
    }
    entry.url = url
    queue.push(entry)
    return entry
  }

  const release = (entry: Entry): void => {
    entries.delete(entry.hash)
    refusals.delete(entry.hash)
    if (entry.status === 'queued') {
      const at = queue.indexOf(entry)
      if (at >= 0) {
        queue.splice(at, 1)
      }
    } else if (entry.status === 'loading') {
      entry.abort?.abort()
      freeSlot(entry)
    } else if (entry.status === 'ready') {
      unloadSource(entry)
    }
  }

  /**
   * Tries the hashes of `asked` that a limit refused. Forgets the others.
   */
  const retryRefused = (asked: ReadonlySet<string>, retry: boolean): void => {
    const accepted: Entry[] = []
    for (const hash of [...refusals]) {
      const entry = entries.get(hash)
      if (!asked.has(hash)) {
        refusals.delete(hash)
        if (entry) {
          entry.refused = false
        }
        continue
      }
      if (!retry) {
        continue
      }
      if (!entry) {
        if (entries.size >= limits.hashes) {
          continue
        }
        refusals.delete(hash)
        create(hash)
      } else if (entry.refused && entry.status === 'failed' && fits(entry)) {
        entry.refused = false
        entry.status = 'queued'
        refusals.delete(hash)
        queue.push(entry)
        accepted.push(entry)
      }
    }
    // the pixels count only inside this pass; a waiting entry holds no texture
    for (const entry of accepted) {
      entry.pixels = 0
    }
  }

  return {
    get: (hash) => {
      if (stopped) {
        return FAILED
      }
      const known = entries.get(hash)
      if (known) {
        checkDestroyed(known)
        return view(known)
      }
      if (refusals.has(hash)) {
        return FAILED
      }
      if (entries.size >= limits.hashes) {
        refusals.add(hash)
        report(hash, `the renderer has ${String(limits.hashes)} hashes, and no room for more`)
        return FAILED
      }
      const entry = create(hash)
      pump()
      return view(entry)
    },

    retain: (asked, kept) => {
      if (stopped) {
        return
      }
      lastAsked = new Set(asked)
      let released = 0
      for (const entry of [...entries.values()]) {
        if (asked.has(entry.hash) || kept.has(entry.hash)) {
          checkDestroyed(entry)
        } else {
          release(entry)
          released += 1
        }
      }
      retryRefused(asked, released > 0)
      pump()
    },

    stop: () => {
      if (stopped) {
        return
      }
      stopped = true
      for (const entry of entries.values()) {
        if (entry.status === 'loading') {
          entry.abort?.abort()
        } else if (entry.status === 'ready') {
          unloadSource(entry)
        }
      }
      entries.clear()
      queue.length = 0
      refusals.clear()
      active = 0
    },
  }
}
