// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { writeAudioProduct } from '../run/audio-product.js'
import type { AudioProduct } from '../run/audio-product.js'
import { buildProduct } from './build-product.js'

// Measured: a build takes under 1 s. Limit: each test 15 s.
const BUILD_MS = 15_000

describe('buildProduct with audio assets', () => {
  let root: string
  let audio: AudioProduct
  let folder: string

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-build-audio-'))
    audio = await writeAudioProduct(join(root, 'product'))
    const built = await buildProduct({
      product: join(root, 'product'),
      name: 'audio',
      stepMs: 50,
      out: join(root, 'out'),
    })
    folder = built.folder
  }, BUILD_MS)

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('holds the bytes of the two asset files', { timeout: BUILD_MS }, async () => {
    expect(new Uint8Array(await readFile(join(folder, 'model', 'assets', 'theme.ogg')))).toEqual(audio.ogg)
    expect(new Uint8Array(await readFile(join(folder, 'model', 'assets', 'coin.wav')))).toEqual(audio.wav)
  })

  it('holds the entry of each file with its audio media type', { timeout: BUILD_MS }, async () => {
    const entries = JSON.parse(await readFile(join(folder, 'bytes.json'), 'utf8')) as Record<
      string,
      { mediaType: string; size: number }
    >

    expect(entries[audio.oggHash]).toEqual({ mediaType: 'audio/ogg', size: audio.ogg.length })
    expect(entries[audio.wavHash]).toEqual({ mediaType: 'audio/wav', size: audio.wav.length })
  })
})
