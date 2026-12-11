import { oklabDistance, rgbToHex } from '../colour.js'
import type { Rgb } from '../colour.js'
import type { Brief, Slot } from '../inputs.js'
import type { Image } from '../png.js'

export interface PaletteMeasure {
  share: number | null
  offPalette: number | null
  pass: boolean
}
export interface GridMeasure {
  halfAlpha: number | null
  blend: number | null
  pass: boolean
}
export interface SizeMeasure {
  width: number | null
  height: number | null
  expected: { width: number; height: number }
  pass: boolean
}

const BLEND_RATIO = 1.05
const BLEND_MIN_DISTANCE = 0.02

/**
 * Share of opaque pixels with a palette colour, and the count of distinct other colours.
 * A `null` image is a missing slot: it passes, because only the size floor fails it.
 */
export const paletteMeasure = (
  image: Image | null,
  _slot: Slot,
  brief: Brief,
  paletteShare: number,
): PaletteMeasure => {
  if (image === null) {
    return { share: null, offPalette: null, pass: true }
  }
  const palette = new Set(brief.palette)
  const others = new Set<string>()
  let opaque = 0
  let inPalette = 0
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] !== 255) {
      continue
    }
    opaque++
    const colour = rgbToHex([image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0])
    if (palette.has(colour)) {
      inPalette++
    } else {
      others.add(colour)
    }
  }
  const share = opaque === 0 ? 1 : inPalette / opaque
  return { share, offPalette: others.size, pass: share >= paletteShare }
}

/**
 * Counts half-transparent pixels and blended pixels. A slot in `permit` passes for that count.
 */
export const gridMeasure = (image: Image | null, slot: Slot, brief: Brief): GridMeasure => {
  if (image === null) {
    return { halfAlpha: null, blend: null, pass: true }
  }
  const palette = new Set(brief.palette)
  const { width, height, data } = image
  const opaqueRgb = (x: number, y: number): Rgb | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return null
    }
    const i = (y * width + x) * 4
    return data[i + 3] === 255 ? [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0] : null
  }
  const between = (c: Rgb, a: Rgb | null, b: Rgb | null) => {
    if (a === null || b === null) {
      return false
    }
    const ac = oklabDistance(a, c)
    const cb = oklabDistance(c, b)
    return ac + cb <= BLEND_RATIO * oklabDistance(a, b) && ac > BLEND_MIN_DISTANCE && cb > BLEND_MIN_DISTANCE
  }
  let halfAlpha = 0
  let blend = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3]
      if (alpha !== 0 && alpha !== 255) {
        halfAlpha++
        continue
      }
      const c = opaqueRgb(x, y)
      if (c === null || palette.has(rgbToHex(c))) {
        continue
      }
      if (
        between(c, opaqueRgb(x - 1, y), opaqueRgb(x + 1, y)) ||
        between(c, opaqueRgb(x, y - 1), opaqueRgb(x, y + 1))
      ) {
        blend++
      }
    }
  }
  const pass =
    (halfAlpha === 0 || (brief.permit?.halfAlpha?.includes(slot.name) ?? false)) &&
    (blend === 0 || (brief.permit?.blend?.includes(slot.name) ?? false))
  return { halfAlpha, blend, pass }
}

/**
 * Passes when the image has the size of the slot. A `null` image fails.
 */
export const sizeMeasure = (image: Image | null, slot: Slot, _brief: Brief): SizeMeasure => ({
  width: image?.width ?? null,
  height: image?.height ?? null,
  expected: { width: slot.width, height: slot.height },
  pass: image !== null && image.width === slot.width && image.height === slot.height,
})
