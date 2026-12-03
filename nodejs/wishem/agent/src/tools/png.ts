import { crc32, deflateSync } from 'node:zlib'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const chunk = (type: string, data: Uint8Array): Buffer => {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'latin1')
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}

const isSize = (value: number) => Number.isInteger(value) && value > 0

/**
 * Writes a PNG of 8-bit RGBA with no interlace and the filter 0 on each row.
 * The same input gives the same bytes. `rgba` holds 4 bytes for each pixel, row by row.
 */
export const encodePng = (width: number, height: number, rgba: Uint8Array): Uint8Array => {
  if (!isSize(width)) {
    throw new RangeError('The width must be a positive integer.')
  }
  if (!isSize(height)) {
    throw new RangeError('The height must be a positive integer.')
  }
  if (rgba.length !== width * height * 4) {
    throw new RangeError('The rgba array must hold 4 bytes for each pixel.')
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)

  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let row = 0; row < height; row++) {
    raw.set(rgba.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1)
  }

  return new Uint8Array(
    Buffer.concat([
      SIGNATURE,
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', new Uint8Array(0)),
    ]),
  )
}
