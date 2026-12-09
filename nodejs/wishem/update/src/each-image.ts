import type { EachImage, ImageListItem, TaskBytes } from '@thrashplay/wishem-scripts'

/**
 * The result of the function of `eachImage` for one input image.
 */
export interface ImageCacheValue {
  readonly image?: { readonly hash: string; readonly bytes: Uint8Array }
  readonly notes: Readonly<Record<string, string | number | boolean>>
  readonly drop?: string
}

export interface ImageCache {
  get(key: string): ImageCacheValue | undefined
  set(key: string, value: ImageCacheValue): void
}

const MAX_ENTRIES = 4096
const MAX_BYTES = 64 * 1024 * 1024

const sizeOf = (value: ImageCacheValue): number => value.image?.bytes.byteLength ?? 0

/**
 * Makes a cache that keeps at most `entries` values (default 4096) and `bytes` bytes of images (default 64 MiB). A hit
 * makes a value the most recent. Past a limit, the least recent values go. A value larger than `bytes` is not kept.
 */
export const createImageCache = (limits: { entries?: number; bytes?: number } = {}): ImageCache => {
  const maxEntries = limits.entries ?? MAX_ENTRIES
  const maxBytes = limits.bytes ?? MAX_BYTES
  // The order of the keys is the order of use: the first key is the least recent.
  const values = new Map<string, ImageCacheValue>()
  let bytes = 0

  const remove = (key: string) => {
    const value = values.get(key)
    if (value !== undefined) {
      bytes -= sizeOf(value)
      values.delete(key)
    }
  }

  return {
    get: (key) => {
      const value = values.get(key)
      if (value !== undefined) {
        values.delete(key)
        values.set(key, value)
      }
      return value
    },
    set: (key, value) => {
      remove(key)
      if (sizeOf(value) > maxBytes) {
        return
      }
      values.set(key, value)
      bytes += sizeOf(value)
      for (const oldest of values.keys()) {
        if (values.size <= maxEntries && bytes <= maxBytes) {
          break
        }
        remove(oldest)
      }
    },
  }
}

/**
 * The items of the `eachImage` calls of one run: the calls of the function, and the hits of the cache.
 */
export interface ImageCounts {
  readonly run: number
  readonly cached: number
}

type Notes = ImageCacheValue['notes']

const DEFAULT_MEDIA_TYPE = 'image/png'
const DROPPED = 'dropped'

const isNote = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))

const isPlainObject = (value: unknown): value is object => {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

/**
 * Checks a result of the function of `eachImage`, and gives a copy of its members.
 */
const checkImageResult = (result: unknown): { image?: Uint8Array; notes: Notes; drop?: string } => {
  if (typeof result !== 'object' || result === null || Array.isArray(result)) {
    throw new TypeError('The function of eachImage gave a value that is not an object.')
  }
  const { image, notes, drop } = result as { image?: unknown; notes?: unknown; drop?: unknown }
  if (image !== undefined && !(image instanceof Uint8Array)) {
    throw new TypeError('The image of a result of eachImage is not a Uint8Array.')
  }
  if (drop !== undefined && (typeof drop !== 'string' || drop === '')) {
    throw new TypeError('The drop of a result of eachImage is not a text.')
  }
  if (image !== undefined && drop !== undefined) {
    throw new TypeError('A result of eachImage gives image or drop, not both.')
  }
  if (notes !== undefined && !isPlainObject(notes)) {
    throw new TypeError('The notes of a result of eachImage are not an object.')
  }
  const checked = Object.entries(notes ?? {}).map(([name, value]) => {
    if (name === DROPPED) {
      throw new TypeError('The note "dropped" is reserved. Give drop to drop an image.')
    }
    if (!isNote(value)) {
      throw new TypeError(`The note "${name}" of a result of eachImage is not a string, a number, or a boolean.`)
    }
    return [name, value] as const
  })
  return {
    ...(image === undefined ? {} : { image }),
    notes: Object.fromEntries(checked),
    ...(drop === undefined ? {} : { drop }),
  }
}

const itemOf = (item: ImageListItem, hash: string, value: ImageCacheValue): ImageListItem => ({
  image: hash,
  ...(item.candidate === undefined ? {} : { candidate: item.candidate }),
  notes: { ...item.notes, ...value.notes, ...(value.drop === undefined ? {} : { [DROPPED]: value.drop }) },
})

export interface EachImageServices {
  readonly bytes: TaskBytes
  readonly signal: { readonly aborted: boolean }
  /**
   * The cache of results, and the parts of its keys that are equal for each item of the run. No value: no cache.
   */
  readonly cached?: { readonly cache: ImageCache; readonly keyOf: (parts: readonly unknown[]) => string }
}

/**
 * Makes the `eachImage` of one run of a task. `counts` gives no value until a call.
 */
export const createEachImage = ({
  bytes,
  signal,
  cached,
}: EachImageServices): { eachImage: EachImage; counts: () => ImageCounts | undefined } => {
  let calls = 0
  let run = 0
  let hits = 0
  const eachImage: EachImage = async (items, fn, options) => {
    const call = calls++
    const mediaType = options?.mediaType ?? DEFAULT_MEDIA_TYPE
    const made: ImageListItem[] = []
    for (const item of items ?? []) {
      if (signal.aborted) {
        throw new Error('The task was stopped.')
      }
      if (Object.hasOwn(item.notes, DROPPED)) {
        made.push(item)
        continue
      }
      const key = cached?.keyOf([call, mediaType, item.image])
      const hit = key === undefined ? undefined : cached?.cache.get(key)
      if (hit !== undefined) {
        hits++
        const hash = hit.image === undefined ? item.image : await bytes.put(hit.image.bytes, mediaType)
        made.push(itemOf(item, hash, hit))
        continue
      }
      const data = await bytes.get(item.image)
      if (data === undefined) {
        throw new Error(`The bytes of the image ${item.image} are not in the store.`)
      }
      run++
      const { image, notes, drop } = checkImageResult(await fn(data))
      // A copy: the script can change its buffer later.
      const copy = image === undefined ? undefined : new Uint8Array(image)
      const value: ImageCacheValue = {
        ...(copy === undefined ? {} : { image: { hash: await bytes.put(copy, mediaType), bytes: copy } }),
        notes,
        ...(drop === undefined ? {} : { drop }),
      }
      if (key !== undefined) {
        cached?.cache.set(key, value)
      }
      made.push(itemOf(item, value.image?.hash ?? item.image, value))
    }
    return made
  }
  return { eachImage, counts: () => (calls === 0 ? undefined : { run, cached: hits }) }
}
