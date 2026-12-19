import type { Image } from '@thrashplay/wishem-art-judge'
import { describe, expect, it } from 'vitest'
import { hasOneShape, shapeSizes } from './one-shape.js'

const SIDE = 32

// A transparent picture with filled boxes: [x, y, width, height].
const picture = (boxes: readonly (readonly [number, number, number, number])[], side = SIDE): Image => {
  const data = new Uint8Array(side * side * 4)
  for (const [x, y, width, height] of boxes) {
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) {
        data.set([200, 40, 40, 255], (row * side + column) * 4)
      }
    }
  }
  return { width: side, height: side, data }
}

describe('shapeSizes', () => {
  it('counts the pixels of each 4-connected shape, largest first', () => {
    expect(shapeSizes(picture([[2, 2, 6, 6]]))).toEqual([36])
    expect(
      shapeSizes(
        picture([
          [0, 0, 4, 4],
          [10, 10, 2, 2],
        ]),
      ),
    ).toEqual([16, 4])
  })

  it('does not join two boxes that touch only at a corner', () => {
    expect(
      shapeSizes(
        picture([
          [0, 0, 3, 3],
          [3, 3, 3, 3],
        ]),
      ),
    ).toEqual([9, 9])
  })

  it('gives no shape for a transparent picture', () => {
    expect(shapeSizes(picture([]))).toEqual([])
  })
})

describe('hasOneShape', () => {
  it('accepts one blob', () => {
    expect(hasOneShape(picture([[8, 8, 14, 14]]))).toBe(true)
  })

  it('refuses a 2 by 2 grid of 4 blobs', () => {
    const boxes = [
      [2, 2, 8, 8],
      [20, 2, 8, 8],
      [2, 20, 8, 8],
      [20, 20, 8, 8],
    ] as const
    expect(hasOneShape(picture(boxes))).toBe(false)
  })

  it('accepts a blob with a speck under 10% of the blob', () => {
    expect(
      hasOneShape(
        picture([
          [4, 4, 16, 16],
          [28, 28, 2, 2],
        ]),
      ),
    ).toBe(true)
  })

  it('refuses a second shape above 10% of the largest', () => {
    expect(
      hasOneShape(
        picture([
          [4, 4, 16, 16],
          [26, 26, 6, 6],
        ]),
      ),
    ).toBe(false)
  })

  it('accepts a second shape of exactly 10% of the largest', () => {
    expect(
      hasOneShape(
        picture([
          [0, 0, 10, 10],
          [20, 20, 5, 2],
        ]),
      ),
    ).toBe(true)
  })

  it('accepts a transparent picture', () => {
    expect(hasOneShape(picture([]))).toBe(true)
  })
})
