import { oklab } from '../colour.js'
import type { Light } from '../inputs.js'
import type { Image } from '../png.js'
import { round4 } from '../round.js'

export type LightMeasure = { angle: number; match: boolean } | 'flat'

const FLAT_BELOW = 0.25
const MAX_DIFFERENCE = 60

// 0 = right, 90 = down
const DIRECTION: Record<Light, number> = {
  right: 0,
  'bottom-right': 45,
  bottom: 90,
  'bottom-left': 135,
  left: 180,
  'top-left': 225,
  top: 270,
  'top-right': 315,
}

/**
 * Angle of the vector from the centre of the opaque pixels to their lightness-weighted centre.
 * A vector below 0.25 pixel, or a sprite with no light, gives `flat`. A sprite with no opaque pixel gives `null`.
 */
export const lightMeasure = ({ width, height, data }: Image, light: Light): LightMeasure | null => {
  let count = 0
  let cx = 0
  let cy = 0
  let weight = 0
  let wx = 0
  let wy = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] !== 255) {
        continue
      }
      const l = oklab([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]).L
      count++
      cx += x
      cy += y
      weight += l
      wx += l * x
      wy += l * y
    }
  }
  if (count === 0) {
    return null
  }
  if (weight === 0) {
    return 'flat'
  }
  const dx = wx / weight - cx / count
  const dy = wy / weight - cy / count
  if (Math.hypot(dx, dy) < FLAT_BELOW) {
    return 'flat'
  }
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
  const difference = Math.abs(angle - DIRECTION[light])
  return { angle: round4(angle), match: Math.min(difference, 360 - difference) <= MAX_DIFFERENCE }
}
