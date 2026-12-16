import { describe, expect, it } from 'vitest'
import { LIGHTS } from '../inputs.js'
import type { Light } from '../inputs.js'
import { gridImage } from '../test-images.js'
import { lightMeasure } from './light.js'

const colours = { k: '#000000', w: '#ffffff' }
const sprites: Record<Light, { rows: string[]; angle: number }> = {
  'top-left': { rows: ['wkkkk', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkk'], angle: 225 },
  top: { rows: ['kkwkk', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkk'], angle: 270 },
  'top-right': { rows: ['kkkkw', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkk'], angle: 315 },
  left: { rows: ['kkkkk', 'kkkkk', 'wkkkk', 'kkkkk', 'kkkkk'], angle: 180 },
  right: { rows: ['kkkkk', 'kkkkk', 'kkkkw', 'kkkkk', 'kkkkk'], angle: 0 },
  'bottom-left': { rows: ['kkkkk', 'kkkkk', 'kkkkk', 'kkkkk', 'wkkkk'], angle: 135 },
  bottom: { rows: ['kkkkk', 'kkkkk', 'kkkkk', 'kkkkk', 'kkwkk'], angle: 90 },
  'bottom-right': { rows: ['kkkkk', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkw'], angle: 45 },
}

describe('lightMeasure', () => {
  it.each(LIGHTS)('matches its own test sprite for %s', (light) => {
    const { rows, angle } = sprites[light]
    expect(lightMeasure(gridImage(rows, colours), light)).toEqual({ angle, match: true })
  })

  it.each(LIGHTS)('does not match the test sprite of the opposite side for %s', (light) => {
    const opposite = LIGHTS.find((other) => Math.abs(sprites[other].angle - sprites[light].angle) === 180)
    expect(opposite).toBeDefined()
    const result = lightMeasure(gridImage(sprites[opposite as Light].rows, colours), light)
    expect(result).toMatchObject({ match: false })
  })

  it('does not match highlights on the bottom-right for top-left', () => {
    expect(lightMeasure(gridImage(sprites['bottom-right'].rows, colours), 'top-left')).toEqual({
      angle: 45,
      match: false,
    })
  })

  it('matches at 60 degrees and fails above', () => {
    // the light vector is (0, 2) / 1 = down (90): top-left (225) differs by 135, bottom-right (45) by 45
    const down = gridImage(sprites.bottom.rows, colours)
    expect(lightMeasure(down, 'bottom-right')).toMatchObject({ match: true })
    expect(lightMeasure(down, 'right')).toMatchObject({ match: false })
  })

  it('gives flat for a two-pixel sprite', () => {
    expect(lightMeasure(gridImage(['xy'], { x: '#ffffff', y: '#eeeeee' }), 'top-left')).toBe('flat')
  })

  it('gives flat for a sprite of one colour', () => {
    expect(lightMeasure(gridImage(['ww', 'ww'], colours), 'top-left')).toBe('flat')
  })

  it('gives flat for a black sprite', () => {
    expect(lightMeasure(gridImage(['kk', 'kk'], colours), 'top-left')).toBe('flat')
  })

  it('gives null for a sprite with no opaque pixel', () => {
    expect(lightMeasure(gridImage(['..'], colours), 'top-left')).toBeNull()
  })
})
