import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, FAKE_PNG, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { Model } from '@thrashplay/wishem-core'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { runTask } from '@thrashplay/wishem-update/run-task'
import type { TaskOutcome } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { COMPONENT, ENTITY, copyTaskScripts, requestOf } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const KEY = 'fake-key-5f2c'
const major = Number(process.versions.node.split('.')[0])

/** The limit of a test: at least 3 times its expected time of less than 5 seconds. */
const TEST_MS = 30_000
/** The limit of one wait: shorter than the limit of the test. */
const WAIT_MS = 20_000

const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
const SPRITE = 'ct_33333333-3333-4333-8333-333333333333'
const TARGET_FIELD = 'fld_44444444-4444-4444-8444-444444444444'
const SPRITE_NAME = 'fld_55555555-5555-4555-8555-555555555555'
const C_SPRITE = 'c_33333333-3333-4333-8333-333333333333'

/** A workbench model whose component refers to a component of the product model. */
const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: WIDGET,
      label: 'Widget',
      fields: [{ id: TARGET_FIELD, label: 'target', type: 'component', requires: [{ name: 'name', type: 'string' }] }],
    },
  ],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [{ id: COMPONENT, type: WIDGET, enabled: true, fields: { [TARGET_FIELD]: C_SPRITE } }],
    },
  ],
}

const product: Model = {
  assets: [],
  definitions: [{ id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_NAME, label: 'name', type: 'string' }] }],
  entities: [
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [SPRITE_NAME]: 'slime' } }],
    },
  ],
}

/** Rejects when `promise` is not settled in `ms` milliseconds. */
const within = async <T>(promise: Promise<T>, ms = WAIT_MS): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no result in ${ms} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

interface Puts {
  data: Uint8Array
  mediaType: string
}

/** A fake byte service: `put` keeps the data under a fixed hash, `get` reads it. */
const fakeBytes = (puts: Puts[] = []): (() => Promise<TaskBytes>) => {
  const held = new Map<string, Uint8Array>()
  return () =>
    Promise.resolve({
      put: (data, mediaType) => {
        puts.push({ data, mediaType })
        const hash = `sha256-fake-${puts.length}`
        held.set(hash, data)
        return Promise.resolve(hash)
      },
      get: (hash) => Promise.resolve(held.get(hash)),
    })
}

describe('a task process', () => {
  const processes: TaskProcess[] = []
  const folders: string[] = []
  let service: FakeImageService | undefined

  const folderOf = (): string => {
    const folder = copyTaskScripts()
    folders.push(folder)
    return folder
  }

  const start = (folder: string, options: Partial<Parameters<typeof startTaskProcess>[0]> = {}): TaskProcess => {
    const task = startTaskProcess({ folder, bytes: fakeBytes(), onLine: () => undefined, ...options })
    processes.push(task)
    return task
  }

  const run = async (
    task: TaskProcess,
    folder: string,
    type: string,
    props: Record<string, string> = {},
  ): Promise<TaskOutcome> =>
    within(task.execute(await requestOf(folder, type, props), new AbortController().signal, () => undefined))

  afterEach(async () => {
    try {
      service?.release()
      await service?.close()
      service = undefined
      for (const task of processes.splice(0)) {
        await task.close()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const folder of folders.splice(0)) {
        for (const pid of processesOf(folder)) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // The process is gone.
          }
        }
        rmSync(folder, { recursive: true, force: true })
      }
    }
  }, TEST_MS)

  it(
    'fetches from the service and puts the PNG through bytes',
    async (context) => {
      if (major < 25) {
        context.skip('Node.js 24 has no network permission.')
      }
      service = await startFakeImageService({ key: KEY })
      const folder = folderOf()
      const puts: Puts[] = []
      const progress: string[] = []
      const task = start(folder, { bytes: fakeBytes(puts) })
      const outcome = await within(
        task.execute(
          await requestOf(folder, 'fetch', { url: `${service.url}${FAKE_IMAGE_PATH}`, key: KEY }),
          new AbortController().signal,
          (message) => progress.push(message),
        ),
      )
      expect(outcome).toEqual({ result: { image: 'sha256-fake-1' } })
      expect(puts).toHaveLength(1)
      expect(puts[0]?.mediaType).toBe('image/png')
      expect(Buffer.from(puts[0]?.data ?? []).equals(Buffer.from(FAKE_PNG))).toBe(true)
      expect(service.requests()).toHaveLength(1)
      expect(progress).toEqual(['fetching'])
    },
    TEST_MS,
  )

  it(
    'puts and gets bytes through the parent, and passes a failed put to the task',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      expect(await run(task, folder, 'put-get')).toEqual({
        result: { hash: 'sha256-fake-1', back: [1, 2, 3], none: null },
      })
      const failing = start(folder, {
        bytes: () =>
          Promise.resolve({
            put: () => Promise.reject(new Error('The bytes are larger than 32 MiB.')),
            get: () => Promise.resolve(undefined),
          }),
      })
      expect(await run(failing, folder, 'put-fails')).toEqual({
        result: { caught: 'The bytes are larger than 32 MiB.' },
      })
    },
    TEST_MS,
  )

  it(
    'starts the process at the first execute and not before',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      expect(processesOf(folder)).toEqual([])
      const outcome = await run(task, folder, 'pid')
      expect(outcome).toEqual({ result: { pid: expect.any(Number) as number } })
      expect(processesOf(folder)).toContain((outcome as { result: { pid: number } }).result.pid)
    },
    TEST_MS,
  )

  it(
    'keeps the process for the next task',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      const first = await run(task, folder, 'pid')
      const second = await run(task, folder, 'pid')
      expect(second).toEqual(first)
    },
    TEST_MS,
  )

  it(
    'aborts the fetch of a stopped task and keeps the process',
    async () => {
      service = await startFakeImageService({ key: KEY })
      service.hold()
      const folder = folderOf()
      const task = start(folder)
      const before = await run(task, folder, 'pid')
      const arrived = service.nextRequest()
      const controller = new AbortController()
      const props = { url: `${service.url}${FAKE_IMAGE_PATH}`, key: KEY }
      const outcome = task.execute(await requestOf(folder, 'fetch', props), controller.signal, () => undefined)
      await within(arrived)
      controller.abort()
      const result = await within(outcome)
      expect(result).toEqual({ error: expect.stringMatching(/abort/i) as string })
      expect(await run(task, folder, 'pid')).toEqual(before)
    },
    TEST_MS,
  )

  it(
    'kills a process that gives no done after stop in stopMs',
    async () => {
      const folder = folderOf()
      const task = start(folder, { stopMs: 300 })
      const controller = new AbortController()
      const request = await requestOf(folder, 'block')
      let outcome: Promise<TaskOutcome> | undefined
      const blocking = new Promise<void>((resolve) => {
        outcome = task.execute(request, controller.signal, () => {
          resolve()
        })
      })
      await within(blocking)
      controller.abort()
      const ended = await within(outcome ?? Promise.reject(new Error('no task')))
      expect(ended).toEqual({ error: 'The task process ended (SIGKILL).' })
      expect(await untilNone(folder, 9000)).toEqual([])
    },
    TEST_MS,
  )

  it(
    'fails an open task when the process ends, and starts a new process for the next task',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      const first = (await run(task, folder, 'pid')) as { result: { pid: number } }
      expect(await run(task, folder, 'die')).toEqual({ error: 'The task process ended (SIGKILL).' })
      const second = (await run(task, folder, 'pid')) as { result: { pid: number } }
      expect(second.result.pid).not.toBe(first.result.pid)
    },
    TEST_MS,
  )

  it(
    'fails with the error of the changed code when the digest is not in the folder, and runs a held digest',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      const request = await requestOf(folder, 'version')
      expect(await within(task.execute(request, new AbortController().signal, () => undefined))).toEqual({
        result: { version: 1 },
      })

      const other = { ...request, mark: { ...request.mark, digest: 'sha256-not-in-the-folder' } }
      expect(await within(task.execute(other, new AbortController().signal, () => undefined))).toEqual({
        error: 'The code of the script Widget changed before the task ran.',
      })

      // An edit of the folder gives a new digest, which the process loads. The old digest still runs the old code.
      const file = join(folder, 'Widget.ts')
      writeFileSync(file, readFileSync(file, 'utf8').replace('version: 1', 'version: 2'))
      const edited = await requestOf(folder, 'version')
      expect(edited.mark.digest).not.toBe(request.mark.digest)
      expect(await within(task.execute(edited, new AbortController().signal, () => undefined))).toEqual({
        result: { version: 2 },
      })
      expect(await within(task.execute(request, new AbortController().signal, () => undefined))).toEqual({
        result: { version: 1 },
      })
    },
    TEST_MS,
  )

  it(
    'passes the lines of the task and drops the warning of the flag --allow-net',
    async () => {
      const folder = folderOf()
      const lines: string[] = []
      const task = start(folder, { onLine: (line) => lines.push(line) })
      expect(await run(task, folder, 'warn')).toEqual({ result: {} })
      await task.close()
      expect(lines).toContain('line from the task')
      expect(lines.filter((line) => /ExperimentalWarning|--trace-warnings/.test(line))).toEqual([])
    },
    TEST_MS,
  )

  it(
    'gives context.ref the target stores of the parent, as a task in the construct does',
    async () => {
      const folder = folderOf()
      const base = await requestOf(folder, 'ref')
      const request = { ...base, state: { store: workbench, product } }
      const script = (await loadScriptSet(folder)).scripts.find((candidate) => candidate.name === 'Widget')
      if (script === undefined) {
        throw new Error('The fixture has no script.')
      }
      const services = { bytes: await fakeBytes()(), signal: new AbortController().signal, progress: () => undefined }
      const inConstruct = await runTask(script, request, services, { targets: ['product'] })
      expect(inConstruct).toEqual({ result: { target: { name: 'slime' } } })

      const withTargets = start(folder, { targets: ['product'] })
      expect(await within(withTargets.execute(request, new AbortController().signal, () => undefined))).toEqual(
        inConstruct,
      )
      const without = start(folder)
      expect(await within(without.execute(request, new AbortController().signal, () => undefined))).toEqual({
        result: { target: null },
      })
    },
    TEST_MS,
  )

  it(
    'rejects a put of more than 32 MiB in the parent and does not call the byte service',
    async () => {
      const folder = folderOf()
      const puts: Puts[] = []
      const task = start(folder, { bytes: fakeBytes(puts) })
      expect(await run(task, folder, 'put-big')).toEqual({
        result: { caught: 'The bytes are larger than 32 MiB.' },
      })
      expect(puts).toEqual([])
    },
    TEST_MS,
  )
})
