import { crc32, deflateSync } from 'node:zlib'
import { decode as decodePng, encode as encodePng } from 'fast-png'
import { describe, expect, it } from 'vitest'
import { png } from './png.js'

const rgba = (width: number, height: number) =>
  new Uint8Array(Array.from({ length: width * height * 4 }, (_, index) => index))

const rowsReversed = (data: Uint8Array, width: number) => {
  const out = new Uint8Array(data.length)
  for (let at = 0; at < data.length; at += 4) {
    const pixel = at / 4
    const x = pixel % width
    const mirrored = (pixel - x + width - 1 - x) * 4
    out.set(data.subarray(at, at + 4), mirrored)
  }
  return out
}

const chunk = (type: string, data: readonly number[] | Uint8Array) => {
  const body = Buffer.concat([Buffer.from(type), Buffer.from(data)])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

// An RGB picture of 3 by 1 pixels whose tRNS chunk makes the color 1, 2, 3 transparent. `fast-png` writes no such chunk.
const keyedPicture = () =>
  new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', [0, 0, 0, 3, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
      chunk('tRNS', [0, 1, 0, 2, 0, 3]),
      chunk('IDAT', deflateSync(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 1, 2, 3]))),
      chunk('IEND', []),
    ]),
  )

describe('png', () => {
  it('gives the alpha 0 for the transparent color of a picture with no alpha', () => {
    expect([...png.decode(keyedPicture()).data]).toEqual([1, 2, 3, 0, 4, 5, 6, 255, 1, 2, 3, 0])
  })

  it('decodes, reverses each row, and encodes a picture of 4 by 2 pixels', () => {
    const data = rgba(4, 2)
    const image = png.decode(png.encode({ width: 4, height: 2, data }))
    expect(image).toEqual({ width: 4, height: 2, data })

    const next = png.decode(png.encode({ ...image, data: rowsReversed(image.data, 4) }))

    expect(next.width).toBe(4)
    expect(next.height).toBe(2)
    expect([...next.data.subarray(0, 4)]).toEqual([12, 13, 14, 15])
    expect(next.data).toEqual(rowsReversed(data, 4))
  })

  it('encodes a PNG file of 8 bits with four channels', () => {
    const decoded = decodePng(png.encode({ width: 1, height: 1, data: rgba(1, 1) }))
    expect([decoded.depth, decoded.channels]).toEqual([8, 4])
  })

  it('gives RGBA for a picture with no alpha', () => {
    const bytes = encodePng({ width: 2, height: 1, data: new Uint8Array([1, 2, 3, 4, 5, 6]), channels: 3 })
    expect([...png.decode(bytes).data]).toEqual([1, 2, 3, 255, 4, 5, 6, 255])
  })

  it('gives RGBA for a grey picture with alpha', () => {
    const bytes = encodePng({ width: 1, height: 1, data: new Uint8Array([7, 9]), channels: 2 })
    expect([...png.decode(bytes).data]).toEqual([7, 7, 7, 9])
  })

  it('gives 8 bits for each channel of a picture of 16 bits', () => {
    const data = new Uint16Array([0x1234, 0xabcd, 0xff00, 0x8000])
    const bytes = encodePng({ width: 1, height: 1, data, depth: 16, channels: 4 })
    expect([...png.decode(bytes).data]).toEqual([0x12, 0xab, 0xff, 0x80])
  })

  it('gives RGBA for a grey picture of 1 bit', () => {
    // Three pixels in one packed byte: 1, 0, 1.
    const bytes = encodePng({ width: 3, height: 1, data: new Uint8Array([0b10100000]), depth: 1, channels: 1 })
    expect([...png.decode(bytes).data]).toEqual([255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255])
  })

  it('gives RGBA for a picture with a palette', () => {
    const bytes = encodePng({
      width: 2,
      height: 1,
      data: new Uint8Array([1, 0]),
      channels: 1,
      palette: [
        [10, 20, 30, 0],
        [40, 50, 60, 255],
      ],
    })
    expect([...png.decode(bytes).data]).toEqual([40, 50, 60, 255, 10, 20, 30, 0])
  })

  it.each([
    ['bytes of a different format', new Uint8Array([1, 2, 3])],
    ['no bytes', new Uint8Array()],
  ])('throws for %s', (_label, bytes) => {
    expect(() => png.decode(bytes)).toThrow('The picture is not a PNG file.')
  })
})
