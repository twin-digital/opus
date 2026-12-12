import { audioMediaTypeOf, normalizeMediaType } from '@thrashplay/wishem-core'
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

const SIGNATURES: Record<string, number[]> = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpg: [0xff, 0xd8, 0xff],
}

const hasSignature = (type: string, data: Uint8Array) =>
  (SIGNATURES[type] ?? []).every((byte, index) => data[index] === byte)

const OCTET_STREAM = 'application/octet-stream'

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0

const withSize = (mediaType: string, size: number, width: unknown, height: unknown): ByteEntry =>
  isPositiveInteger(width) && isPositiveInteger(height) ? { mediaType, size, width, height } : { mediaType, size }

/**
 * Finds the entry of bytes. A media type of a PNG, JPEG, GIF, WebP, or SVG image, or of an OGG, MP3, or WAV file, comes
 * only from the bytes. Other bytes get the media type of the writer, then of the extension, then `application/octet-stream`.
 */
export const describeBytes = (data: Uint8Array, hint: { mediaType?: string; extension?: string } = {}): ByteEntry => {
  const size = data.length
  try {
    const found = imageSize(data)
    const mediaType = found.type === undefined ? undefined : IMAGE_TYPES[found.type]
    if (found.type !== undefined && mediaType !== undefined && hasSignature(found.type, data)) {
      return withSize(mediaType, size, found.width, found.height)
    }
  } catch {
    // the bytes are not an image that the library reads
  }

  const audio = audioMediaTypeOf(data.subarray(0, 12))
  if (audio !== undefined) {
    return { mediaType: audio, size }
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
