import { createMp3Encoder, createOggEncoder } from 'wasm-media-encoders'

const SAMPLE_RATE = 44100

const concat = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const sine = (seconds: number): Float32Array =>
  Float32Array.from({ length: Math.round(SAMPLE_RATE * seconds) }, (_, index) =>
    Math.sin((2 * Math.PI * 440 * index) / SAMPLE_RATE),
  )

/**
 * A 16-bit PCM mono WAV file with a header of 44 bytes and a sine tone.
 */
export const makeWav = (seconds = 0.1): Uint8Array => {
  const samples = sine(seconds)
  const bytes = new Uint8Array(44 + samples.length * 2)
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
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, index) => {
    view.setInt16(44 + index * 2, Math.round(sample * 0x7fff), true)
  })
  return bytes
}

/**
 * An OGG Vorbis file with a sine tone.
 */
export const makeOgg = async (seconds = 0.2): Promise<Uint8Array> => {
  const encoder = await createOggEncoder()
  encoder.configure({ channels: 1, sampleRate: SAMPLE_RATE, vbrQuality: 2 })
  return concat([encoder.encode([sine(seconds)]).slice(), encoder.finalize().slice()])
}

/**
 * An MP3 file with a sine tone.
 */
export const makeMp3 = async (seconds = 0.2): Promise<Uint8Array> => {
  const encoder = await createMp3Encoder()
  encoder.configure({ channels: 1, sampleRate: SAMPLE_RATE, bitrate: 64 })
  return concat([encoder.encode([sine(seconds)]).slice(), encoder.finalize().slice()])
}
