import { describe, expect, it } from 'vitest'
import { solidImage } from '../test-images.js'
import { contrastMeasure } from './contrast.js'

describe('contrastMeasure', () => {
  it('gives 0 and a failure for the same mean lightness', () => {
    const image = solidImage(2, 2, '#333333')
    expect(contrastMeasure(image, image, 0.2)).toEqual({ contrast: 0, pass: false })
  })

  it('passes at a difference of the threshold or more', () => {
    const result = contrastMeasure(solidImage(2, 2, '#ffffff'), solidImage(2, 2, '#000000'), 0.2)
    expect(result?.contrast).toBeCloseTo(1, 6)
    expect(result?.pass).toBe(true)
  })

  it('gives the absolute difference when the sprite is darker', () => {
    expect(contrastMeasure(solidImage(2, 2, '#000000'), solidImage(2, 2, '#ffffff'), 0.2)?.contrast).toBeCloseTo(1, 6)
  })

  it('gives null with no background image', () => {
    expect(contrastMeasure(solidImage(2, 2, '#ffffff'), null, 0.2)).toBeNull()
  })

  it('gives null for a sprite with no opaque pixel', () => {
    const empty = { width: 1, height: 1, data: new Uint8Array(4) }
    expect(contrastMeasure(empty, solidImage(1, 1, '#000000'), 0.2)).toBeNull()
  })
})
