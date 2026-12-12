import { rgbToHex } from '@thrashplay/wishem-art-judge'
import type { Image } from '@thrashplay/wishem-art-judge'
import type { Box } from './types.js'

/**
 * A fault in the request data or in a file. The message goes to the result as a failure.
 */
export class CheckFault extends Error {}

/**
 * The key of a pixel: `clear`, or its color. A pixel with an alpha that is not 255 has the suffix `@alpha`.
 * A clear pixel has one key, whatever its color bytes.
 */
export const keyAt = (image: Image, index: number): string => {
  const alpha = image.data[index * 4 + 3] ?? 0
  if (alpha === 0) {
    return 'clear'
  }
  const hex = rgbToHex([image.data[index * 4] ?? 0, image.data[index * 4 + 1] ?? 0, image.data[index * 4 + 2] ?? 0])
  return alpha === 255 ? hex : `${hex}@${alpha}`
}

export const isSolid = (image: Image, index: number): boolean => (image.data[index * 4 + 3] ?? 0) > 0

/**
 * The color of a solid pixel, or `clear` for a pixel with no alpha. The alpha is not part of the result.
 */
export const hexAt = (image: Image, index: number): string => keyAt(image, index).split('@')[0] ?? 'clear'

export const sameSize = (a: Image, b: Image): boolean => a.width === b.width && a.height === b.height

export const countSolid = (image: Image): number => {
  let count = 0
  for (let i = 0; i < image.width * image.height; i++) {
    if (isSolid(image, i)) {
      count++
    }
  }
  return count
}

/**
 * A mask (1 for a pixel in a box) of the size of the image.
 */
export const boxMask = (width: number, height: number, boxes: readonly Box[]): Uint8Array => {
  const mask = new Uint8Array(width * height)
  for (const box of boxes) {
    for (let y = Math.max(0, box.y); y < Math.min(height, box.y + box.h); y++) {
      for (let x = Math.max(0, box.x); x < Math.min(width, box.x + box.w); x++) {
        mask[y * width + x] = 1
      }
    }
  }
  return mask
}

/**
 * Grows a mask by `radius` pixels in each direction (a square).
 */
export const dilate = (mask: Uint8Array, width: number, height: number, radius: number): Uint8Array => {
  const out = new Uint8Array(mask.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] !== 1) {
        continue
      }
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
            out[ny * width + nx] = 1
          }
        }
      }
    }
  }
  return out
}

/**
 * The indexes of the pixels next to a pixel (8 neighbours) that are inside the image.
 */
export const neighbours = (width: number, height: number, index: number, diagonal: boolean): number[] => {
  const x = index % width
  const y = Math.floor(index / width)
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx === 0 && dy === 0) || (!diagonal && dx !== 0 && dy !== 0)) {
        continue
      }
      const nx = x + dx
      const ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
        out.push(ny * width + nx)
      }
    }
  }
  return out
}
