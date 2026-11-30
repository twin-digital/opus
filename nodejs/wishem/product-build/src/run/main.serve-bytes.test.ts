// @vitest-environment node
// Real `run.mjs` of builds with an asset (`H1`, the asset file) and an entity (`H2`, `bytes/<H2>`), on port 0.
// Limits: beforeAll 90 s (two builds, the page build is the longer one), each test 60 s (waits of 10 s each),
// the restart test 90 s (seven waits), afterEach 60 s (two stop waits of 10 s).
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { connectLink } from '@thrashplay/wishem-hub'
import type { LinkClient, RemotePort } from '@thrashplay/wishem-hub'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { RING, RING2, RING2_HASH, RING_HASH } from './asset-product.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, constructPid, copyBuild, groupAlive, linkOf, runProduct, until } from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 90_000
const RUN_MS = 60_000
const RESTART_MS = 90_000
const HOOK_MS = 60_000
const WAIT_MS = 10_000
const FETCH_MS = 10_000

let withPage: RunBuild
let noPage: RunBuild
const started: RunningProduct[] = []
const clients: LinkClient[] = []

beforeAll(async () => {
  withPage = await makeRunBuild({ asset: true, entityHash: RING2_HASH, page: true })
  noPage = await makeRunBuild({ asset: true, entityHash: RING2_HASH })
}, BUILD_MS)

afterAll(async () => {
  await withPage.dispose()
  await noPage.dispose()
})

afterEach(async () => {
  for (const client of clients.splice(0)) {
    client.close()
  }
  for (const product of started) {
    product.signalGroup('SIGTERM')
    await product.exit.catch(() => undefined)
  }
  await cleanupRuns()
  expect(started.splice(0).filter(groupAlive)).toEqual([])
}, HOOK_MS)

const start = async (folder: string, port = 0) => {
  const product = runProduct(folder, ['--port', String(port)], { exitMs: WAIT_MS })
  started.push(product)
  await until(
    () => linkOf(product.output()) !== undefined,
    () => product.output(),
    WAIT_MS,
  )
  const origin = new URL(linkOf(product.output()) ?? '').origin.replace('ws:', 'http:')
  return { product, origin }
}

const get = (origin: string, path: string) => fetch(`${origin}${path}`, { signal: AbortSignal.timeout(FETCH_MS) })

const stop = async (product: RunningProduct) => {
  product.signalGroup('SIGINT')
  expect(await product.exit).toBe(0)
}

/** Replaces a file through a temporary file. */
const replace = async (file: string, data: Uint8Array) => {
  const temporary = join(file, '..', '.replace.tmp')
  await writeFile(temporary, data)
  await rename(temporary, file)
}

describe('run.mjs serves the bytes of its build', () => {
  it('serves H1 and H2 beside the page, under the permission model', { timeout: RUN_MS }, async () => {
    const { product, origin } = await start(withPage.folder)

    const first = await get(origin, `/bytes/${RING_HASH}`)
    const second = await get(origin, `/bytes/${RING2_HASH}`)
    const page = await get(origin, '/')

    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toBe('image/png')
    expect(first.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(RING)
    expect(second.status).toBe(200)
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(RING2)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    const pid = constructPid(product)
    expect(pid).toBeDefined()
    const flags = (await readFile(`/proc/${String(pid)}/cmdline`, 'utf8')).split('\0')
    expect(flags).toContain('--permission')
    await stop(product)
  })

  it('serves H1 and H2 of a build with no page, and 404 for the page', { timeout: RUN_MS }, async () => {
    const { product, origin } = await start(noPage.folder)

    const first = await get(origin, `/bytes/${RING_HASH}`)
    const second = await get(origin, `/bytes/${RING2_HASH}`)
    const page = await get(origin, '/')

    expect(first.status).toBe(200)
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(RING)
    expect(second.status).toBe(200)
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(RING2)
    expect(page.status).toBe(404)
    await stop(product)
  })

  it('gives 404 for a changed asset file, and 200 after its restore', { timeout: RUN_MS }, async () => {
    const folder = await copyBuild(noPage.folder)
    const file = join(folder, 'model', 'assets', 'ring.png')
    const { product, origin } = await start(folder)

    await replace(file, RING2)
    const changed = await get(origin, `/bytes/${RING_HASH}`)
    await replace(file, RING)
    const restored = await get(origin, `/bytes/${RING_HASH}`)

    expect(changed.status).toBe(404)
    expect(restored.status).toBe(200)
    expect(new Uint8Array(await restored.arrayBuffer())).toEqual(RING)
    await stop(product)
  })

  it('gives the open page the bytes after a restart at the same port', { timeout: RESTART_MS }, async () => {
    const first = await start(withPage.folder)
    const port = Number(new URL(first.origin).port)
    let ports: readonly RemotePort[] = []
    let linked: (() => void) | undefined
    let linkCount = 0
    const firstLink = new Promise<void>((resolve) => (linked = resolve))
    const page = connectLink({
      url: `ws://127.0.0.1:${String(port)}/link`,
      createSocket: (url) => new WebSocket(url),
      subsystems: [{ prefix: 'guide-page', kind: 'output' }],
      firstDelayMs: 50,
      maxDelayMs: 200,
      onLink: (next) => {
        ports = next
        linkCount += 1
        linked?.()
      },
    })
    clients.push(page)
    await waitFor(firstLink, 'the first link')
    expect(linkCount).toBe(1)
    expect(ports).toHaveLength(1)
    const nextLink = new Promise<void>((resolve) => (linked = resolve))

    await stop(first.product)
    const second = await start(withPage.folder, port)
    await waitFor(nextLink, 'the link after the restart')

    expect(linkCount).toBe(2)
    expect(Object.keys(ports[0]?.read() ?? {})).toContain('bytes')
    const response = await fetch(`${second.origin}/bytes/${RING_HASH}`, {
      cache: 'reload',
      signal: AbortSignal.timeout(FETCH_MS),
    })
    expect(response.status).toBe(200)
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING)
    await stop(second.product)
  })
})

/** Waits for a promise of the test, with its own limit. */
const waitFor = async (promise: Promise<void>, label: string) => {
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no ${label} within ${String(WAIT_MS)} ms`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
