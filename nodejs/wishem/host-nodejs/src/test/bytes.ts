import { createHash } from 'node:crypto'

const fromBase64 = (text: string) => new Uint8Array(Buffer.from(text, 'base64'))

/**
 * A PNG of 2 by 2 pixels (75 bytes).
 */
export const RING = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
)
export const RING_HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

/**
 * A PNG of 3 by 1 pixels (70 bytes).
 */
export const RING2 = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
)
export const RING2_HASH = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

export const sha256 = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`

const u16be = (value: number) => [(value >> 8) & 255, value & 255]
const u16le = (value: number) => [value & 255, (value >> 8) & 255]
const u24le = (value: number) => [value & 255, (value >> 8) & 255, (value >> 16) & 255]
const ascii = (text: string) => [...Buffer.from(text, 'latin1')]

/**
 * A JPEG header with a size and an optional EXIF orientation.
 */
export const jpeg = (width: number, height: number, orientation?: number): Uint8Array => {
  const exif =
    orientation === undefined ?
      []
    : (() => {
        const body = [
          ...ascii('Exif'),
          0,
          0,
          ...ascii('MM'),
          ...u16be(42),
          0,
          0,
          0,
          8,
          ...u16be(1),
          ...u16be(274),
          ...u16be(3),
          0,
          0,
          0,
          1,
          ...u16be(orientation),
          0,
          0,
          0,
          0,
          0,
          0,
        ]
        return [0xff, 0xe1, ...u16be(body.length + 2), ...body]
      })()
  const app0 = [0xff, 0xe0, ...u16be(16), ...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]
  const frame = [0xff, 0xc0, ...u16be(17), 8, ...u16be(height), ...u16be(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
  return new Uint8Array([0xff, 0xd8, ...(exif.length === 0 ? app0 : exif), ...frame, 0xff, 0xd9])
}

export const gif = (width: number, height: number): Uint8Array =>
  new Uint8Array([...ascii('GIF89a'), ...u16le(width), ...u16le(height), 0, 0, 0, 0x3b])

/**
 * An extended WebP header (VP8X).
 */
export const webp = (width: number, height: number): Uint8Array =>
  new Uint8Array([
    ...ascii('RIFF'),
    22,
    0,
    0,
    0,
    ...ascii('WEBPVP8X'),
    10,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...u24le(width - 1),
    ...u24le(height - 1),
  ])

export const SVG_SIZED = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20"><rect width="30" height="20"/></svg>',
)
export const SVG_NO_SIZE = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="30" height="20"/></svg>',
)

/**
 * A BMP header whose width is 0.
 */
export const BMP_WIDTH_0: Uint8Array = (() => {
  const bytes = new Uint8Array(54)
  bytes.set(ascii('BM'))
  bytes.set(u16le(40), 14)
  bytes.set(u16le(5), 22)
  return bytes
})()

/**
 * Bytes that `imageSize` finds as `tga` (width 4, height 4).
 */
export const TGA_BYTES: Uint8Array = (() => {
  const bytes = new Uint8Array(32).fill(7)
  bytes.set([0, 0], 0)
  bytes.set([0, 0], 4)
  bytes.set(u16le(4), 12)
  bytes.set(u16le(4), 14)
  return bytes
})()
