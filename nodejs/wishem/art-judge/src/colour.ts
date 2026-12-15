export type Rgb = readonly [number, number, number]
export interface Lab {
  L: number
  a: number
  b: number
}

const HEX = /^#[0-9a-fA-F]{6}$/

export const isHexColour = (value: unknown): value is string => typeof value === 'string' && HEX.test(value)

export const hexToRgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]

const hexDigits = (v: number) => v.toString(16).padStart(2, '0')

const linearOf = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

// One entry for each channel level of an image.
const HEX_BY_LEVEL = Array.from({ length: 256 }, (_, v) => hexDigits(v))
const LINEAR_BY_LEVEL = Array.from({ length: 256 }, (_, v) => linearOf(v))

const hexOf = (v: number) => HEX_BY_LEVEL[v] ?? hexDigits(v)
const linear = (v: number) => LINEAR_BY_LEVEL[v] ?? linearOf(v)

export const rgbToHex = ([r, g, b]: Rgb): string => `#${hexOf(r)}${hexOf(g)}${hexOf(b)}`

// Colours of an image repeat. The cache holds the results of whole-number channels from 0 to 255.
const CACHE_LIMIT = 1 << 16
const cache = new Map<number, Lab>()

/**
 * Converts sRGB (0 to 255) to OKLab (Björn Ottosson). `L` runs from 0 to 1.
 */
export const oklab = (rgb: Rgb): Lab => {
  if (!rgb.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) {
    return compute(rgb)
  }
  const key = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]
  const known = cache.get(key)
  if (known !== undefined) {
    return known
  }
  if (cache.size >= CACHE_LIMIT) {
    cache.clear()
  }
  const lab = compute(rgb)
  cache.set(key, lab)
  return lab
}

const compute = ([r, g, b]: Rgb): Lab => {
  const lr = linear(r)
  const lg = linear(g)
  const lb = linear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

export const labDistance = (x: Lab, y: Lab): number => Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b)

export const oklabDistance = (x: Rgb, y: Rgb): number => labDistance(oklab(x), oklab(y))
