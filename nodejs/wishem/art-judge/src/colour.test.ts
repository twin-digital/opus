import { describe, expect, it } from 'vitest'
import { hexToRgb, isHexColour, oklab, oklabDistance, rgbToHex } from './colour.js'

describe('oklab', () => {
  it('gives L 1 for #ffffff', () => {
    const white = oklab(hexToRgb('#ffffff'))
    expect(white.L).toBeCloseTo(1, 4)
    expect(white.a).toBeCloseTo(0, 4)
    expect(white.b).toBeCloseTo(0, 4)
  })

  it('gives L 0 for #000000', () => {
    expect(oklab(hexToRgb('#000000')).L).toBeCloseTo(0, 6)
  })

  it('gives the known L of a mid red', () => {
    expect(oklab(hexToRgb('#ff0000')).L).toBeCloseTo(0.628, 3)
  })
})

describe('oklabDistance', () => {
  it('is 0 for equal colours and 1 between black and white', () => {
    expect(oklabDistance(hexToRgb('#336699'), hexToRgb('#336699'))).toBe(0)
    expect(oklabDistance(hexToRgb('#000000'), hexToRgb('#ffffff'))).toBeCloseTo(1, 4)
  })
})

describe('hex helpers', () => {
  it('round-trips a colour', () => {
    expect(rgbToHex(hexToRgb('#1a1c2c'))).toBe('#1a1c2c')
  })

  it('accepts only #rrggbb in lower or upper case', () => {
    expect(isHexColour('#1a1c2c')).toBe(true)
    expect(isHexColour('#1A1C2C')).toBe(true)
    expect(isHexColour('#1a1c2')).toBe(false)
    expect(isHexColour('1a1c2c')).toBe(false)
    expect(isHexColour('#1a1c2cff')).toBe(false)
  })
})
