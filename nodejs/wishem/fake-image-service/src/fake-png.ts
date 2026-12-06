import { createHash } from 'node:crypto'

const BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR42u3OsQ0AMAjAMP7qdxzNSk9gYGplS9kTATA4Wb3JgAEDBgwYMPD+APC9CxYVsh+CsBnGAAAAAElFTkSuQmCC'

/**
 * The PNG that the service gives for each valid request: 32 by 32 pixels, RGBA, a transparent
 * background and an opaque square `#3b82f6` from pixel (8, 8) to pixel (23, 23).
 */
export const FAKE_PNG: Uint8Array = new Uint8Array(Buffer.from(BASE64, 'base64'))

/**
 * `sha256-` and the hexadecimal SHA-256 of `FAKE_PNG`.
 */
export const FAKE_PNG_HASH = `sha256-${createHash('sha256').update(FAKE_PNG).digest('hex')}`

/**
 * The size of `FAKE_PNG`. It does not follow the size of a request.
 */
export const FAKE_PNG_SIZE = { width: 32, height: 32 } as const

export const FAKE_PNG_BASE64 = BASE64
