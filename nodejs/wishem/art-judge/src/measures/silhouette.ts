import type { Image } from '../png.js'

export interface SilhouetteMeasure {
  fill: number
  holes: number
  isolated: number
  largestShare: number
  oneShape: boolean
}

const FOUR = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const
const EIGHT = [...FOUR, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

/**
 * Sizes of the connected areas of the pixels where `inside` is true, and the areas that touch the canvas edge.
 */
const areas = (
  width: number,
  height: number,
  inside: (x: number, y: number) => boolean,
  steps: readonly (readonly [number, number])[],
): { size: number; edge: boolean }[] => {
  const seen = new Uint8Array(width * height)
  const found: { size: number; edge: boolean }[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (seen[y * width + x] === 1 || !inside(x, y)) {
        continue
      }
      let size = 0
      let edge = false
      const stack: [number, number][] = [[x, y]]
      seen[y * width + x] = 1
      for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
        const [px, py] = at
        size++
        edge ||= px === 0 || py === 0 || px === width - 1 || py === height - 1
        for (const [dx, dy] of steps) {
          const nx = px + dx
          const ny = py + dy
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && seen[ny * width + nx] === 0 && inside(nx, ny)) {
            seen[ny * width + nx] = 1
            stack.push([nx, ny])
          }
        }
      }
      found.push({ size, edge })
    }
  }
  return found
}

/**
 * Reads the shape of the opaque pixels: fill, holes, isolated pixels, and the largest connected part.
 */
export const silhouetteMeasure = ({ width, height, data }: Image, largestShare: number): SilhouetteMeasure => {
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] === 255
  const transparent = (x: number, y: number) => data[(y * width + x) * 4 + 3] === 0
  let count = 0
  let isolated = 0
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!opaque(x, y)) {
        continue
      }
      count++
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      const alone = EIGHT.every(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return nx < 0 || ny < 0 || nx >= width || ny >= height || !opaque(nx, ny)
      })
      if (alone) {
        isolated++
      }
    }
  }
  if (count === 0) {
    return { fill: 0, holes: 0, isolated: 0, largestShare: 0, oneShape: false }
  }
  const holes = areas(width, height, transparent, FOUR).filter((area) => !area.edge).length
  const largest = Math.max(...areas(width, height, opaque, EIGHT).map((area) => area.size))
  const share = largest / count
  return {
    fill: count / ((maxX - minX + 1) * (maxY - minY + 1)),
    holes,
    isolated,
    largestShare: share,
    oneShape: share >= largestShare && isolated === 0,
  }
}
