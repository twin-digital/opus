import { crc32, inflateSync } from 'node:zlib'
import { imageSize } from 'image-size'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { encodePng } from './png.js'

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

interface Chunk {
  type: string
  data: Buffer
  crc: number
}

const readChunks = (bytes: Uint8Array): Chunk[] => {
  const buffer = Buffer.from(bytes)
  const chunks: Chunk[] = []
  let offset = 8
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('latin1', offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    chunks.push({ type, data, crc: buffer.readUInt32BE(offset + 8 + length) })
    offset += 12 + length
  }
  return chunks
}

// 2 by 2: red, green / blue, transparent
const GRID = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 0])

describe('encodePng', () => {
  it('starts with the 8-byte PNG signature', () => {
    expect([...encodePng(2, 2, GRID).subarray(0, 8)]).toEqual(SIGNATURE)
  })

  it('writes the chunks IHDR, IDAT, IEND in order', () => {
    expect(readChunks(encodePng(2, 2, GRID)).map((chunk) => chunk.type)).toEqual(['IHDR', 'IDAT', 'IEND'])
  })

  it('writes an IHDR of 8-bit RGBA with no interlace', () => {
    const chunks = readChunks(encodePng(3, 2, new Uint8Array(24)))
    const header = chunks.find((chunk) => chunk.type === 'IHDR')?.data ?? Buffer.alloc(0)
    expect(header.length).toBe(13)
    expect(header.readUInt32BE(0)).toBe(3)
    expect(header.readUInt32BE(4)).toBe(2)
    expect([...header.subarray(8)]).toEqual([8, 6, 0, 0, 0])
  })

  it('writes the CRC of each chunk, over its type and data', () => {
    for (const chunk of readChunks(encodePng(2, 2, GRID))) {
      expect(chunk.crc).toBe(crc32(Buffer.concat([Buffer.from(chunk.type, 'latin1'), chunk.data])))
    }
  })

  it('ends with an IEND chunk of no data', () => {
    const chunks = readChunks(encodePng(2, 2, GRID))
    expect(chunks.at(-1)?.type).toBe('IEND')
    expect(chunks.at(-1)?.data.length).toBe(0)
  })

  it('inflates IDAT to each row with the filter byte 0', () => {
    const idat = readChunks(encodePng(2, 2, GRID)).find((chunk) => chunk.type === 'IDAT')
    const raw = inflateSync(idat?.data ?? Buffer.alloc(0))
    expect([...raw]).toEqual([0, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255, 255, 1, 2, 3, 0])
  })

  it('gives equal bytes for equal input', () => {
    expect(Buffer.from(encodePng(2, 2, GRID)).equals(Buffer.from(encodePng(2, 2, GRID)))).toBe(true)
  })

  it('decodes with pngjs to the width, the height, and each pixel', () => {
    const decoded = PNG.sync.read(Buffer.from(encodePng(2, 2, GRID)))
    expect(decoded.width).toBe(2)
    expect(decoded.height).toBe(2)
    expect([...decoded.data]).toEqual([...GRID])
  })

  it('is a PNG for image-size, with its size', () => {
    expect(imageSize(encodePng(2, 2, GRID))).toMatchObject({ type: 'png', width: 2, height: 2 })
  })

  it('refuses an rgba array of the wrong length', () => {
    expect(() => encodePng(2, 2, new Uint8Array(15))).toThrow(/rgba/)
  })

  it('refuses a width or height that is not a positive integer', () => {
    expect(() => encodePng(0, 2, new Uint8Array(0))).toThrow(/width/)
    expect(() => encodePng(2, 1.5, new Uint8Array(12))).toThrow(/height/)
  })
})
