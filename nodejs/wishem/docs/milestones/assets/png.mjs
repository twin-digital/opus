// Writes a PNG of one color, 64 by 64 pixels.
// Usage: node png.mjs <file> <#rrggbb>
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const SIZE = 64
const [file, color] = process.argv.slice(2)
if (file === undefined || !/^#[0-9a-f]{6}$/i.test(color ?? '')) {
  console.error('usage: node png.mjs <file> <#rrggbb>')
  process.exit(2)
}

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

const header = Buffer.alloc(13)
header.writeUInt32BE(SIZE, 0)
header.writeUInt32BE(SIZE, 4)
header.set([8, 2], 8)
const row = Buffer.concat([Buffer.from([0]), Buffer.from(color.slice(1).repeat(SIZE), 'hex')])

writeFileSync(
  file,
  Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array(SIZE).fill(row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]),
)
console.log(`wrote ${file}`)
