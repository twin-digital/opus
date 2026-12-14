// The waits: none.
import { describe, expect, it } from 'vitest'
import { labelStep, PIXEL_VIEW_LIMIT, pixelLabels, pixelZoom } from './pixel-view.js'

describe('PIXEL_VIEW_LIMIT', () => {
  it('is 64 pixels', () => {
    expect(PIXEL_VIEW_LIMIT).toBe(64)
  })
})

describe('pixelZoom', () => {
  it.each([
    ['a small image stops at 32', 2, 2, 400, 32],
    ['a 48 by 48 image', 48, 48, 400, 8],
    ['a tall image keeps the height at 512 or less', 4, 64, 400, 8],
    ['a narrow area gives the minimum 4', 64, 8, 200, 4],
    ['a width of 1', 1, 1, 400, 32],
    ['a width of 64 that fits exactly', 64, 64, 256, 4],
    ['an area of 0', 48, 48, 0, 4],
    ['the integer below', 3, 1, 62, 20],
  ])('%s', (_name, width, height, areaWidth, zoom) => {
    expect(pixelZoom(width, height, areaWidth)).toBe(zoom)
  })
})

describe('labelStep', () => {
  it.each([
    [32, 1],
    [20, 1],
    [19, 4],
    [5, 4],
    [4, 8],
  ])('at zoom %i is %i', (zoom, step) => {
    expect(labelStep(zoom)).toBe(step)
  })
})

describe('pixelLabels', () => {
  const every8 = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 47]

  it.each([
    ['48 at zoom 8', 48, 8, every8],
    ['3 at zoom 32', 3, 32, [0, 1, 2]],
    ['1 at zoom 32', 1, 32, [0]],
    ['8 at zoom 32', 8, 32, [0, 1, 2, 3, 4, 5, 6, 7]],
    ['34 at zoom 4, with no 32', 34, 4, [0, 8, 16, 24, 33]],
    ['47 at zoom 5, with no 44', 47, 5, [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 46]],
    ['64 at zoom 4', 64, 4, [0, 8, 16, 24, 32, 40, 48, 56, 63]],
    ['6 at zoom 19, with no 4 at 19 pixels from the last', 6, 19, [0, 5]],
    ['3 at zoom 20, with 1 at 20 pixels from the last', 3, 20, [0, 1, 2]],
  ])('%s', (_name, count, zoom, labels) => {
    expect(pixelLabels(count, zoom)).toEqual(labels)
  })

  it('keeps the first index when the last index is near it (2 columns of a 2 by 48 image)', () => {
    expect(pixelLabels(2, pixelZoom(2, 48, 400))).toEqual([0, 1])
  })
})
