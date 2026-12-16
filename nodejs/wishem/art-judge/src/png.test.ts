import { encode } from 'fast-png'
import { describe, expect, it } from 'vitest'
import { gridImage, solidImage } from './test-images.js'
import { InputError } from './inputs.js'
import { readPng, writePng } from './png.js'

const rgba = (bytes: Uint8Array | number[]) => [...bytes]

describe('readPng', () => {
  it('reads an RGBA 8-bit PNG as it is', () => {
    const data = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 0])
    const image = readPng(encode({ width: 2, height: 1, data, depth: 8, channels: 4 }))
    expect(image.width).toBe(2)
    expect(image.height).toBe(1)
    expect(rgba(image.data)).toEqual(rgba(data))
  })

  it('converts grey to RGBA', () => {
    const image = readPng(encode({ width: 2, height: 1, data: new Uint8Array([7, 200]), depth: 8, channels: 1 }))
    expect(rgba(image.data)).toEqual([7, 7, 7, 255, 200, 200, 200, 255])
  })

  it.each([
    { depth: 1 as const, width: 3, height: 2, data: [0b10100000, 0b01000000], expected: [255, 0, 255, 0, 255, 0] },
    { depth: 2 as const, width: 4, height: 1, data: [0b00011011], expected: [0, 85, 170, 255] },
    { depth: 4 as const, width: 3, height: 2, data: [0x0f, 0x80, 0x37, 0x90], expected: [0, 255, 136, 51, 119, 153] },
  ])('scales grey of $depth bits to 8 bits', ({ depth, width, height, data, expected }) => {
    const image = readPng(encode({ width, height, data: new Uint8Array(data), depth, channels: 1 }))
    expect(rgba(image.data).filter((_, i) => i % 4 === 0)).toEqual(expected)
    expect(rgba(image.data).filter((_, i) => i % 4 === 3)).toEqual(expected.map(() => 255))
  })

  it('converts grey-alpha to RGBA', () => {
    const image = readPng(
      encode({ width: 2, height: 1, data: new Uint8Array([7, 128, 200, 0]), depth: 8, channels: 2 }),
    )
    expect(rgba(image.data)).toEqual([7, 7, 7, 128, 200, 200, 200, 0])
  })

  it('converts RGB to RGBA', () => {
    const image = readPng(
      encode({ width: 1, height: 2, data: new Uint8Array([1, 2, 3, 4, 5, 6]), depth: 8, channels: 3 }),
    )
    expect(rgba(image.data)).toEqual([1, 2, 3, 255, 4, 5, 6, 255])
  })

  it('converts a palette PNG, with and without palette alpha', () => {
    const palette = [
      [255, 0, 0, 128],
      [0, 255, 0, 255],
      [0, 0, 255, 255],
    ]
    const image = readPng(
      encode({ width: 3, height: 1, data: new Uint8Array([0, 1, 2]), depth: 8, channels: 1, palette }),
    )
    expect(rgba(image.data)).toEqual([255, 0, 0, 128, 0, 255, 0, 255, 0, 0, 255, 255])
  })

  it('converts a palette PNG of 2 bits', () => {
    const palette = [
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
      [4, 4, 4],
    ]
    // indexes 0,3,2,1 in one byte: 00 11 10 01
    const image = readPng(
      encode({ width: 4, height: 1, data: new Uint8Array([0b00111001]), depth: 2, channels: 1, palette }),
    )
    expect(rgba(image.data)).toEqual([1, 1, 1, 255, 4, 4, 4, 255, 3, 3, 3, 255, 2, 2, 2, 255])
  })

  it('reduces a 16-bit PNG with v >> 8', () => {
    const data = new Uint16Array([0xff00, 0x1234, 0x00ff, 0xffff])
    const image = readPng(encode({ width: 1, height: 1, data, depth: 16, channels: 4 }))
    expect(rgba(image.data)).toEqual([0xff, 0x12, 0x00, 0xff])
  })

  it('reduces a 16-bit grey PNG', () => {
    const image = readPng(encode({ width: 1, height: 1, data: new Uint16Array([0x8000]), depth: 16, channels: 1 }))
    expect(rgba(image.data)).toEqual([0x80, 0x80, 0x80, 255])
  })

  it('throws an InputError for bytes that are not a PNG', () => {
    expect(() => readPng(new Uint8Array([1, 2, 3, 4]))).toThrow(InputError)
    expect(() => readPng(new Uint8Array([1, 2, 3, 4]))).toThrow('not a PNG file')
  })
})

describe('writePng', () => {
  it('writes an image that readPng reads back', () => {
    const image = gridImage(['ab', '.a'], { a: '#112233', b: '#445566' })
    const back = readPng(writePng(image))
    expect(back.width).toBe(2)
    expect(back.height).toBe(2)
    expect(rgba(back.data)).toEqual(rgba(image.data))
  })

  it('writes the same bytes for the same image', () => {
    const image = solidImage(4, 4, '#112233')
    expect(rgba(writePng(image))).toEqual(rgba(writePng(solidImage(4, 4, '#112233'))))
  })
})

describe('test images', () => {
  it('makes an image from a grid of colour letters, with . as transparent', () => {
    const image = gridImage(['a.'], { a: '#ff8000' })
    expect(image.width).toBe(2)
    expect(image.height).toBe(1)
    expect(rgba(image.data)).toEqual([255, 128, 0, 255, 0, 0, 0, 0])
  })

  it('refuses a letter with no colour and rows of different length', () => {
    expect(() => gridImage(['z'], { a: '#000000' })).toThrow('no colour for z')
    expect(() => gridImage(['aa', 'a'], { a: '#000000' })).toThrow('rows differ in length')
  })

  it('makes a solid image', () => {
    const image = solidImage(2, 2, '#010203')
    expect(rgba(image.data)).toEqual([1, 2, 3, 255, 1, 2, 3, 255, 1, 2, 3, 255, 1, 2, 3, 255])
  })
})
