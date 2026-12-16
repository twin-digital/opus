import type { Image } from '../png.js'

const MAX_BLOCK = 8
const MIN_BLOCKS = 4

const constantBlocks = ({ width, height, data }: Image, k: number): boolean => {
  for (let y = 0; y < height; y += k) {
    for (let x = 0; x < width; x += k) {
      const first = (y * width + x) * 4
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          const i = ((y + dy) * width + x + dx) * 4
          for (let c = 0; c < 4; c++) {
            if (data[i + c] !== data[first + c]) {
              return false
            }
          }
        }
      }
    }
  }
  return true
}

const hasTwoOpaqueColours = ({ data }: Image): boolean => {
  let first: number | undefined
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) {
      const colour = ((data[i] ?? 0) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0)
      first ??= colour
      if (colour !== first) {
        return true
      }
    }
  }
  return false
}

/**
 * Finds the largest block size from 1 to 8 on which the image is constant.
 * A block size above `pixelScale` needs 2 opaque colours and 4 blocks on each side.
 */
export const scaleOf = (image: Image, pixelScale: number): number => {
  const rich = hasTwoOpaqueColours(image)
  for (let k = MAX_BLOCK; k > 1; k--) {
    if (image.width % k !== 0 || image.height % k !== 0) {
      continue
    }
    if (k > pixelScale && (!rich || image.width < MIN_BLOCKS * k || image.height < MIN_BLOCKS * k)) {
      continue
    }
    if (constantBlocks(image, k)) {
      return k
    }
  }
  return 1
}

/**
 * Share of present images whose scale is the pixel scale of the brief.
 */
export const sameScale = (scales: readonly (number | null)[], pixelScale: number): number => {
  const present = scales.filter((s) => s !== null)
  return present.length === 0 ? 0 : present.filter((s) => s === pixelScale).length / present.length
}
