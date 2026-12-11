import { describe, expect, it } from 'vitest'
import { gridImage, solidImage, upscale } from '../test-images.js'
import { sameScale, scaleOf } from './scale.js'

const colours = { a: '#000000', b: '#ffffff' }
const eight = gridImage(
  ['abababab', 'babababa', 'abababab', 'babababa', 'abababab', 'babababa', 'abababab', 'babababa'],
  colours,
)

describe('scaleOf', () => {
  it('gives 1 for an image with no block', () => {
    expect(scaleOf(eight, 1)).toBe(1)
  })

  it('gives 2 for an image of 8 by 8 resized to 16 by 16', () => {
    expect(scaleOf(upscale(eight, 2), 1)).toBe(2)
  })

  it('gives the largest block size when more than one fits', () => {
    expect(scaleOf(upscale(eight, 4), 1)).toBe(4)
  })

  it('does not find 3 on a 16 by 16 image', () => {
    expect(scaleOf(upscale(eight, 2), 3)).toBe(2)
    const three = upscale(gridImage(['abab', 'baba', 'abab', 'baba'], colours), 3)
    expect(scaleOf(three, 3)).toBe(3)
    expect(scaleOf(solidImage(16, 16, '#000000'), 3)).toBe(2)
  })

  it('does not count a block size above the brief pixel scale for one opaque colour', () => {
    expect(scaleOf(solidImage(16, 16, '#000000'), 1)).toBe(1)
    expect(scaleOf(solidImage(16, 16, '#000000'), 2)).toBe(2)
  })

  it('does not count a block size above the brief pixel scale for an image below 4 times the block', () => {
    const small = upscale(gridImage(['ab', 'ba'], colours), 2)
    expect(scaleOf(small, 1)).toBe(1)
    expect(scaleOf(small, 2)).toBe(2)
  })

  it('gives 1 for a 2 by 8 sprite of one colour with the brief pixel scale 1', () => {
    expect(scaleOf(solidImage(2, 8, '#000000'), 1)).toBe(1)
  })

  it('gives 1 for a 2 by 8 sprite whose pixels are all outline', () => {
    expect(scaleOf(solidImage(2, 8, '#1a1c2c'), 1)).toBe(1)
  })
})

describe('sameScale', () => {
  it('gives 8 of 9 when one image has the scale 2', () => {
    expect(sameScale([1, 1, 1, 1, 1, 1, 1, 1, 2], 1)).toBeCloseTo(8 / 9, 10)
  })

  it('ignores a missing image', () => {
    expect(sameScale([1, null, 2], 1)).toBe(0.5)
    expect(sameScale([null], 1)).toBe(0)
  })
})
