import { oklab } from '../colour.js'
import type { Image } from '../png.js'

export interface ContrastMeasure {
  contrast: number
  pass: boolean
}

/**
 * Mean OKLab lightness of the opaque pixels, or `null` with none.
 */
export const meanLightness = ({ data }: Image): number | null => {
  let sum = 0
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) {
      sum += oklab([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]).L
      count++
    }
  }
  return count === 0 ? null : sum / count
}

/**
 * Difference of the mean lightness of a sprite and of the background image.
 */
export const contrastMeasure = (sprite: Image, background: Image | null, threshold: number): ContrastMeasure | null => {
  if (background === null) {
    return null
  }
  const a = meanLightness(sprite)
  const b = meanLightness(background)
  if (a === null || b === null) {
    return null
  }
  const contrast = Math.abs(a - b)
  return { contrast, pass: contrast >= threshold }
}
