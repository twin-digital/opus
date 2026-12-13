import { convertIndexedToRgb, decode, encode, type DecodedPng } from 'fast-png'

export interface PngImage {
  readonly width: number
  readonly height: number
  /**
   * RGBA, 8 bits for each channel, rows from the top.
   */
  readonly data: Uint8Array
}

const fromPalette = (decoded: DecodedPng): Uint8Array => {
  const rgb = convertIndexedToRgb(decoded)
  const step = decoded.palette?.[0]?.length ?? 3
  const out = new Uint8Array(decoded.width * decoded.height * 4)
  for (let pixel = 0; pixel < decoded.width * decoded.height; pixel += 1) {
    const at = pixel * step
    out.set([rgb[at], rgb[at + 1], rgb[at + 2], step === 4 ? rgb[at + 3] : 255], pixel * 4)
  }
  return out
}

const fromSamples = (decoded: DecodedPng): Uint8Array => {
  const { width, height, depth, channels, data, transparency } = decoded
  const rowBytes = Math.ceil((width * channels * depth) / 8)
  // Samples of less than 8 bits are packed, and each row starts on a byte boundary.
  const sample = (x: number, y: number, channel: number): number => {
    if (depth >= 8) {
      return data[(y * width + x) * channels + channel]
    }
    const bit = x * depth
    return (data[y * rowBytes + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
  }
  const to8 = (value: number): number => (depth === 16 ? value >> 8 : Math.round((value * 255) / ((1 << depth) - 1)))
  const colors = channels < 3 ? 1 : 3
  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = Array.from({ length: colors }, (_, channel) => sample(x, y, channel))
      const keyed = transparency?.length === colors && color.every((value, channel) => value === transparency[channel])
      const alpha =
        channels === 2 || channels === 4 ? to8(sample(x, y, channels - 1))
        : keyed ? 0
        : 255
      const [red, green = red, blue = red] = color.map(to8)
      out.set([red, green, blue, alpha], (y * width + x) * 4)
    }
  }
  return out
}

/**
 * The PNG pictures of the context of a stage. `decode` throws `The picture is not a PNG file.` for other bytes.
 */
export const png = {
  decode: (bytes: Uint8Array): PngImage => {
    let decoded: DecodedPng
    try {
      decoded = decode(bytes)
    } catch {
      throw new Error('The picture is not a PNG file.')
    }
    const { width, height, palette } = decoded
    return { width, height, data: palette === undefined ? fromSamples(decoded) : fromPalette(decoded) }
  },
  encode: ({ width, height, data }: PngImage): Uint8Array => encode({ width, height, data, depth: 8, channels: 4 }),
}
