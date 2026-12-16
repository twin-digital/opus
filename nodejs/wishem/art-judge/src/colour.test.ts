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

describe('every channel level', () => {
  const levels = Array.from({ length: 256 }, (_, v) => v)
  const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)

  it('gives the two hex digits of each level in each channel', () => {
    for (const v of levels) {
      const digits = v.toString(16).padStart(2, '0')
      expect(rgbToHex([v, 0, 0])).toBe(`#${digits}0000`)
      expect(rgbToHex([0, v, 0])).toBe(`#00${digits}00`)
      expect(rgbToHex([0, 0, v])).toBe(`#0000${digits}`)
    }
  })

  it('converts each level in each channel through the sRGB curve', () => {
    // The first row of the OKLab matrices, for one channel at a time.
    const weights = [
      [0.4122214708, 0.2119034982, 0.0883024619],
      [0.5363325363, 0.6806995451, 0.2817188376],
      [0.0514459929, 0.1073969566, 0.6299787005],
    ] as const
    for (const v of [...levels, 0.5, 127.5]) {
      weights.forEach(([wl, wm, ws], channel) => {
        const rgb: [number, number, number] = [0, 0, 0]
        rgb[channel] = v
        const c = linear(v)
        const L = 0.2104542553 * Math.cbrt(wl * c) + 0.793617785 * Math.cbrt(wm * c) - 0.0040720468 * Math.cbrt(ws * c)
        expect(oklab(rgb).L).toBeCloseTo(L, 12)
      })
    }
  })
})
