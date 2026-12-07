import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { FAKE_PNG, FAKE_PNG_HASH, FAKE_PNG_HASHES, FAKE_PNG_SIZE, FAKE_PNGS } from './fake-png.js'

const buffer = Buffer.from(FAKE_PNG)

const chunk = (type: string) => {
  let offset = 8
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset)
    if (buffer.toString('latin1', offset + 4, offset + 8) === type) {
      return buffer.subarray(offset + 8, offset + 8 + length)
    }
    offset += 12 + length
  }
  throw new Error(`no ${type} chunk`)
}

describe('FAKE_PNG', () => {
  it('has the PNG signature', () => {
    expect([...buffer.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  })

  it('is 32 by 32 pixels with 8 bits and color type 6 (RGBA)', () => {
    const header = chunk('IHDR')
    expect(header.readUInt32BE(0)).toBe(32)
    expect(header.readUInt32BE(4)).toBe(32)
    expect(header[8]).toBe(8)
    expect(header[9]).toBe(6)
    expect(FAKE_PNG_SIZE).toEqual({ width: 32, height: 32 })
  })

  it('has a transparent background and an opaque square #3b82f6 from (8, 8) to (23, 23)', () => {
    const raw = inflateSync(chunk('IDAT'))
    const stride = 1 + 32 * 4
    expect(raw.length).toBe(stride * 32)
    const pixel = (x: number, y: number) => [...raw.subarray(y * stride + 1 + x * 4, y * stride + 5 + x * 4)]
    expect(pixel(0, 0)).toEqual([0, 0, 0, 0])
    expect(pixel(7, 8)).toEqual([0, 0, 0, 0])
    expect(pixel(8, 7)).toEqual([0, 0, 0, 0])
    expect(pixel(24, 23)).toEqual([0, 0, 0, 0])
    expect(pixel(23, 24)).toEqual([0, 0, 0, 0])
    expect(pixel(8, 8)).toEqual([0x3b, 0x82, 0xf6, 255])
    expect(pixel(23, 23)).toEqual([0x3b, 0x82, 0xf6, 255])
    expect(pixel(15, 16)).toEqual([0x3b, 0x82, 0xf6, 255])
  })

  it('has a hash of the form sha256-<hex> that is the SHA-256 of the bytes', () => {
    expect(FAKE_PNG_HASH).toMatch(/^sha256-[0-9a-f]{64}$/)
    expect(FAKE_PNG_HASH).toBe(`sha256-${createHash('sha256').update(FAKE_PNG).digest('hex')}`)
  })
})

const COLORS = ['3b82f6', 'ef4444', '22c55e', 'eab308', 'a855f7', 'f97316', '06b6d4', 'ec4899']

const hashOf = (bytes: Uint8Array) => `sha256-${createHash('sha256').update(bytes).digest('hex')}`

const pixelsOf = (png: Uint8Array) => {
  const data = Buffer.from(png)
  const idat = data.indexOf('IDAT', 0, 'latin1')
  return inflateSync(data.subarray(idat + 4, idat + 4 + data.readUInt32BE(idat - 4)))
}

describe('FAKE_PNGS', () => {
  it('holds 8 different PNG files, and the first one is FAKE_PNG', () => {
    expect(FAKE_PNGS).toHaveLength(8)
    expect(FAKE_PNGS[0]).toBe(FAKE_PNG)
    expect(new Set(FAKE_PNGS.map(hashOf)).size).toBe(8)
  })

  it('holds the square of FAKE_PNG in one color for each file, in a fixed order', () => {
    const stride = 1 + 32 * 4
    FAKE_PNGS.forEach((png, index) => {
      const color = Buffer.from(`${COLORS[index] ?? ''}ff`, 'hex')
      const expected = pixelsOf(FAKE_PNG)
      for (let y = 8; y <= 23; y++) {
        for (let x = 8; x <= 23; x++) {
          color.copy(expected, y * stride + 1 + x * 4)
        }
      }
      expect(Buffer.from(png).subarray(0, 33)).toEqual(buffer.subarray(0, 33))
      expect(pixelsOf(png)).toEqual(expected)
    })
  })

  it('has the hash of each file at the same index', () => {
    expect(FAKE_PNG_HASHES).toEqual(FAKE_PNGS.map(hashOf))
    expect(FAKE_PNG_HASHES[0]).toBe(FAKE_PNG_HASH)
  })
})
