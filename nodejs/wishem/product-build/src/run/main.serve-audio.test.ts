// @vitest-environment node
// Real `run.mjs` of a build with `theme.ogg` and `coin.wav`, on port 0. Limits: hooks 90 s and 30 s, test 30 s.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { writeAudioProduct } from './audio-product.js'
import type { AudioProduct } from './audio-product.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, groupAlive, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 90_000
const RUN_MS = 30_000
const HOOK_MS = 30_000
const WAIT_MS = 10_000
const FETCH_MS = 5_000

let build: RunBuild
let audio: AudioProduct | undefined
const started: RunningProduct[] = []

beforeAll(async () => {
  build = await makeRunBuild({
    writeProduct: async (folder) => {
      audio = await writeAudioProduct(folder)
    },
  })
}, BUILD_MS)

afterAll(async () => {
  await build.dispose()
})

afterEach(async () => {
  for (const product of started) {
    product.signalGroup('SIGTERM')
    await product.exit.catch(() => undefined)
  }
  await cleanupRuns()
  expect(started.splice(0).filter(groupAlive)).toEqual([])
}, HOOK_MS)

describe('run.mjs serves the audio bytes of its build', () => {
  it('answers /bytes/<hash> of an OGG and a WAV file with the media type', { timeout: RUN_MS }, async () => {
    const product = runProduct(build.folder, ['--port', '0'], { exitMs: WAIT_MS })
    started.push(product)
    await until(
      () => linkOf(product.output()) !== undefined,
      () => product.output(),
      WAIT_MS,
    )
    const origin = new URL(linkOf(product.output()) ?? '').origin.replace('ws:', 'http:')
    const files = audio
    if (files === undefined) {
      throw new Error('no audio product')
    }

    const ogg = await fetch(`${origin}/bytes/${files.oggHash}`, { signal: AbortSignal.timeout(FETCH_MS) })
    const wav = await fetch(`${origin}/bytes/${files.wavHash}`, { signal: AbortSignal.timeout(FETCH_MS) })

    expect(ogg.status).toBe(200)
    expect(ogg.headers.get('content-type')).toBe('audio/ogg')
    expect(new Uint8Array(await ogg.arrayBuffer())).toEqual(files.ogg)
    expect(wav.status).toBe(200)
    expect(wav.headers.get('content-type')).toBe('audio/wav')
    expect(new Uint8Array(await wav.arrayBuffer())).toEqual(files.wav)
    product.signalGroup('SIGINT')
    expect(await product.exit).toBe(0)
  })
})
