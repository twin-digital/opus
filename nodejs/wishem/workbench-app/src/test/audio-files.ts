// Test support: audio files that a test makes at run time. No audio file is committed.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { createMp3Encoder, createOggEncoder } from 'wasm-media-encoders'

const SAMPLE_RATE = 44_100
const SEED = 0x1448

/**
 * A seeded generator of numbers from -1 to 1.
 */
const noise = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return (((value ^ (value >>> 14)) >>> 0) / 4_294_967_296) * 2 - 1
  }
}

const concat = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const OGG_CRC = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index << 24
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1
  }
  return value >>> 0
})

/**
 * Sets the stream serial number of each page to a fixed value and writes the new checksum of the page.
 */
const fixOggSerial = (bytes: Uint8Array): Uint8Array => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset + 27 <= bytes.length) {
    const segments = bytes[offset + 26] ?? 0
    let length = 27 + segments
    for (let index = 0; index < segments; index += 1) {
      length += bytes[offset + 27 + index] ?? 0
    }
    view.setUint32(offset + 14, SEED, true)
    view.setUint32(offset + 22, 0, true)
    let crc = 0
    for (let index = offset; index < offset + length; index += 1) {
      crc = ((crc << 8) ^ (OGG_CRC[((crc >>> 24) ^ (bytes[index] ?? 0)) & 0xff] ?? 0)) >>> 0
    }
    view.setUint32(offset + 22, crc, true)
    offset += length
  }
  return bytes
}

const encodeUntil = (
  encoder: { encode: (samples: Float32Array[]) => Uint8Array; finalize: () => Uint8Array },
  minBytes: number,
): Uint8Array => {
  const random = noise(SEED)
  const parts: Uint8Array[] = []
  let size = 0
  while (size < minBytes) {
    const block = Float32Array.from({ length: SAMPLE_RATE }, () => random() * 0.5)
    const part = encoder.encode([block, block]).slice()
    parts.push(part)
    size += part.length
  }
  parts.push(encoder.finalize().slice())
  return concat(parts)
}

const makeWav = (minBytes: number): Uint8Array => {
  const samples = Math.max(1, Math.ceil((minBytes - 44) / 2))
  const bytes = new Uint8Array(44 + samples * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    bytes.set(new TextEncoder().encode(value), offset)
  }
  text(0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples * 2, true)
  for (let index = 0; index < samples; index += 1) {
    view.setInt16(44 + index * 2, Math.round(Math.sin((2 * Math.PI * 440 * index) / SAMPLE_RATE) * 0x7fff), true)
  }
  return bytes
}

/**
 * An audio file of `kind` with at least `minBytes` bytes. The same arguments give the same bytes.
 */
export const makeAudioFile = async (kind: 'ogg' | 'mp3' | 'wav', minBytes: number): Promise<Uint8Array> => {
  if (kind === 'wav') {
    return makeWav(minBytes)
  }
  if (kind === 'ogg') {
    const encoder = await createOggEncoder()
    encoder.configure({ channels: 2, sampleRate: SAMPLE_RATE, vbrQuality: 10 })
    return fixOggSerial(encodeUntil(encoder, minBytes))
  }
  const encoder = await createMp3Encoder()
  encoder.configure({ channels: 2, sampleRate: SAMPLE_RATE, bitrate: 128 })
  return encodeUntil(encoder, minBytes)
}

const pngChunk = (type: string, body: Buffer): Buffer => {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, crc])
}

/**
 * A 2 by 2 PNG file.
 */
const makePng = (): Uint8Array => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(2, 0)
  header.writeUInt32BE(2, 4)
  header[8] = 8
  header[9] = 2
  const rows = Buffer.concat([0, 1].map(() => Buffer.from([0, 200, 160, 40, 200, 160, 40])))
  return Uint8Array.from(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk('IHDR', header),
      pngChunk('IDAT', deflateSync(rows)),
      pngChunk('IEND', Buffer.alloc(0)),
    ]),
  )
}

/**
 * Writes theme.ogg (1 600 000 bytes or more), battle.ogg (3 500 000 or more), step.mp3, coin.wav, and x.ogg (a PNG)
 * into `folder`.
 */
export const writeAudioFiles = async (folder: string): Promise<void> => {
  await mkdir(folder, { recursive: true })
  const files: [string, Uint8Array][] = [
    ['theme.ogg', await makeAudioFile('ogg', 1_600_000)],
    ['battle.ogg', await makeAudioFile('ogg', 3_500_000)],
    ['step.mp3', await makeAudioFile('mp3', 20_000)],
    ['coin.wav', await makeAudioFile('wav', 8000)],
    ['x.ogg', makePng()],
  ]
  for (const [name, bytes] of files) {
    await writeFile(join(folder, name), bytes)
  }
}
