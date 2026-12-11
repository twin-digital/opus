import { convertIndexedToRgb, decode, encode } from 'fast-png'
import { InputError } from './errors.js'

/**
 * An RGBA 8-bit image.
 */
export interface Image {
  width: number
  height: number
  data: Uint8Array
}

const to8 = (value: number, depth: number) => (depth === 16 ? value >> 8 : value)

/**
 * Reads PNG bytes as an RGBA 8-bit image. Throws `InputError` with `not a PNG file` for other bytes.
 */
export const readPng = (bytes: Uint8Array): Image => {
  let decoded: ReturnType<typeof decode>
  try {
    decoded = decode(bytes)
  } catch {
    throw new InputError('not a PNG file')
  }
  const { width, height, depth, channels, data, palette } = decoded
  const count = width * height
  const out = new Uint8Array(count * 4)
  if (palette) {
    const rgb = convertIndexedToRgb(decoded)
    const step = palette[0]?.length ?? 3
    for (let i = 0; i < count; i++) {
      out[i * 4] = rgb[i * step] ?? 0
      out[i * 4 + 1] = rgb[i * step + 1] ?? 0
      out[i * 4 + 2] = rgb[i * step + 2] ?? 0
      out[i * 4 + 3] = step === 4 ? (rgb[i * step + 3] ?? 255) : 255
    }
    return { width, height, data: out }
  }
  if (depth < 8) {
    // Packed grey samples: rows start on a byte boundary.
    const rowBytes = Math.ceil((width * depth) / 8)
    const max = (1 << depth) - 1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const bit = x * depth
        const byte = data[y * rowBytes + (bit >> 3)] ?? 0
        const sample = (byte >> (8 - depth - (bit & 7))) & max
        const grey = Math.round((sample * 255) / max)
        out.set([grey, grey, grey, 255], (y * width + x) * 4)
      }
    }
    return { width, height, data: out }
  }
  for (let i = 0; i < count; i++) {
    const at = (c: number) => to8(data[i * channels + c] ?? 0, depth)
    if (channels === 1 || channels === 2) {
      const grey = at(0)
      out.set([grey, grey, grey, channels === 2 ? at(1) : 255], i * 4)
    } else {
      out.set([at(0), at(1), at(2), channels === 4 ? at(3) : 255], i * 4)
    }
  }
  return { width, height, data: out }
}

/**
 * Writes an RGBA 8-bit image as PNG bytes. The same image gives the same bytes.
 */
export const writePng = (image: Image): Uint8Array =>
  encode({ width: image.width, height: image.height, data: image.data, depth: 8, channels: 4 })
