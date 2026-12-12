import { describe, expect, it } from 'vitest'
import type { Brief, Slot } from './inputs.js'
import type { Image } from './png.js'
import { renderSheet } from './sheet.js'
import { gridImage, solidImage } from './test-images.js'

const slot = (name: string, width = 16, height = 16): Slot => ({ name, width, height, description: name })
const names = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']
const slots = [...names.map((name) => slot(name)), slot('bg', 3, 2)]
const brief = {
  palette: ['#1a1c2c'],
  pixelScale: 1,
  outline: { rule: 'none' },
  light: 'top-left',
  mood: 'm',
  background: 'bg',
  slots: {},
} as Brief

// a background of 6 distinct pixels
const background: Image = {
  width: 3,
  height: 2,
  data: Uint8Array.from([10, 0, 0, 255, 20, 0, 0, 255, 30, 0, 0, 255, 40, 0, 0, 255, 50, 0, 0, 255, 60, 0, 0, 255]),
}

// a 16 by 16 sprite with a transparent border and a different colour at (x, y) = (2, 3)
const sprite = (): Image => {
  const rows = Array.from({ length: 16 }, (_, y) =>
    Array.from({ length: 16 }, (_, x) =>
      x === 2 && y === 3 ? 'r'
      : x === 0 ? '.'
      : 'g',
    ).join(''),
  )
  return gridImage(rows, { r: '#ff0000', g: '#00ff00' })
}

const pixel = (image: Image, x: number, y: number) => [
  ...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
]

const images = () =>
  new Map<string, Image>([...names.map((name): [string, Image] => [name, sprite()]), ['bg', background]])

describe('renderSheet', () => {
  it('has 9 cells of 72 by 72 in 4 columns', () => {
    const sheet = renderSheet({ images: images(), slots, brief })
    expect(sheet.width).toBe(4 * 72)
    expect(sheet.height).toBe(3 * 72)
    expect(sheet.data.length).toBe(sheet.width * sheet.height * 4)
  })

  it('upscales a sprite by 4 and centres it, and each sprite pixel is a source pixel', () => {
    const sheet = renderSheet({ images: images(), slots, brief })
    // s5 is the cell at column 1 and row 1; the 64 by 64 sprite starts 4 pixels inside the cell
    const x0 = 72 + 4
    const y0 = 72 + 4
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const source = pixel(sprite(), x, y)
        if (source[3] === 0) {
          continue
        }
        for (let dy = 0; dy < 4; dy++) {
          for (let dx = 0; dx < 4; dx++) {
            expect(pixel(sheet, x0 + x * 4 + dx, y0 + y * 4 + dy)).toEqual(source)
          }
        }
      }
    }
  })

  it('shows the background, tiled from its top-left, where the sprite is transparent', () => {
    const sheet = renderSheet({ images: images(), slots, brief })
    // cell 0: the corner is outside the sprite; the border column x = 0 of the sprite is transparent
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [3, 1],
      [10, 71],
      [71, 71],
    ] as const) {
      expect(pixel(sheet, x, y)).toEqual(pixel(background, x % 3, y % 2))
    }
    // inside the sprite area, a transparent sprite pixel shows the background of the cell
    expect(pixel(sheet, 5, 10)).toEqual(pixel(background, 5 % 3, 10 % 2))
  })

  it('gives a missing slot a cell of background only', () => {
    const map = images()
    map.delete('s1')
    const sheet = renderSheet({ images: map, slots, brief })
    for (let y = 0; y < 72; y++) {
      for (let x = 0; x < 72; x++) {
        expect(pixel(sheet, 72 + x, y)).toEqual(pixel(background, x % 3, y % 2))
      }
    }
    // the next cell still holds its sprite
    expect(pixel(sheet, 144 + 4 + 2 * 4, 4 + 3 * 4)).toEqual([255, 0, 0, 255])
  })

  it('uses the largest whole factor that fits the largest sprite in 64, for all sprites', () => {
    const map = images()
    map.set('s0', solidImage(30, 30, '#00ff00'))
    const sheet = renderSheet({ images: map, slots, brief })
    // factor 2: 60 by 60, offset 6; pixel (5, 5) is background, pixel (6, 6) is the sprite
    expect(pixel(sheet, 5, 5)).toEqual(pixel(background, 5 % 3, 5 % 2))
    expect(pixel(sheet, 6, 6)).toEqual([0, 255, 0, 255])
    expect(pixel(sheet, 65, 65)).toEqual([0, 255, 0, 255])
    expect(pixel(sheet, 66, 66)).toEqual(pixel(background, 66 % 3, 66 % 2))
    // s1 is a 16 by 16 sprite with the same factor 2: 32 by 32, offset 20; its red pixel is at (2, 3)
    expect(pixel(sheet, 72 + 20 + 2 * 2, 20 + 3 * 2)).toEqual([255, 0, 0, 255])
    expect(pixel(sheet, 72 + 19, 19)).toEqual(pixel(background, (72 + 19) % 3, 19 % 2))
  })

  it('gives a 48 by 48 sprite and a 16 by 16 sprite the factor 1', () => {
    const map = images()
    map.set('s0', solidImage(48, 48, '#00ff00'))
    const sheet = renderSheet({ images: map, slots, brief })
    // s0: 48 by 48, offset 12
    expect(pixel(sheet, 11, 11)).toEqual(pixel(background, 11 % 3, 11 % 2))
    expect(pixel(sheet, 12, 12)).toEqual([0, 255, 0, 255])
    expect(pixel(sheet, 59, 59)).toEqual([0, 255, 0, 255])
    expect(pixel(sheet, 60, 60)).toEqual(pixel(background, 60 % 3, 60 % 2))
    // s1: 16 by 16, offset 28; the red pixel (2, 3) is one pixel
    expect(pixel(sheet, 72 + 28 + 2, 28 + 3)).toEqual([255, 0, 0, 255])
    expect(pixel(sheet, 72 + 28 + 3, 28 + 3)).toEqual([0, 255, 0, 255])
    expect(pixel(sheet, 72 + 27, 28)).toEqual(pixel(background, (72 + 27) % 3, 28 % 2))
  })

  it('does not draw the background slot as a cell and gives a short last row', () => {
    const map = images()
    const few = slots.slice(0, 5)
    const sheet = renderSheet({ images: map, slots: [...few, slot('bg', 3, 2)], brief })
    expect(sheet.width).toBe(4 * 72)
    expect(sheet.height).toBe(2 * 72)
  })

  it('is equal for equal input', () => {
    expect(renderSheet({ images: images(), slots, brief })).toEqual(renderSheet({ images: images(), slots, brief }))
  })
})
