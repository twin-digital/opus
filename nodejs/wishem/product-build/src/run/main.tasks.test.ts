// @vitest-environment node
// Real `run.mjs` of builds with tasks. Each fixture builds one time in beforeAll (measured: under 10 s).
// Limits: build 30 s, start of run.mjs 15 s (measured: 3 s), each task wait 10 s (measured: 2 s), test 90 s.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, FAKE_PNG, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { RecordedInput, RemoteLink } from '@thrashplay/wishem-hub'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  cleanupRuns,
  connectWithInput,
  groupAlive,
  linkOf,
  pidAlive,
  runProduct,
  taskProcessPid,
  until,
} from './run-process.js'
import type { RunningProduct } from './run-process.js'
import { makeTaskBuild, TASK_ASSET_HASH, TASK_COMPONENT, TASK_NOTE, TASK_PICTURE } from './task-build.js'

const BUILD_MS = 30_000
const START_MS = 15_000
const TASK_MS = 10_000
const TEST_MS = 90_000
const KEY = 'fake-key-5f2c'
const major = Number(process.versions.node.split('.')[0])

let service: FakeImageService
let noAsset: RunBuild
let withAsset: RunBuild
let sample: RunBuild
const started: RunningProduct[] = []

beforeAll(async () => {
  service = await startFakeImageService({ key: KEY })
  const url = `${service.url}${FAKE_IMAGE_PATH}`
  noAsset = await makeTaskBuild({ asset: false, url, key: KEY })
}, BUILD_MS)

beforeAll(async () => {
  withAsset = await makeTaskBuild({ asset: true, url: `${service.url}${FAKE_IMAGE_PATH}`, key: KEY })
}, BUILD_MS)

beforeAll(async () => {
  sample = await makeRunBuild()
}, BUILD_MS)

afterAll(async () => {
  service.release()
  await service.close()
  await Promise.all([noAsset.dispose(), withAsset.dispose(), sample.dispose()])
})

afterEach(async () => {
  for (const product of started) {
    product.signalGroup('SIGTERM')
    await product.exit.catch(() => undefined)
  }
  await cleanupRuns()
  expect(started.splice(0).filter(groupAlive)).toEqual([])
})

interface Applied {
  items: RecordedInput[]
  until(predicate: (input: RecordedInput) => boolean): Promise<RecordedInput>
}

/**
 * Collects the inputs that the hub applies. A wait ends at the first input that matches, also an earlier one.
 */
const collect = (link: RemoteLink): Applied => {
  const items: RecordedInput[] = []
  const waiting: { predicate: (input: RecordedInput) => boolean; resolve: (input: RecordedInput) => void }[] = []
  link.ports.viewer.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    items.push(event.input)
    for (const wait of waiting.filter((candidate) => candidate.predicate(event.input))) {
      waiting.splice(waiting.indexOf(wait), 1)
      wait.resolve(event.input)
    }
  })
  return {
    items,
    until: (predicate) => {
      const found = items.find(predicate)
      if (found !== undefined) {
        return Promise.resolve(found)
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`no matching input in ${TASK_MS} ms: ${items.map((input) => input.type).join(', ')}`))
        }, TASK_MS)
        waiting.push({
          predicate,
          resolve: (input) => {
            clearTimeout(timer)
            resolve(input)
          },
        })
      })
    },
  }
}

const names = async (folder: string) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

const open = async (build: RunBuild) => {
  const product = runProduct(build.folder, ['--port', '0'], { exitMs: START_MS })
  started.push(product)
  await until(
    () => linkOf(product.output()) !== undefined,
    () => product.output(),
    START_MS,
  )
  const linkUrl = linkOf(product.output()) ?? ''
  const link = await connectWithInput(linkUrl)
  const send = (name: string, values?: Record<string, number>) =>
    link.ports.input.submit({
      type: 'update/send',
      payload: { component: TASK_COMPONENT, name, ...(values === undefined ? {} : { values }) },
    })
  return { product, link, applied: collect(link), send, http: linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '') }
}

const fieldOf = (link: RemoteLink, field: string): unknown => {
  const store = link.ports.viewer.read().store as {
    entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
  }
  return store.entities[0]?.components.find((component) => component.id === TASK_COMPONENT)?.fields[field]
}

const bytesAt = async (http: string, hash: string): Promise<{ status: number; data: Uint8Array }> => {
  const response = await fetch(`${http}/bytes/${hash}`, { signal: AbortSignal.timeout(TASK_MS) })
  return { status: response.status, data: new Uint8Array(await response.arrayBuffer()) }
}

describe('run.mjs of a build with a task and no asset', () => {
  it(
    'starts no task process before the first task, applies the result, and serves the bytes from memory',
    { timeout: TEST_MS },
    async () => {
      const before = await names(noAsset.folder)
      const { product, link, applied, send, http } = await open(noAsset)
      expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['bytes', 'store', 'tasks', 'time', 'update'])
      expect(link.ports.viewer.read().bytes).toEqual({})
      expect(taskProcessPid(product)).toBeUndefined()

      expect(await send('put')).toMatchObject({ ok: true })
      expect((await applied.until((input) => input.type === 'tasks/result')).payload).not.toHaveProperty('error')

      const hash = fieldOf(link, TASK_PICTURE)
      expect(hash).toMatch(/^sha256-[0-9a-f]{64}$/)
      expect(link.ports.viewer.read().bytes).toEqual({
        [hash as string]: { mediaType: 'application/octet-stream', size: 3 },
      })
      expect(taskProcessPid(product)).toBeDefined()
      const served = await bytesAt(http, hash as string)
      expect(served.status).toBe(200)
      expect(Array.from(served.data)).toEqual([1, 2, 3])
      expect(await names(noAsset.folder)).toEqual(before)

      product.signalGroup('SIGINT')
      expect(await product.exit).toBe(0)
      expect(await names(noAsset.folder)).toEqual(before)
    },
  )

  it('gives a task a frozen null-prototype object of values', { timeout: TEST_MS }, async () => {
    const { link, applied, send } = await open(noAsset)
    const seenFor = async (values?: Record<string, number>): Promise<unknown> => {
      const sent = await send('inspect', values)
      expect(sent).toMatchObject({ ok: true })
      const seq = sent.ok ? sent.seq : Number.POSITIVE_INFINITY
      await applied.until((input) => input.type === 'tasks/result' && input.seq > seq)
      return JSON.parse(String(fieldOf(link, TASK_NOTE)))
    }
    const seen = { nullPrototype: true, frozen: true, toString: 'undefined' }

    expect(await seenFor({ size: 64 })).toEqual({ ...seen, values: { size: 64 } })
    expect(await seenFor()).toEqual({ ...seen, values: {} })
  })

  it('kills the task process of a blocked task when run.mjs is killed', { timeout: TEST_MS }, async () => {
    const { product, applied, send } = await open(noAsset)

    expect(await send('block')).toMatchObject({ ok: true })
    await applied.until((input) => input.type === 'tasks/progress')
    const pid = taskProcessPid(product)
    expect(pid).toBeDefined()

    process.kill(product.child.pid ?? 0, 'SIGKILL')
    await until(
      () => !pidAlive(pid ?? 0),
      () => `the task process ${String(pid)} is alive`,
      TASK_MS,
    )
  })
})

describe('run.mjs of a build with a task and an asset', () => {
  it(
    'runs a task against the fake service, adds the entry, and serves the bytes of the asset and of the task',
    { timeout: TEST_MS },
    async (context) => {
      if (major < 25) {
        context.skip('Node.js 24 has no network permission.')
      }
      const before = await names(withAsset.folder)
      const { product, link, applied, send, http } = await open(withAsset)
      expect(Object.keys(link.ports.viewer.read().bytes as object)).toEqual([TASK_ASSET_HASH])
      expect(taskProcessPid(product)).toBeUndefined()

      expect(await send('fetch')).toMatchObject({ ok: true })
      expect((await applied.until((input) => input.type === 'tasks/result')).payload).not.toHaveProperty('error')

      expect(fieldOf(link, TASK_PICTURE)).toBe(FAKE_PNG_HASH)
      expect(fieldOf(link, TASK_NOTE)).toBeUndefined()
      expect(service.requests()).toHaveLength(1)
      const entries = link.ports.viewer.read().bytes as Record<string, unknown>
      expect(Object.keys(entries).sort()).toEqual([FAKE_PNG_HASH, TASK_ASSET_HASH].sort())
      expect(entries[FAKE_PNG_HASH]).toEqual({ mediaType: 'image/png', size: FAKE_PNG.length })
      const served = await bytesAt(http, FAKE_PNG_HASH)
      expect(served.status).toBe(200)
      expect(served.data).toEqual(FAKE_PNG)
      expect((await bytesAt(http, TASK_ASSET_HASH)).status).toBe(200)
      expect(await names(withAsset.folder)).toEqual(before)
      expect(await readFile(join(withAsset.folder, 'bytes.json'), 'utf8')).not.toContain(FAKE_PNG_HASH)
    },
  )
})

describe('run.mjs of a build with no task', () => {
  it('starts no task process', { timeout: TEST_MS }, async () => {
    const { product, link } = await open(sample)

    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
    expect(taskProcessPid(product)).toBeUndefined()
  })
})
