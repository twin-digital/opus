import { createHash } from 'node:crypto'

const BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OsQ0AMAjAMP7qdxzNSk9gYGplS9kTATA4Wb3JgAEDBgwYMPD+APC9CxYVsh+CsBnGAAAAAElFTkSuQmCC'

/**
 * The PNG that the service gives with `images` `same`: 32 by 32 pixels, RGBA, a transparent
 * background and an opaque square `#3b82f6` from pixel (8, 8) to pixel (23, 23).
 */
export const FAKE_PNG: Uint8Array = new Uint8Array(Buffer.from(BASE64, 'base64'))

const hashOf = (png: Uint8Array) => `sha256-${createHash('sha256').update(png).digest('hex')}`

/**
 * `sha256-` and the hexadecimal SHA-256 of `FAKE_PNG`.
 */
export const FAKE_PNG_HASH = hashOf(FAKE_PNG)

/**
 * The size of `FAKE_PNG`. It does not follow the size of a request.
 */
export const FAKE_PNG_SIZE = { width: 32, height: 32 } as const

export const FAKE_PNG_BASE64 = BASE64

export const FAKE_PNGS_BASE64: readonly string[] = [
  BASE64,
  // #ef4444
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OMQ0AMAgAQcTh30olgASGTpC75PePABi8zPrJgAEDBgwYMLB/ADivAYHIdh/TKeHQAAAAAElFTkSuQmCC',
  // #22c55e
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OMQ0AMAgAQbRUGG7RRSUwMLW5S37/CIDBqexNBgwYMGDAgIH3B4DvXUocRB8p+ZGcAAAAAElFTkSuQmCC',
  // #eab308
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMUlEQVR42u3OMQ0AMAgAQcb6t4IrTFAJDExt7pLfPwJgUHl6kwEDBgwYMGDg/QHgexfFhaQfbXqvOwAAAABJRU5ErkJggg==',
  // #a855f7
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OsQ0AMAjAMJ7sj3zISE9gYGplS9kTATDIU73JgAEDBgwYMPD+APC9C9FJ8x8SZsJMAAAAAElFTkSuQmCC',
  // #f97316
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OsQ0AMAjAMK7oo1zPRE9gYGplS9kTATCoPL3JgAEDBgwYMPD+APC9C3R/gR9/nmm4AAAAAElFTkSuQmCC',
  // #06b6d4
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMUlEQVR42u3OMQ0AMAgAQab6V4MS/FAJDExt7pLfPwJgcLJ6kwEDBgwYMGDg/QHgexexAI8fFulqwwAAAABJRU5ErkJggg==',
  // #ec4899
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OMQ0AMAgAQeTVIh7xQCUwMLW5S37/CIBBnexNBgwYMGDAgIH3B4DvXd1jzB+uTRnHAAAAAElFTkSuQmCC',
]

/**
 * The 8 PNG files of `images` `sequence`, in order: the square of `FAKE_PNG` in 8 colors. The first one is `FAKE_PNG`.
 */
export const FAKE_PNGS: readonly Uint8Array[] = [
  FAKE_PNG,
  ...FAKE_PNGS_BASE64.slice(1).map((base64) => new Uint8Array(Buffer.from(base64, 'base64'))),
]

/**
 * The hash of each file of `FAKE_PNGS`, at the same index.
 */
export const FAKE_PNG_HASHES: readonly string[] = FAKE_PNGS.map(hashOf)
