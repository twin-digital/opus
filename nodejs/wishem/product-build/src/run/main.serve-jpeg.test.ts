// @vitest-environment node
// A real build of a product with a JPEG asset `assets/gold.jpg`, and a real run of its `run.mjs` on port 0.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { hashOf } from './asset-product.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, groupAlive, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

/**
 * Limits: beforeAll 90 s (one build, expected 10 s), the test 60 s (the start and the stop, each expected under 5 s,
 * and a wait of 10 s for the request), afterEach 60 s (one stop wait of 10 s).
 */
const BUILD_MS = 90_000
const RUN_MS = 60_000
const HOOK_MS = 60_000
const WAIT_MS = 10_000
const FETCH_MS = 10_000

const GOLD = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'workbench-app',
  'tests',
  'fixtures',
  'image-types',
  'gold.jpg',
)

let build: RunBuild
let gold = new Uint8Array()
const started: RunningProduct[] = []

beforeAll(async () => {
  gold = new Uint8Array(await readFile(GOLD))
  build = await makeRunBuild({
    asset: true,
    assetOptions: { name: 'gold.jpg', file: gold, hash: hashOf(gold), hidden: [] },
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

describe('run.mjs serves the bytes of a JPEG asset', () => {
  it('answers 200 with image/jpeg and the same bytes', { timeout: RUN_MS }, async () => {
    const product = runProduct(build.folder, ['--port', '0'], { exitMs: WAIT_MS })
    started.push(product)
    await until(
      () => linkOf(product.output()) !== undefined,
      () => product.output(),
      WAIT_MS,
    )
    const origin = new URL(linkOf(product.output()) ?? '').origin.replace('ws:', 'http:')

    const answer = await fetch(`${origin}/bytes/${hashOf(gold)}`, { signal: AbortSignal.timeout(FETCH_MS) })

    expect(await readFile(join(build.folder, 'model', 'assets', 'gold.jpg'))).toEqual(Buffer.from(gold))
    expect(answer.status).toBe(200)
    expect(answer.headers.get('content-type')).toBe('image/jpeg')
    expect(new Uint8Array(await answer.arrayBuffer())).toEqual(gold)
    product.signalGroup('SIGINT')
    expect(await product.exit).toBe(0)
  })
})
