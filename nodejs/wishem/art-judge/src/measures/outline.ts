import { oklab, rgbToHex } from '../colour.js'
import type { Brief } from '../inputs.js'
import type { Image } from '../png.js'

export interface OutlineMeasure {
  coverage: number
  mode: string
  match: boolean
}

/**
 * Reads the boundary pixels: opaque pixels with a transparent or outside 4-neighbour.
 */
export const outlineMeasure = (
  { width, height, data }: Image,
  rule: Brief['outline'],
  thresholds: { outlineLightness: number; outlineCoverage: number },
): OutlineMeasure => {
  const transparent = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height || data[(y * width + x) * 4 + 3] === 0
  const counts = new Map<string, number>()
  let boundary = 0
  let covered = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] !== 255) {
        continue
      }
      if (!(transparent(x - 1, y) || transparent(x + 1, y) || transparent(x, y - 1) || transparent(x, y + 1))) {
        continue
      }
      const rgb = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0] as const
      const colour = rgbToHex(rgb)
      boundary++
      counts.set(colour, (counts.get(colour) ?? 0) + 1)
      if (oklab(rgb).L <= thresholds.outlineLightness || colour === rule.colour?.toLowerCase()) {
        covered++
      }
    }
  }
  const coverage = boundary === 0 ? 0 : covered / boundary
  const mode = modeOf(counts)
  return {
    coverage,
    mode,
    match: rule.rule === 'required' ? coverage >= thresholds.outlineCoverage : coverage < 0.5,
  }
}

const modeOf = (counts: ReadonlyMap<string, number>): string => {
  let best = ''
  let bestCount = 0
  for (const [colour, count] of counts) {
    if (count > bestCount || (count === bestCount && colour < best)) {
      best = colour
      bestCount = count
    }
  }
  return best
}

/**
 * Share of sprites whose mode is the most frequent mode (ties: the lower colour).
 */
export const sameColour = (modes: readonly string[]): number => {
  const counts = new Map<string, number>()
  for (const mode of modes) {
    if (mode !== '') {
      counts.set(mode, (counts.get(mode) ?? 0) + 1)
    }
  }
  const top = modeOf(counts)
  return modes.length === 0 ? 0 : (counts.get(top) ?? 0) / modes.length
}
