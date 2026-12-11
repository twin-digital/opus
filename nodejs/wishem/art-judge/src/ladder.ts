import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { hexToRgb, oklab } from './colour.js'
import type { Lab, Rgb } from './colour.js'
import type { Brief, Light, Slot } from './inputs.js'
import type { Image } from './png.js'
import { writePng } from './png.js'

export interface Ladder {
  levels: { level: number; rating: number; images: Map<string, Image> }[]
}

export const LADDER_RATINGS = [2000, 1750, 1500, 1250, 1000] as const

const SHIFT = 0.08
const NOISE_SHARE = 0.05
const STAR_DENSITY = 1 / 200

// A seeded random number generator (mulberry32).
const random = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// FNV-1a hash of a text, as a seed.
const seedOf = (text: string): number => {
  let hash = 2166136261
  for (const char of text) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0
  }
  return hash
}

// The direction towards the light, as a unit vector (x to the right, y down).
const TOWARDS: Record<Light, readonly [number, number]> = {
  right: [1, 0],
  'bottom-right': [Math.SQRT1_2, Math.SQRT1_2],
  bottom: [0, 1],
  'bottom-left': [-Math.SQRT1_2, Math.SQRT1_2],
  left: [-1, 0],
  'top-left': [-Math.SQRT1_2, -Math.SQRT1_2],
  top: [0, -1],
  'top-right': [Math.SQRT1_2, -Math.SQRT1_2],
}

const blank = (width: number, height: number): Image => ({ width, height, data: new Uint8Array(width * height * 4) })

const setPixel = (image: Image, x: number, y: number, rgb: Rgb, alpha = 255) => {
  image.data.set([...rgb, alpha], (y * image.width + x) * 4)
}

const hue = (rgb: Rgb): number => {
  const { a, b } = oklab(rgb)
  return Math.atan2(b, a)
}

const hueDistance = (x: number, y: number): number => {
  const d = Math.abs(x - y) % (2 * Math.PI)
  return Math.min(d, 2 * Math.PI - d)
}

interface Palette {
  darkest: Rgb
  lightest: Rgb
  colours: Rgb[]
}

const paletteOf = (brief: Brief): Palette => {
  const colours = brief.palette.map(hexToRgb)
  const sorted = [...colours].sort((x, y) => oklab(x).L - oklab(y).L)
  return { darkest: sorted[0], lightest: sorted[sorted.length - 1], colours: sorted }
}

// 3 shades (dark, mid, light) of the palette colours nearest in hue to a seeded base colour.
const shadesOf = (palette: Palette, next: () => number): [Rgb, Rgb, Rgb] => {
  const inner = palette.colours.length > 4 ? palette.colours.slice(1, -1) : palette.colours
  const base = hue(inner[Math.floor(next() * inner.length)])
  const near = [...inner].sort((x, y) => hueDistance(hue(x), base) - hueDistance(hue(y), base)).slice(0, 3)
  near.sort((x, y) => oklab(x).L - oklab(y).L)
  const at = (index: number) => near[Math.min(index, near.length - 1)]
  return [at(0), at(1), at(2)]
}

const boundaryOf = (image: Image): boolean[] => {
  const { width, height, data } = image
  const empty = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height || data[(y * width + x) * 4 + 3] === 0
  const result = new Array<boolean>(width * height).fill(false)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      result[y * width + x] =
        data[(y * width + x) * 4 + 3] !== 0 &&
        (empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1))
    }
  }
  return result
}

// A symmetric shape: a filled ellipse and 2 to 4 mirrored rectangles that reach the centre line.
const shapeOf = (width: number, height: number, next: () => number): boolean[] => {
  const margin = Math.min(width, height) >= 6 ? 1 : 0
  const inside = new Array<boolean>(width * height).fill(false)
  const cx = (width - 1) / 2
  const cy = (height - 1) / 2
  const rx = Math.max(0.5, (width - 2 * margin) / 2 - 0.25 - next() * (width / 8))
  const ry = Math.max(0.5, (height - 2 * margin) / 2 - 0.25 - next() * (height / 8))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) {
        inside[y * width + x] = true
      }
    }
  }
  const half = Math.ceil(width / 2) - 1
  const rectangles = 2 + Math.floor(next() * 3)
  for (let n = 0; n < rectangles; n++) {
    const x0 = margin + Math.floor(next() * Math.max(1, half - margin + 1))
    const h = 1 + Math.floor(next() * Math.max(1, (height - 2 * margin) / 2))
    const y0 = margin + Math.floor(next() * Math.max(1, height - 2 * margin - h + 1))
    for (let y = y0; y < Math.min(height - margin, y0 + h); y++) {
      for (let x = x0; x <= half; x++) {
        inside[y * width + x] = true
        inside[y * width + (width - 1 - x)] = true
      }
    }
  }
  return inside
}

const spriteOf = (slot: Slot, brief: Brief, palette: Palette): Image => {
  const next = random(seedOf(`${slot.name}:${slot.width}x${slot.height}`))
  const { width, height } = slot
  const image = blank(width, height)
  const shades = shadesOf(palette, next)
  const inside = shapeOf(width, height, next)
  const [lx, ly] = TOWARDS[brief.light]
  const extent = Math.max(1, Math.hypot(width, height) / 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside[y * width + x]) {
        continue
      }
      const t = (((x - (width - 1) / 2) * lx + (y - (height - 1) / 2) * ly) / extent) * 2
      setPixel(
        image,
        x,
        y,
        t > 0.3 ? shades[2]
        : t < -0.3 ? shades[0]
        : shades[1],
      )
    }
  }
  if (brief.outline.rule === 'required') {
    boundaryOf(image).forEach((edge, index) => {
      if (edge) {
        setPixel(image, index % width, Math.floor(index / width), palette.darkest)
      }
    })
  }
  return image
}

const backgroundOf = (slot: Slot, palette: Palette): Image => {
  const next = random(seedOf(`${slot.name}:${slot.width}x${slot.height}`))
  const { width, height } = slot
  const image = blank(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      setPixel(image, x, y, palette.darkest)
    }
  }
  const star = new Set<number>()
  const count = Math.floor(width * height * STAR_DENSITY)
  for (let n = 0; n < count; n++) {
    const x = Math.floor(next() * width)
    const y = Math.floor(next() * height)
    const near = [0, 1, -1].flatMap((dx) => [0, 1, -1].map((dy) => (y + dy) * width + x + dx))
    if (!near.some((index) => star.has(index))) {
      star.add(y * width + x)
      setPixel(image, x, y, palette.lightest)
    }
  }
  return image
}

const clamp8 = (v: number) => Math.min(255, Math.max(0, Math.round(v)))

const gamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

// The inverse of `oklab` (Björn Ottosson), clamped to sRGB.
const fromOklab = ({ L, a, b }: Lab): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    clamp8(255 * gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    clamp8(255 * gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    clamp8(255 * gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ]
}

const mapImage = (image: Image, change: (x: number, y: number, i: number, out: Uint8Array) => void): Image => {
  const data = new Uint8Array(image.data)
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      change(x, y, (y * image.width + x) * 4, data)
    }
  }
  return { width: image.width, height: image.height, data }
}

// Level 1: each colour moves 0.08 in OKLab a and b.
const breakPalette = (image: Image): Image =>
  mapImage(image, (_x, _y, i, out) => {
    if (out[i + 3] === 0) {
      return
    }
    const { L, a, b } = oklab([out[i] ?? 0, out[i + 1] ?? 0, out[i + 2] ?? 0])
    out.set(fromOklab({ L, a: a + SHIFT, b: b + SHIFT }), i)
  })

// Level 2: 5 % of the opaque pixels get a random colour of the image.
const addNoise = (image: Image, next: () => number): Image => {
  const colours: Rgb[] = []
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] !== 0) {
      colours.push([image.data[i] ?? 0, image.data[i + 1] ?? 0, image.data[i + 2] ?? 0])
    }
  }
  return mapImage(image, (_x, _y, i, out) => {
    if (out[i + 3] !== 0 && next() < NOISE_SHARE) {
      out.set(colours[Math.floor(next() * colours.length)], i)
    }
  })
}

// Level 3: downscale by 2 with a box mean, upscale by 2 bilinear, alpha included.
const blur = (image: Image): Image => {
  const { width, height, data } = image
  const lw = Math.max(1, Math.ceil(width / 2))
  const lh = Math.max(1, Math.ceil(height / 2))
  const low = new Float64Array(lw * lh * 4)
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) {
      let count = 0
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const sx = x * 2 + dx
          const sy = y * 2 + dy
          if (sx < width && sy < height) {
            count++
            for (let c = 0; c < 4; c++) {
              low[(y * lw + x) * 4 + c] += data[(sy * width + sx) * 4 + c] ?? 0
            }
          }
        }
      }
      for (let c = 0; c < 4; c++) {
        low[(y * lw + x) * 4 + c] /= count
      }
    }
  }
  const at = (x: number, y: number, c: number) =>
    low[(Math.min(lh - 1, Math.max(0, y)) * lw + Math.min(lw - 1, Math.max(0, x))) * 4 + c] ?? 0
  const result = blank(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fx = (x + 0.5) / 2 - 0.5
      const fy = (y + 0.5) / 2 - 0.5
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const tx = fx - x0
      const ty = fy - y0
      for (let c = 0; c < 4; c++) {
        const top = at(x0, y0, c) * (1 - tx) + at(x0 + 1, y0, c) * tx
        const bottom = at(x0, y0 + 1, c) * (1 - tx) + at(x0 + 1, y0 + 1, c) * tx
        result.data[(y * width + x) * 4 + c] = clamp8(top * (1 - ty) + bottom * ty)
      }
    }
  }
  return result
}

// Level 4: the boundary pixels become transparent, and the image is mirrored in both axes.
const removeOutlineAndFlip = (image: Image, keep: boolean): Image => {
  const { width, height } = image
  const edge = keep ? new Array<boolean>(width * height).fill(false) : boundaryOf(image)
  const result = blank(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!edge[y * width + x]) {
        const from = (y * width + x) * 4
        result.data.set(image.data.subarray(from, from + 4), ((height - 1 - y) * width + (width - 1 - x)) * 4)
      }
    }
  }
  return result
}

/**
 * Makes the anchor ladder of 5 sets from the brief and the manifest. Level 0 is a good set of symmetric shapes in
 * palette colours. Each level adds one damage to the level before: a broken palette, noise, blur and resample,
 * then a removed outline and a flipped light. The ratings are 2000, 1750, 1500, 1250, and 1000.
 */
export const generateLadder = (brief: Brief, slots: readonly Slot[]): Ladder => {
  const palette = paletteOf(brief)
  const isBackground = (slot: Slot) => slot.name === brief.background
  const apply = (previous: Map<string, Image>, change: (image: Image, slot: Slot) => Image) =>
    new Map(slots.map((slot) => [slot.name, change(previous.get(slot.name) as Image, slot)] as const))

  const level0 = new Map(
    slots.map(
      (slot) => [slot.name, isBackground(slot) ? backgroundOf(slot, palette) : spriteOf(slot, brief, palette)] as const,
    ),
  )
  const level1 = apply(level0, (image) => breakPalette(image))
  const level2 = apply(level1, (image, slot) => addNoise(image, random(seedOf(`noise:${slot.name}`))))
  const level3 = apply(level2, (image) => blur(image))
  const level4 = apply(level3, (image, slot) => removeOutlineAndFlip(image, isBackground(slot)))
  return {
    levels: [level0, level1, level2, level3, level4].map((images, level) => ({
      level,
      rating: LADDER_RATINGS[level],
      images,
    })),
  }
}

/**
 * Writes `level-0/` to `level-4/` in the folder, one PNG file for each slot.
 */
export const writeLadder = async (folder: string, ladder: Ladder): Promise<void> => {
  for (const { level, images } of ladder.levels) {
    const dir = join(folder, `level-${level}`)
    await mkdir(dir, { recursive: true })
    for (const [name, image] of images) {
      await writeFile(join(dir, `${name}.png`), writePng(image))
    }
  }
}
