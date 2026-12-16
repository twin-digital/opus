import { hexToRgb } from './colour.js'
import type { Image } from './png.js'

/**
 * Makes an RGBA image from rows of colour letters. `.` is a transparent pixel.
 * A colour is `#rrggbb` (opaque) or `#rrggbbaa`.
 */
export const gridImage = (rows: readonly string[], colours: Record<string, string>): Image => {
  const width = rows[0]?.length ?? 0
  if (rows.some((row) => row.length !== width)) {
    throw new Error('rows differ in length')
  }
  const data = new Uint8Array(width * rows.length * 4)
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const letter = row[x] ?? '.'
      if (letter === '.') {
        continue
      }
      const colour = colours[letter] as string | undefined
      if (colour === undefined) {
        throw new Error(`no colour for ${letter}`)
      }
      const alpha = colour.length === 9 ? Number.parseInt(colour.slice(7, 9), 16) : 255
      data.set([...hexToRgb(colour.slice(0, 7)), alpha], (y * width + x) * 4)
    }
  })
  return { width, height: rows.length, data }
}

/**
 * Makes an opaque image of one colour.
 */
export const solidImage = (width: number, height: number, colour: string): Image => {
  const data = new Uint8Array(width * height * 4)
  const rgb = hexToRgb(colour)
  for (let i = 0; i < width * height; i++) {
    data.set([...rgb, 255], i * 4)
  }
  return { width, height, data }
}

/**
 * Upscales an image by a whole factor with nearest neighbour.
 */
export const upscale = (image: Image, factor: number): Image => {
  const width = image.width * factor
  const height = image.height * factor
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (Math.floor(y / factor) * image.width + Math.floor(x / factor)) * 4
      data.set(image.data.subarray(from, from + 4), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}
