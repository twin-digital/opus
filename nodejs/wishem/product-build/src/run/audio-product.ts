// Test support: a product folder with a type `Sound` and two audio assets, made from the sample model.
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createOggEncoder } from 'wasm-media-encoders'

const SAMPLE_MODEL = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')

const SOUND_TYPE = 'ct_3f09edcf-81a0-4b72-b545-db40349ef241'
const SOUND_BYTES_FIELD = 'fld_9c718d76-616e-439c-bb2a-199e9b2bfef6'
const SAMPLE_RATE = 44100

export const hashOfBytes = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`

const sine = (seconds: number) =>
  Float32Array.from({ length: Math.round(SAMPLE_RATE * seconds) }, (_, index) =>
    Math.sin((2 * Math.PI * 440 * index) / SAMPLE_RATE),
  )

/**
 * A 16-bit PCM mono WAV file with a header of 44 bytes and a sine tone.
 */
export const makeWav = (): Uint8Array => {
  const samples = sine(0.1)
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
export const makeOgg = async (): Promise<Uint8Array> => {
  const encoder = await createOggEncoder()
  encoder.configure({ channels: 1, sampleRate: SAMPLE_RATE, vbrQuality: 2 })
  const body = encoder.encode([sine(0.2)]).slice()
  const end = encoder.finalize().slice()
  const out = new Uint8Array(body.length + end.length)
  out.set(body)
  out.set(end, body.length)
  return out
}

export interface AudioProduct {
  ogg: Uint8Array
  wav: Uint8Array
  oggHash: string
  wavHash: string
}

/**
 * Writes the sample model with the type `Sound` and the assets `assets/theme.ogg` and `assets/coin.wav` into `folder`.
 */
export const writeAudioProduct = async (folder: string): Promise<AudioProduct> => {
  const ogg = await makeOgg()
  const wav = makeWav()
  const files = [
    {
      name: 'theme.ogg',
      data: ogg,
      asset: 'a_1c9d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
      component: 'c_00000000-0000-4000-8000-0000000000d1',
    },
    {
      name: 'coin.wav',
      data: wav,
      asset: 'a_2d0e3f4a-5b6c-4d7e-9f80-1b2c3d4e5f60',
      component: 'c_00000000-0000-4000-8000-0000000000d2',
    },
  ]
  await cp(SAMPLE_MODEL, folder, { recursive: true })
  await writeFile(
    join(folder, 'definitions', `${SOUND_TYPE}.json`),
    JSON.stringify({
      id: SOUND_TYPE,
      label: 'Sound',
      fields: [{ id: SOUND_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['audio/*'] }],
    }),
  )
  const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as Record<string, unknown>
  state.assets = files.map((file) => ({
    id: file.asset,
    enabled: true,
    components: [
      { id: file.component, type: SOUND_TYPE, enabled: true, fields: { [SOUND_BYTES_FIELD]: hashOfBytes(file.data) } },
    ],
  }))
  await writeFile(join(folder, 'state.json'), JSON.stringify(state, null, 2))
  await writeFile(
    join(folder, 'asset-files.json'),
    JSON.stringify({
      files: files.map((file) => ({
        path: `assets/${file.name}`,
        asset: file.asset,
        component: file.component,
        field: SOUND_BYTES_FIELD,
      })),
    }),
  )
  await mkdir(join(folder, 'assets'), { recursive: true })
  for (const file of files) {
    await writeFile(join(folder, 'assets', file.name), file.data)
  }
  return { ogg, wav, oggHash: hashOfBytes(ogg), wavHash: hashOfBytes(wav) }
}
