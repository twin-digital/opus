import type { Image } from '@thrashplay/wishem-art-judge'

/**
 * The share of the largest shape that another shape must pass to count as a second shape.
 */
export const SHAPE_SHARE = 0.1

/**
 * The pixel counts of the shapes of a picture, largest first. A shape is a 4-connected set of pixels with an alpha above
 * 0 (two pixels that touch only at a corner are two shapes).
 */
export const shapeSizes = ({ width, height, data }: Image): number[] => {
  const seen = new Uint8Array(width * height)
  const sizes: number[] = []
  const filled = (at: number) => data[at * 4 + 3] > 0
  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] === 1 || !filled(start)) {
      continue
    }
    let size = 0
    const stack = [start]
    seen[start] = 1
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      size += 1
      const x = at % width
      const next = [
        x > 0 ? at - 1 : -1,
        x < width - 1 ? at + 1 : -1,
        at >= width ? at - width : -1,
        at < width * (height - 1) ? at + width : -1,
      ]
      for (const near of next) {
        if (near >= 0 && seen[near] === 0 && filled(near)) {
          seen[near] = 1
          stack.push(near)
        }
      }
    }
    sizes.push(size)
  }
  return sizes.sort((a, b) => b - a)
}

/**
 * Whether a picture is one shape: fewer than 2 shapes have a size above 10% of the largest shape. A transparent picture
 * is one shape.
 */
export const hasOneShape = (picture: Image): boolean => {
  const sizes = shapeSizes(picture)
  return sizes.length < 2 || sizes[1] <= sizes[0] * SHAPE_SHARE
}
