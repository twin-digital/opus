import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FAKE_IMAGE_PATH, FAKE_PNG, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { Model } from '@thrashplay/wishem-core'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { runTask } from '@thrashplay/wishem-update/run-task'
import type { TaskOutcome, TaskRequest } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { COMPONENT, ENTITY, copyTaskScripts, product, requestOf, workbench } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'

const KEY = 'fake-key-5f2c'
const major = Number(process.versions.node.split('.')[0])

const SNAP = 'ct_88888888-8888-4888-8888-888888888888'
const ITEMS = 'fld_88888888-8888-4888-8888-888888888888'
const SIZE = 'fld_99999999-9999-4999-8999-999999999999'
const SNAP_PROPS = { items: ITEMS, size: SIZE }
const H1 = 'sha256-in-1'
const H2 = 'sha256-in-2'
const H3 = 'sha256-in-3'
/**
 * The limit of one run of `Snap`: more than 3 times its expected time of less than 3 seconds.
 */
const SNAP_WAIT_MS = 10_000
/**
 * Above the sum of the limits of each test of `Snap`: at most 5 runs of 10 s.
 */
const SNAP_TEST_MS = 60_000
const CHILD_MODULE = new URL('../dist/task-process-child.js', import.meta.url).href

const SNAP_HANDLER = `async ({ items }, { eachImage }) => ({
    items: await eachImage(items, (data) => ({ image: new Uint8Array([...data, 9]) })),
  })`

const SNAP_SCRIPT = `export default {
  snap: ${SNAP_HANDLER},
  die: () => {
    process.kill(process.pid, 'SIGKILL')
  },
}
`

/**
 * Returns 7 s after the stop: after the default stopMs, and in the 10 s wait of a partial task.
 */
const LATE_SCRIPT = `export default {
  late: (_props, { signal, progress }) =>
    new Promise((resolve) => {
      signal.addEventListener('abort', () => setTimeout(() => resolve({ late: true }), 7000))
      progress('waiting')
    }),
  never: (_props, { progress }) =>
    new Promise(() => {
      progress(String(process.pid))
    }),
  soon: (_props, { signal, progress }) =>
    new Promise((resolve) => {
      signal.addEventListener('abort', () => setTimeout(() => resolve({ soon: true }), 2000))
      progress(String(process.pid))
    }),
  slow: () => new Promise((resolve) => setTimeout(() => resolve({ pid: process.pid }), 4000)),
  who: () => ({ pid: process.pid }),
  forge: () => {
    process.send({ t: 'done', task: 1, outcome: { result: { forged: true } } })
    return new Promise((resolve) => setTimeout(() => resolve({ pid: process.pid }), 500))
  },
}
`
/**
 * The limit of the outcome after a stop: at least 3 times the expected time of at most 13 s.
 */
const STOPPED_WAIT_MS = 40_000
/**
 * Above the sum of the limits of one test of `Late`.
 */
const LATE_TEST_MS = 90_000
/**
 * The limit of one run of a handler of `Late` that needs at most 4 s and a new process.
 */
const LATE_RUN_MS = 20_000

/**
 * An entry whose set has no digests, as the set of a build.
 */
const NO_DIGESTS_ENTRY = `import { serveTasks } from '${CHILD_MODULE}'

const script = {
  name: 'Snap',
  componentType: '${SNAP}',
  props: ${JSON.stringify(SNAP_PROPS)},
  handlers: { snap: ${SNAP_HANDLER} },
}
serveTasks(() => Promise.resolve({ scripts: [script], digests: {}, digest: '' }))
`

/**
 * An entry that sends the props of the mark as members of a success outcome.
 */
const ECHO_ENTRY = `process.on('message', (message) => {
  if (message.t === 'run') {
    process.send({ t: 'done', task: message.task, outcome: { result: { ok: true }, ...message.request.mark.props } })
  }
})
process.on('disconnect', () => process.exit(0))
`

/**
 * A byte service that records the hash of each get.
 */
const countingBytes =
  (gets: string[]): (() => Promise<TaskBytes>) =>
  () =>
    Promise.resolve({
      put: (data) => Promise.resolve(`sha256-out-${Buffer.from(data).toString('hex')}`),
      get: (hash) => {
        gets.push(hash)
        return Promise.resolve(new TextEncoder().encode(hash))
      },
    })

/**
 * The hash that `countingBytes` gives for the image that `Snap` makes of `hash`.
 */
const snapped = (hash: string): string => `sha256-out-${Buffer.from([...Buffer.from(hash), 9]).toString('hex')}`

/**
 * The success outcome of `Snap` for the input images `hashes`.
 */
const snapOutcome = (hashes: string[], run: number, cached: number) => ({
  result: { items: hashes.map((hash) => ({ image: snapped(hash), notes: {} })) },
  images: { run, cached },
})

/**
 * The request for the event `type` of `Snap` on the input images `hashes`.
 */
const snapRequest = async (folder: string, hashes: string[], type = 'snap'): Promise<TaskRequest> => {
  const base = await requestOf(folder, type, {}, 1, 'Snap')
  const items = hashes.map((image) => ({ image, notes: {} }))
  const model: Model = {
    assets: [],
    definitions: [
      {
        id: SNAP,
        label: 'Snap',
        fields: [
          { id: ITEMS, label: 'items', type: 'image-list' },
          { id: SIZE, label: 'size', type: 'number' },
        ],
      },
    ],
    entities: [{ id: ENTITY, enabled: true, components: [{ id: COMPONENT, type: SNAP, enabled: true, fields: {} }] }],
  }
  return { ...base, mark: { ...base.mark, props: { items, size: 4 } }, state: { store: model } }
}

/**
 * The limit of a test: at least 3 times its expected time of less than 5 seconds.
 */
const TEST_MS = 30_000
/**
 * The limit of one wait: shorter than the limit of the test.
 */
const WAIT_MS = 20_000

/**
 * Rejects when `promise` is not settled in `ms` milliseconds.
 */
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

/**
 * A fake byte service: `put` keeps the data under a fixed hash, `get` reads it.
 */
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

  const snapFolder = (): string => {
    const folder = folderOf()
    writeFileSync(join(folder, 'Snap.ts'), SNAP_SCRIPT)
    writeFileSync(join(folder, 'Snap.script.json'), JSON.stringify({ componentType: SNAP, props: SNAP_PROPS }))
    return folder
  }

  const execute = (task: TaskProcess, request: TaskRequest): Promise<TaskOutcome> =>
    within(
      task.execute(request, new AbortController().signal, () => undefined),
      SNAP_WAIT_MS,
    )

  it(
    'reads the props of a component of a second script of the loaded set',
    async () => {
      const folder = snapFolder()
      const WIDGET = 'ct_11111111-1111-4111-8111-111111111111'
      const URL_FIELD = 'fld_11111111-1111-4111-8111-111111111111'
      const PEEK = 'ct_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      const OUT = 'fld_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      const OTHER = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      const NONE = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      writeFileSync(
        join(folder, 'Peek.ts'),
        `export default {
  peek: (_props, { component }) => ({
    out: JSON.stringify([component('${OTHER}')?.props?.url ?? null, component('${NONE}')?.props ?? null]),
  }),
}
`,
      )
      writeFileSync(join(folder, 'Peek.script.json'), JSON.stringify({ componentType: PEEK, props: { out: OUT } }))
      const base = await requestOf(folder, 'peek', {}, 1, 'Peek')
      const model: Model = {
        assets: [],
        definitions: [
          { id: PEEK, label: 'Peek', fields: [{ id: OUT, label: 'out', type: 'string' }] },
          { id: WIDGET, label: 'Widget', fields: [{ id: URL_FIELD, label: 'url', type: 'string' }] },
          { id: 'ct_dddddddd-dddd-4ddd-8ddd-dddddddddddd', label: 'Bare', fields: [] },
        ],
        entities: [
          {
            id: ENTITY,
            enabled: true,
            components: [
              { id: COMPONENT, type: PEEK, enabled: true, fields: {} },
              { id: OTHER, type: WIDGET, enabled: true, fields: { [URL_FIELD]: 'http://widget.test' } },
              { id: NONE, type: 'ct_dddddddd-dddd-4ddd-8ddd-dddddddddddd', enabled: true, fields: {} },
            ],
          },
        ],
      }
      const task = start(folder)
      expect(await execute(task, { ...base, state: { store: model } })).toEqual({
        result: { out: JSON.stringify(['http://widget.test', null]) },
      })
    },
    SNAP_TEST_MS,
  )

  it(
    'keeps the results of eachImage from one run to the next',
    async () => {
      const folder = snapFolder()
      const gets: string[] = []
      const task = start(folder, { bytes: countingBytes(gets) })
      expect(await execute(task, await snapRequest(folder, [H1, H2]))).toEqual(snapOutcome([H1, H2], 2, 0))
      expect(gets.splice(0)).toEqual([H1, H2])
      expect(await execute(task, await snapRequest(folder, [H1, H2, H3]))).toEqual(snapOutcome([H1, H2, H3], 1, 2))
      expect(gets).toEqual([H3])
    },
    SNAP_TEST_MS,
  )

  it(
    'starts a new process with an empty cache',
    async () => {
      const folder = snapFolder()
      const gets: string[] = []
      const task = start(folder, { bytes: countingBytes(gets) })
      expect(await execute(task, await snapRequest(folder, [H1, H2]))).toEqual(snapOutcome([H1, H2], 2, 0))
      expect(await execute(task, await snapRequest(folder, [], 'die'))).toEqual({
        error: 'The task process ended (SIGKILL).',
      })
      gets.length = 0
      expect(await execute(task, await snapRequest(folder, [H1, H2, H3]))).toEqual(snapOutcome([H1, H2, H3], 3, 0))
      expect(gets).toEqual([H1, H2, H3])
    },
    SNAP_TEST_MS,
  )

  it(
    'uses the digest of the script of the mark as the version of the cache',
    async () => {
      const folder = snapFolder()
      const task = start(folder, { bytes: countingBytes([]) })
      const first = await snapRequest(folder, [H1])
      expect(await execute(task, first)).toEqual(snapOutcome([H1], 1, 0))

      // An edit of another script changes the digest of the set only.
      const widget = join(folder, 'Widget.ts')
      writeFileSync(widget, readFileSync(widget, 'utf8').replace('version: 1', 'version: 2'))
      const second = await snapRequest(folder, [H1])
      expect(second.mark.digest).not.toBe(first.mark.digest)
      expect(await execute(task, second)).toEqual(snapOutcome([H1], 0, 1))

      writeFileSync(join(folder, 'Snap.ts'), `${SNAP_SCRIPT}// edited\n`)
      expect(await execute(task, await snapRequest(folder, [H1]))).toEqual(snapOutcome([H1], 1, 0))
    },
    SNAP_TEST_MS,
  )

  it(
    'keeps no cache for a set with no digests',
    async () => {
      const folder = snapFolder()
      const requests = [await snapRequest(folder, [H1, H2]), await snapRequest(folder, [H1, H2, H3])]
      const entry = join(folder, 'no-digests-entry.mjs')
      writeFileSync(entry, NO_DIGESTS_ENTRY)
      const gets: string[] = []
      const task = start(folder, { bytes: countingBytes(gets), entry, execArgv: [] })
      const outcomes: TaskOutcome[] = []
      for (const request of requests) {
        outcomes.push(await execute(task, { ...request, mark: { ...request.mark, digest: '' } }))
      }
      expect(outcomes).toEqual([snapOutcome([H1, H2], 2, 0), snapOutcome([H1, H2, H3], 3, 0)])
      expect(gets).toEqual([H1, H2, H1, H2, H3])
    },
    SNAP_TEST_MS,
  )

  it(
    'keeps images of a done only with two integers of 0 or more',
    async () => {
      const folder = folderOf()
      const base = await requestOf(folder, 'echo')
      const entry = join(folder, 'echo-entry.mjs')
      writeFileSync(entry, ECHO_ENTRY)
      const task = start(folder, { entry, execArgv: [] })
      const outcomeFor = (images: unknown): Promise<TaskOutcome> =>
        execute(task, { ...base, mark: { ...base.mark, props: { images } as TaskRequest['mark']['props'] } })

      expect(await outcomeFor({ run: 0, cached: 2, other: 'x' })).toStrictEqual({
        result: { ok: true },
        images: { run: 0, cached: 2 },
      })
      for (const images of [{ run: -1, cached: 'x' }, { run: 1.5, cached: 0 }, { run: 1, cached: -1 }, null]) {
        expect(await outcomeFor(images)).toStrictEqual({ result: { ok: true } })
      }
    },
    SNAP_TEST_MS,
  )

  it(
    'drops images of a done that hold the value of a secret',
    async () => {
      const folder = folderOf()
      const base = await requestOf(folder, 'echo')
      const entry = join(folder, 'echo-entry.mjs')
      writeFileSync(entry, ECHO_ENTRY)
      const task = start(folder, { entry, execArgv: [], readSecrets: () => Promise.resolve({ key: '493817265012' }) })
      const props = { images: { run: 493817265012, cached: 0 } } as unknown as TaskRequest['mark']['props']

      expect(await execute(task, { ...base, mark: { ...base.mark, secrets: ['key'], props } })).toStrictEqual({
        result: { ok: true },
      })
    },
    SNAP_TEST_MS,
  )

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
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 500))
      expect(processesOf(folder)).toEqual([])
      const outcome = await run(task, folder, 'pid')
      expect(outcome).toEqual({ result: { pid: expect.any(Number) as number } })
      expect(processesOf(folder)).toContain((outcome as { result: { pid: number } }).result.pid)
    },
    TEST_MS,
  )

  /**
   * A task process whose byte service holds each request until `release`. `held` resolves at the first request.
   */
  const startHeld = (folder: string) => {
    let arrive: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      arrive = resolve
    })
    let release: () => void = () => undefined
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    const bytes = fakeBytes()
    const task = start(folder, {
      bytes: async () => {
        arrive()
        await released
        return bytes()
      },
    })
    return { task, held, release }
  }

  const executeType = async (task: TaskProcess, folder: string, type: string): Promise<TaskOutcome> =>
    task.execute(await requestOf(folder, type), new AbortController().signal, () => undefined)

  it(
    'counts the tasks that run now',
    async () => {
      const folder = folderOf()
      const { task, held, release } = startHeld(folder)
      expect(task.running).toBe(0)
      const outcome = executeType(task, folder, 'put-get')
      await within(held)
      expect(task.running).toBe(1)
      release()
      expect(await within(outcome)).toMatchObject({ result: { hash: 'sha256-fake-1' } })
      expect(task.running).toBe(0)
    },
    TEST_MS,
  )

  it(
    'closes at once on closeWhenIdle with no task',
    async () => {
      const folder = folderOf()
      const task = start(folder)
      await run(task, folder, 'pid')
      await within(task.closeWhenIdle())
      expect(await untilNone(folder, 9000)).toEqual([])
      expect(await executeType(task, folder, 'pid')).toEqual({ error: 'The task process is closed.' })
    },
    TEST_MS,
  )

  it(
    'closes on closeWhenIdle after the last task ends',
    async () => {
      const folder = folderOf()
      const { task, held, release } = startHeld(folder)
      const outcome = executeType(task, folder, 'put-get')
      await within(held)
      let closed = false
      const idle = task.closeWhenIdle().then(() => {
        closed = true
      })
      await run(task, folder, 'pid')
      expect(closed).toBe(false)
      release()
      expect(await within(outcome)).toMatchObject({ result: { hash: 'sha256-fake-1' } })
      await within(idle)
      expect(await untilNone(folder, 9000)).toEqual([])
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

  /**
   * Starts the handler `type` of `Late` as a partial task with the default `stopMs`, and stops it.
   */
  const stopLate = async (type: string) => {
    const folder = folderOf()
    writeFileSync(join(folder, 'Late.ts'), LATE_SCRIPT)
    writeFileSync(join(folder, 'Late.script.json'), JSON.stringify({ componentType: SNAP, props: {} }))
    const task = start(folder)
    const base = await requestOf(folder, type, {}, 1, 'Late')
    const request = { ...base, mark: { ...base.mark, partial: true } }
    const controller = new AbortController()
    let outcome: Promise<TaskOutcome> | undefined
    const waiting = new Promise<string>((resolve) => {
      outcome = task.execute(request, controller.signal, resolve)
    })
    const pid = Number(await within(waiting))
    const from = performance.now()
    controller.abort()
    const first = outcome ?? Promise.reject(new Error('no task'))
    return { folder, task, pid, first, from }
  }

  /**
   * The outcome of the stopped task, and the milliseconds from the stop.
   */
  const outcomeOf = async ({ first, from }: { first: Promise<TaskOutcome>; from: number }) => {
    const ended = await within(first, STOPPED_WAIT_MS)
    return { ended, after: performance.now() - from }
  }

  /**
   * Runs the handler `type` of `Late` as a task with no `partial`.
   */
  const runLate = async (task: TaskProcess, folder: string, type: string): Promise<TaskOutcome> =>
    within(
      task.execute(await requestOf(folder, type, {}, 2, 'Late'), new AbortController().signal, () => undefined),
      LATE_RUN_MS,
    )

  const isAlive = (pid: number): boolean => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  it(
    'gives the result that a partial task returns 7 s after the stop',
    async () => {
      const { ended } = await outcomeOf(await stopLate('late'))
      expect(ended).toEqual({ result: { late: true } })
    },
    LATE_TEST_MS,
  )

  it(
    'kills the process of a partial task only after the 10 s wait',
    async () => {
      const stopped = await stopLate('never')
      const { ended, after } = await outcomeOf(stopped)
      const { folder } = stopped
      expect(ended).toEqual({ error: 'The task process ended (SIGKILL).' })
      expect(after).toBeGreaterThan(10_000)
      expect(await untilNone(folder, 9000)).toEqual([])
    },
    LATE_TEST_MS,
  )

  it(
    'runs a new task in a new process while a partial task is stopping, so the kill does not fail it',
    async () => {
      const stopped = await stopLate('never')
      const { task, folder, pid } = stopped
      const first = outcomeOf(stopped)
      // eslint-disable-next-line wishem/no-fixed-wait -- the new task must start after the 10 s wait of the runner
      await new Promise((resolve) => setTimeout(resolve, 10_000))
      const second = (await runLate(task, folder, 'slow')) as { result: { pid: number } }
      expect(second).toEqual({ result: { pid: expect.any(Number) as number } })
      expect(second.result.pid).not.toBe(pid)
      const { ended, after } = await first
      expect(ended).toEqual({ error: 'The task process ended (SIGKILL).' })
      expect(after).toBeGreaterThan(10_000)
    },
    LATE_TEST_MS,
  )

  it(
    'takes no done of a task of a stopping partial process from another process',
    async () => {
      const stopped = await stopLate('never')
      const { task, folder } = stopped
      expect(await runLate(task, folder, 'forge')).toEqual({ result: { pid: expect.any(Number) as number } })
      expect((await outcomeOf(stopped)).ended).toEqual({ error: 'The task process ended (SIGKILL).' })
    },
    LATE_TEST_MS,
  )

  it(
    'kills the old process of a stopped partial task when its last task ends',
    async () => {
      const stopped = await stopLate('soon')
      const { task, folder, pid } = stopped
      const second = (await runLate(task, folder, 'who')) as { result: { pid: number } }
      expect(second.result.pid).not.toBe(pid)
      expect((await outcomeOf(stopped)).ended).toEqual({ result: { soon: true } })
      await expect.poll(() => isAlive(pid), { timeout: 9000, interval: 100 }).toBe(false)
      expect(isAlive(second.result.pid)).toBe(true)
    },
    LATE_TEST_MS,
  )

  it(
    'ends the old process of a stopping partial task at close',
    async () => {
      const stopped = await stopLate('never')
      const { task, folder, pid } = stopped
      const second = (await runLate(task, folder, 'who')) as { result: { pid: number } }
      await within(task.close(), 5000)
      expect([isAlive(pid), isAlive(second.result.pid)]).toEqual([false, false])
      expect((await outcomeOf(stopped)).ended).toEqual({ error: 'The task process ended (SIGKILL).' })
    },
    LATE_TEST_MS,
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
      const services = {
        bytes: await fakeBytes()(),
        fetch: globalThis.fetch,
        signal: new AbortController().signal,
        progress: () => undefined,
      }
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
    'accepts a put of exactly 32 MiB and rejects 32 MiB + 1',
    async () => {
      const folder = folderOf()
      const puts: Puts[] = []
      const task = start(folder, { bytes: fakeBytes(puts) })
      expect(await run(task, folder, 'put-exact')).toEqual({ result: { caught: null } })
      expect(puts.map((put) => put.data.byteLength)).toEqual([32 * 1024 * 1024])
      expect(await run(task, folder, 'put-big')).toEqual({ result: { caught: 'The bytes are larger than 32 MiB.' } })
      expect(puts).toHaveLength(1)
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
