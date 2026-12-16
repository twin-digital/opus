import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { describe, expect, it } from 'vitest'
import { drawSheets } from './sheet.js'

const solid = (width: number, height: number, colour: readonly number[]): Uint8Array => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set(colour, at)
  }
  return writePng({ width, height, data })
}

const pixel = (image: ReturnType<typeof readPng>, x: number, y: number): number[] => [
  ...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
]

const SLOTS = [
  { name: 'ship', width: 4, height: 4 },
  { name: 'shot', width: 2, height: 3 },
  { name: 'background', width: 20, height: 20 },
]

describe('drawSheets', () => {
  const files = new Map([
    ['ship', solid(4, 4, [255, 0, 0, 255])],
    ['shot', solid(2, 3, [0, 255, 0, 0])],
    ['background', solid(20, 20, [0, 0, 255, 255])],
  ])

  it('draws each slot at its size on the background, in the order of the manifest', () => {
    const one = readPng(drawSheets(SLOTS, files).one)

    expect(one.width).toBe(3 * (4 + 2) + 2)
    expect(one.height).toBe(4 + 2 * 2)
    expect(pixel(one, 2, 2)).toEqual([255, 0, 0, 255])
    expect(pixel(one, 10, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(one, 8, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(one, 14, 2)).toEqual([0, 0, 255, 255])
  })

  it('doubles each pixel in the sheet of scale 2', () => {
    const { one, two } = drawSheets(SLOTS, files)
    const small = readPng(one)
    const big = readPng(two)

    expect([big.width, big.height]).toEqual([small.width * 2, small.height * 2])
    expect(pixel(big, 4, 4)).toEqual(pixel(small, 2, 2))
    expect(pixel(big, 5, 5)).toEqual(pixel(small, 2, 2))
  })

  it('leaves a missing or broken picture with the background only', () => {
    const broken = new Map([...files, ['ship', Buffer.from('no png')]])
    const gone = new Map([['background', files.get('background') ?? new Uint8Array()]])

    expect(pixel(readPng(drawSheets(SLOTS, broken).one), 2, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(readPng(drawSheets(SLOTS, gone).one), 2, 2)).toEqual([0, 0, 255, 255])
  })

  it('uses black when the background is missing', () => {
    const none = new Map([['ship', files.get('ship') ?? new Uint8Array()]])

    expect(pixel(readPng(drawSheets(SLOTS, none).one), 8, 2)).toEqual([0, 0, 0, 255])
  })
})
