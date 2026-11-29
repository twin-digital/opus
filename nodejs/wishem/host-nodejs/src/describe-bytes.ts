import { createHash } from 'node:crypto'

import { normalizeMediaType } from '@thrashplay/wishem-core'
import type { ByteEntry } from '@thrashplay/wishem-core'
import { imageSize } from 'image-size'
import { SVG } from 'image-size/types/svg'

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}

const IMAGE_MEDIA_TYPES = new Set(Object.values(IMAGE_TYPES))

const EXTENSION_TYPES: Record<string, string> = {
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
}

const OCTET_STREAM = 'application/octet-stream'

/** The content hash of bytes: `sha256-` and 64 lowercase hexadecimal digits. */
export const contentHash = (data: Uint8Array): string => `sha256-${createHash('sha256').update(data).digest('hex')}`

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0

const withSize = (mediaType: string, size: number, width: unknown, height: unknown): ByteEntry =>
  isPositiveInteger(width) && isPositiveInteger(height) ? { mediaType, size, width, height } : { mediaType, size }

/**
 * Finds the entry of bytes. A media type of a PNG, JPEG, GIF, WebP, or SVG image comes only from the bytes.
 * Other bytes get the media type of the writer, then of the extension, then `application/octet-stream`.
 */
export const describeBytes = (data: Uint8Array, hint: { mediaType?: string; extension?: string } = {}): ByteEntry => {
  const size = data.length
  try {
    const found = imageSize(data)
    const mediaType = found.type === undefined ? undefined : IMAGE_TYPES[found.type]
    if (mediaType !== undefined) {
      return withSize(mediaType, size, found.width, found.height)
    }
  } catch {
    // the bytes are not an image that the library reads
  }

  try {
    if (SVG.validate(data)) {
      return { mediaType: 'image/svg+xml', size }
    }
  } catch {
    // the bytes are not an SVG
  }

  const written = hint.mediaType === undefined ? undefined : normalizeMediaType(hint.mediaType)
  if (written !== undefined && !IMAGE_MEDIA_TYPES.has(written)) {
    return { mediaType: written, size }
  }

  const byExtension = hint.extension === undefined ? undefined : EXTENSION_TYPES[hint.extension.toLowerCase()]
  return { mediaType: byExtension ?? OCTET_STREAM, size }
}
