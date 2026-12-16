import { describe, expect, it } from 'vitest'
import { gridImage } from '../test-images.js'
import { silhouetteMeasure } from './silhouette.js'

const c = { x: '#ffffff' }

describe('silhouetteMeasure', () => {
  it('reads a filled block as one shape', () => {
    const image = gridImage(['....', '.xx.', '.xx.', '....'], c)
    expect(silhouetteMeasure(image, 0.95)).toEqual({ fill: 1, holes: 0, isolated: 0, largestShare: 1, oneShape: true })
  })

  it('gives the fill of the bounding box', () => {
    const image = gridImage(['x..', 'xx.', 'xxx'], c)
    expect(silhouetteMeasure(image, 0.95).fill).toBeCloseTo(6 / 9, 4)
  })

  it('splits two equal shapes that do not touch', () => {
    const image = gridImage(['xx..xx', 'xx..xx'], c)
    const result = silhouetteMeasure(image, 0.95)
    expect(result.largestShare).toBe(0.5)
    expect(result.oneShape).toBe(false)
  })

  it('joins shapes that touch at a corner', () => {
    const image = gridImage(['xx..', 'xx..', '..xx', '..xx'], c)
    expect(silhouetteMeasure(image, 0.95).largestShare).toBe(1)
  })

  it('counts a hole inside the shape', () => {
    const image = gridImage(['xxxxx', 'x...x', 'xxxxx'], c)
    expect(silhouetteMeasure(image, 0.95).holes).toBe(1)
  })

  it('does not count a transparent area that reaches the canvas edge', () => {
    const image = gridImage(['xxxxx', 'x...x', 'xx.xx'], c)
    expect(silhouetteMeasure(image, 0.95).holes).toBe(0)
  })

  it('counts a diagonal-only pocket as one hole by 4-connection', () => {
    const image = gridImage(['xxxx', 'x.xx', 'xx.x', 'xxxx'], c)
    expect(silhouetteMeasure(image, 0.95).holes).toBe(2)
  })

  it('counts an isolated pixel and fails one shape', () => {
    const image = gridImage(['xxxxxxxxxxxxxxxxxxxx.x', 'xxxxxxxxxxxxxxxxxxxx..'], c)
    const result = silhouetteMeasure(image, 0.95)
    expect(result.isolated).toBe(1)
    expect(result.largestShare).toBeCloseTo(40 / 41, 4)
    expect(result.oneShape).toBe(false)
  })

  it('gives zeros for a sprite with no opaque pixel', () => {
    expect(silhouetteMeasure(gridImage(['..', '..'], c), 0.95)).toEqual({
      fill: 0,
      holes: 0,
      isolated: 0,
      largestShare: 0,
      oneShape: false,
    })
  })
})
