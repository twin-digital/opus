// @vitest-environment node
// One build in beforeAll (measured: under 1 s). Limits: beforeAll 20 s, one test of 40 s (waits of 10 s each: the line
// of the address, the welcome, and the end of the process).
import { readFile } from 'node:fs/promises'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { RING, RING_HASH } from './asset-product.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, connect, constructPid, groupAlive, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 20_000
const RUN_MS = 40_000
const WAIT_MS = 10_000

let asset: RunBuild
const started: RunningProduct[] = []

beforeAll(async () => {
  asset = await makeRunBuild({ asset: true })
}, BUILD_MS)

afterAll(async () => {
  await asset.dispose()
})

afterEach(async () => {
  for (const product of started) {
    product.signalGroup('SIGTERM')
    await product.exit.catch(() => undefined)
  }
  await cleanupRuns()
  expect(started.splice(0).filter(groupAlive)).toEqual([])
})

describe('run.mjs of a build with an asset', () => {
  it('gives the client of the link the byte index of bytes.json', { timeout: RUN_MS }, async () => {
    const product = runProduct(asset.folder, ['--port', '0'], { exitMs: WAIT_MS })
    started.push(product)
    await until(
      () => linkOf(product.output()) !== undefined,
      () => product.output(),
      WAIT_MS,
    )

    let welcomeTimer: NodeJS.Timeout | undefined
    const link = await Promise.race([
      connect(linkOf(product.output()) ?? ''),
      new Promise<never>((_resolve, reject) => {
        welcomeTimer = setTimeout(() => {
          reject(new Error(`no welcome:\n${product.output()}`))
        }, WAIT_MS)
      }),
    ]).finally(() => {
      clearTimeout(welcomeTimer)
    })

    const parts = link.ports.viewer.read()
    expect(Object.keys(parts).sort()).toEqual(['bytes', 'store', 'time', 'update'])
    expect(parts.bytes).toEqual({ [RING_HASH]: { mediaType: 'image/png', size: RING.length, width: 2, height: 2 } })
    expect(JSON.stringify(parts.store)).toContain(RING_HASH)
    const pid = constructPid(product)
    expect(pid).toBeDefined()
    expect((await readFile(`/proc/${String(pid)}/cmdline`, 'utf8')).split('\0')).toContain('--permission')
    product.signalGroup('SIGINT')
    expect(await product.exit).toBe(0)
  })
})
