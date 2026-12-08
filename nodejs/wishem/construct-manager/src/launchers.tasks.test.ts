import type * as childProcess from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createByteIndex, createStore } from '@thrashplay/wishem-core'
import { PRODUCT_BYTES_ID } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { createHub } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import { childProcessLauncher } from './node.js'
import type { ChildProcessLauncherOptions, LaunchedConstruct } from './node.js'
import { collector, type Collector } from './script-host/attach-test-support.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { SECRET_REFUSAL } from './task-process.js'
import { within } from './task-process-support.js'

/**
 * Each message that this process sent to a child of `fork`, with the file of the child.
 */
const ipc = vi.hoisted(() => ({ sent: [] as { file: string; message: unknown }[] }))

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof childProcess>()
  const fork = (...args: Parameters<typeof original.fork>) => {
    const child = original.fork(...args)
    const send = child.send.bind(child)
    child.send = (message: childProcess.Serializable, ...rest: unknown[]) => {
      ipc.sent.push({ file: String(args[0]), message })
      return Reflect.apply(send, child, [message, ...rest]) as boolean
    }
    return child
  }
  return { ...original, fork }
})

const major = Number(process.versions.node.split('.')[0])
const KEY = 'fake-key-5f2c'
const TEST_MS = 90_000
const WAIT_MS = 20_000
/**
 * The limit of one wait of the test of `eachImage`: more than 3 times its expected time of less than 3 seconds.
 */
const EACH_WAIT_MS = 10_000

const IMAGE = 'ct_11111111-1111-4111-8111-111111111111'
const PICTURE = 'fld_11111111-1111-4111-8111-111111111111'
const NOTE = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: IMAGE,
      label: 'Image',
      fields: [
        { id: PICTURE, label: 'picture', type: 'bytes', accept: ['application/octet-stream', 'image/png'] },
        { id: NOTE, label: 'note', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: IMAGE, enabled: true, fields: {} }],
    },
  ],
}

const SHOT = 'ct_33333333-3333-4333-8333-333333333333'
const SHOT_NOTE = 'fld_55555555-5555-4555-8555-555555555555'
const STORED_KEY = 'fake-key-7a91'
const CHANGED_KEY = 'fake-key-9b03'
/**
 * Limits: start 30 s (expected 8 s), 3 task waits of 10 s (expected 2 s), stop 20 s (expected 3 s).
 * The sum is 80 s. The test timeout is 100 s.
 */
const SHOT_START_MS = 30_000
const SHOT_WAIT_MS = 10_000
const SHOT_TEST_MS = 100_000

const shotModel: Model = {
  assets: [],
  definitions: [{ id: SHOT, label: 'Shot', fields: [{ id: SHOT_NOTE, label: 'note', type: 'string' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: SHOT, enabled: true, fields: { [SHOT_NOTE]: 'none' } }],
    },
  ],
}

const CODE = (url: string): string => `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 30 } })
export default {
  put: task(async (_props, { bytes }) => ({ picture: await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream') })),
  'time/advance': task(async () => undefined),
  each: task(async (_props, { bytes, eachImage }) => {
    const items = []
    for (const value of [1, 2]) {
      items.push({ image: await bytes.put(new Uint8Array([value]), 'application/octet-stream'), notes: {} })
    }
    await eachImage(items, () => ({}))
    return {}
  }),
  pid: task(async () => ({ note: String(process.pid) })),
  small: task(async (_props, { bytes }) => {
    try {
      await bytes.put(new Uint8Array([1]), 'application/octet-stream')
      return { note: 'put' }
    } catch (error) {
      return { note: error.message }
    }
  }),
  big: task(async (_props, { bytes }) => {
    try {
      await bytes.put(new Uint8Array(32 * 1024 * 1024 + 1), 'application/octet-stream')
      return { note: 'put' }
    } catch (error) {
      return { note: error.message }
    }
  }),
  fetch: task(async (_props, { bytes, signal }) => {
    const response = await fetch(${JSON.stringify(`${url}${FAKE_IMAGE_PATH}`)}, {
      method: 'POST',
      signal,
      headers: { authorization: 'Bearer ${KEY}', 'content-type': 'application/json' },
      body: JSON.stringify({ description: 'a slime', image_size: { width: 32, height: 32 } }),
    })
    const body = await response.json()
    const data = Buffer.from(body.image.base64.split(',')[1], 'base64')
    return { picture: await bytes.put(new Uint8Array(data), 'image/png') }
  }),
}
`

describe('the tasks of a product construct process', () => {
  let root = ''
  let scripts = ''
  let productFolder = ''
  let service: FakeImageService | undefined
  const launched: LaunchedConstruct[] = []
  const pids: number[] = []
  const written: Uint8Array[] = []

  afterEach(async () => {
    try {
      for (const construct of launched.splice(0)) {
        await construct.close()
      }
      expect(await untilNone(scripts, 9000)).toEqual([])
    } finally {
      for (const pid of pids.splice(0)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      for (const pid of processesOf(scripts)) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      service?.release()
      await service?.close()
      service = undefined
      written.length = 0
      await rm(root, { recursive: true, force: true })
    }
  }, 30_000)

  const open = async (
    options: {
      writeBytes?: false
      lines?: Pick<string[], 'push'>
      code?: string
      write?: (data: Uint8Array) => Promise<string>
      /**
       * Runs the product of the fixture `task-secrets`, not the product of `Image`.
       */
      shot?: Pick<ChildProcessLauncherOptions, 'readSecrets' | 'startMs'>
    } = {},
  ) => {
    service = await startFakeImageService({ key: KEY })
    root = await mkdtemp(join(tmpdir(), 'wishem-launch-tasks-'))
    scripts = join(root, 'scripts')
    productFolder = join(root, 'product')
    await mkdir(scripts)
    await mkdir(productFolder)
    if (options.shot === undefined) {
      await writeFile(
        join(scripts, 'Image.script.json'),
        JSON.stringify({ componentType: IMAGE, props: { picture: PICTURE, note: NOTE } }),
      )
      await writeFile(join(scripts, 'Image.ts'), options.code ?? CODE(service.url))
    } else {
      for (const file of ['Shot.ts', 'Shot.script.json']) {
        await copyFile(new URL(`./fixtures/task-secrets/${file}`, import.meta.url), join(scripts, file))
      }
    }
    const store = createByteStore({ folder: productFolder })
    const construct = await childProcessLauncher({
      ...options.shot,
      productScripts: scripts,
      readBytes: (hash) => store.read(hash),
      ...(options.writeBytes === false ?
        {}
      : {
          writeBytes: (data: Uint8Array) => {
            written.push(data)
            return options.write === undefined ? store.write(data) : options.write(data)
          },
        }),
    })(
      { id: 'play', model: options.shot === undefined ? model : shotModel, running: false, bytes: {} },
      {
        onProcess: (pid) => {
          pids.push(pid)
        },
        onLine: (line) => options.lines?.push(line),
      },
    )
    launched.push(construct)
    const inputs: Collector<RecordedInput> = collector<RecordedInput>(WAIT_MS)
    construct.reader.subscribe((event) => {
      if (event.type === 'applied') {
        inputs.push(event.input)
      }
    })
    const send = (name: string) => construct.input.submit({ type: 'update/send', payload: { component: C1, name } })
    return { construct, inputs, send }
  }

  const fieldOf = (construct: LaunchedConstruct, field: string): unknown =>
    (construct.reader.read().store as Model).entities[0]?.components[0]?.fields[field]

  it(
    'gives a declared value to a task, refuses a result that holds it, and sends no value to the construct process',
    async () => {
      const storeFolder = await mkdtemp(join(tmpdir(), 'wishem-launch-secrets-'))
      try {
        const secrets = createSecretStore({ file: join(storeFolder, 'secrets.json') })
        await secrets.set('fake-image', STORED_KEY)
        ipc.sent.length = 0
        const lines: string[] = []
        const reads: (readonly string[])[] = []
        const readSecrets = (names: readonly string[]) => {
          reads.push(names)
          return secrets.get(names)
        }
        const { construct, inputs, send } = await open({ lines, shot: { startMs: SHOT_START_MS, readSecrets } })
        const entry = () => (construct.reader.read().tasks as TasksPart)[C1]
        const result = (...earlier: RecordedInput[]) =>
          within(
            inputs.until((input) => input.type === 'tasks/result' && !earlier.includes(input)),
            SHOT_WAIT_MS,
          )

        // The launch reads no secret.
        expect(reads).toEqual([])

        expect((await send('shout')).ok).toBe(true)
        const first = await result()
        expect(reads).toEqual([['fake-image']])
        expect(entry()).toMatchObject({ status: 'idle', error: null })
        expect(fieldOf(construct, SHOT_NOTE)).toBe(STORED_KEY.toUpperCase())

        expect((await send('leak')).ok).toBe(true)
        const second = await result(first)
        expect(entry()).toMatchObject({ status: 'failed', error: SECRET_REFUSAL('fake-image') })
        expect(fieldOf(construct, SHOT_NOTE)).toBe(STORED_KEY.toUpperCase())

        // A change after a task: the next task must get the new value.
        await secrets.set('fake-image', CHANGED_KEY)
        expect((await send('shout')).ok).toBe(true)
        await result(first, second)
        expect(entry()).toMatchObject({ status: 'idle', error: null })
        expect(fieldOf(construct, SHOT_NOTE)).toBe(CHANGED_KEY.toUpperCase())

        const holds = (value: unknown) => [STORED_KEY, CHANGED_KEY].some((key) => JSON.stringify(value).includes(key))
        const sentTo = (file: string) => ipc.sent.filter((item) => item.file.endsWith(file))
        const toConstruct = sentTo('product-construct-process.js')
        expect(toConstruct.map((item) => (item.message as { t?: string }).t)).toContain('task-done')
        expect(toConstruct.filter(holds).length).toBe(0)
        // Control: the spy sees the value in each `run` message to the task process.
        expect(sentTo('task-process-entry.js').filter(holds).length).toBe(3)
        expect(holds([inputs.items, construct.reader.read(), lines])).toBe(false)
      } finally {
        await rm(storeFolder, { recursive: true, force: true })
      }
    },
    SHOT_TEST_MS,
  )

  it(
    'runs a task in the task process of the launcher and writes the bytes to the hidden store of the product folder',
    async () => {
      const { construct, inputs, send } = await open()
      expect((await send('put')).ok).toBe(true)
      const result = await inputs.until((input) => input.type === 'tasks/result')
      const add = inputs.items.find((input) => input.type === 'bytes/add')
      expect(add).toMatchObject({ source: 'task-runner', payload: { size: 3, mediaType: 'application/octet-stream' } })
      expect(inputs.items.indexOf(add as RecordedInput)).toBeLessThan(inputs.items.indexOf(result))
      const hash = (add?.payload as { hash: string }).hash
      expect(fieldOf(construct, PICTURE)).toBe(hash)
      expect((construct.reader.read().tasks as TasksPart)[C1]).toMatchObject({ status: 'idle', error: null })
      expect(written).toEqual([new Uint8Array([1, 2, 3])])
      expect(await readdir(join(productFolder, '.wishem', 'blobs'))).toEqual([hash])
      expect(new Uint8Array(await readFile(join(productFolder, '.wishem', 'blobs', hash)))).toEqual(
        new Uint8Array([1, 2, 3]),
      )
    },
    TEST_MS,
  )

  it(
    'serves the PNG that a task fetched from the service',
    async (context) => {
      if (major < 25) {
        context.skip('Node.js 24 has no network permission.')
      }
      const { construct, inputs, send } = await open()
      expect((await send('fetch')).ok).toBe(true)
      await inputs.until((input) => input.type === 'tasks/result')
      expect(fieldOf(construct, PICTURE)).toBe(FAKE_PNG_HASH)
      expect(service?.requests()).toHaveLength(1)
      expect(existsSync(join(productFolder, '.wishem', 'blobs', FAKE_PNG_HASH))).toBe(true)
      const url = `${construct.linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '')}/bytes/${FAKE_PNG_HASH}`
      const response = await fetch(url, { signal: AbortSignal.timeout(WAIT_MS) })
      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(FAKE_PNG)
    },
    TEST_MS,
  )

  it(
    'passes the counts of eachImage to the runner of the construct',
    async () => {
      const lines = collector<string>(EACH_WAIT_MS)
      const { inputs, send } = await open({ lines: { push: (line) => (lines.push(line), 0) } })
      expect((await send('each')).ok).toBe(true)
      await within(
        inputs.until((input) => input.type === 'tasks/result'),
        EACH_WAIT_MS,
      )
      const ended = await lines.until((line) => line.includes(`the task each of ${C1} ended`))
      expect(ended).toContain('ended (eachImage: 2 run, 0 from the cache)')
    },
    TEST_MS,
  )

  it(
    'rejects a put over 32 MiB and writes no file',
    async () => {
      const { construct, inputs, send } = await open()
      expect((await send('big')).ok).toBe(true)
      await inputs.until((input) => input.type === 'tasks/result')
      expect(fieldOf(construct, NOTE)).toBe('The bytes are larger than 32 MiB.')
      expect(written).toEqual([])
      expect(existsSync(join(productFolder, '.wishem'))).toBe(false)
      expect(inputs.items.some((input) => input.type === 'bytes/add')).toBe(false)
    },
    TEST_MS,
  )

  it(
    'gives the refusal of the entry to the put of the task',
    async () => {
      const { construct, inputs, send } = await open({ write: () => Promise.resolve('not-a-hash') })
      expect((await send('small')).ok).toBe(true)
      await inputs.until((input) => input.type === 'tasks/result')
      const note = fieldOf(construct, NOTE)
      expect(note).not.toBe('put')
      expect(note).toMatch(/^The hash "not-a-hash" is not/)
      expect(inputs.items.some((input) => input.type === 'bytes/add')).toBe(false)
    },
    TEST_MS,
  )

  it(
    'runs the tasks of two constructs in two task processes and adds no input to the workbench hub',
    async () => {
      const first = await open()
      const store = createByteStore({ folder: productFolder })
      const launch = childProcessLauncher({
        productScripts: scripts,
        readBytes: (hash) => store.read(hash),
        writeBytes: (data) => store.write(data),
      })
      const second = await launch(
        { id: 'play2', model, running: false, bytes: {} },
        { onProcess: (pid) => pids.push(pid) },
      )
      launched.push(second)
      const secondInputs: Collector<RecordedInput> = collector<RecordedInput>(WAIT_MS)
      second.reader.subscribe((event) => {
        if (event.type === 'applied') {
          secondInputs.push(event.input)
        }
      })
      expect((await first.send('pid')).ok).toBe(true)
      expect((await second.input.submit({ type: 'update/send', payload: { component: C1, name: 'pid' } })).ok).toBe(
        true,
      )
      await first.inputs.until((input) => input.type === 'tasks/result')
      await secondInputs.until((input) => input.type === 'tasks/result')
      const taskPids = [fieldOf(first.construct, NOTE), fieldOf(second, NOTE)].map(Number)
      expect(new Set(taskPids).size).toBe(2)
      expect(taskPids).not.toContain(first.construct.pid)
      expect(taskPids).not.toContain(second.pid)
      expect(taskPids).not.toContain(process.pid)
    },
    TEST_MS,
  )

  it(
    'adds no input of a task to the hub of the workbench',
    async () => {
      const workbench = createHub({
        subsystems: [
          createStore(),
          createByteIndex({ id: PRODUCT_BYTES_ID, entries: {} }),
          createStore({ id: 'product', model, byteIndex: PRODUCT_BYTES_ID }),
          createConstructList(),
        ],
      })
      workbench.start()
      const watcher = workbench.attach({ id: 'watcher', kind: 'output' })
      const seen: Collector<RecordedInput> = collector<RecordedInput>(WAIT_MS)
      watcher.subscribe((event) => {
        if (event.type === 'applied') {
          seen.push(event.input)
        }
      })
      const tester = workbench.attach({ id: 'tester', kind: 'input' })
      service = await startFakeImageService({ key: KEY })
      root = await mkdtemp(join(tmpdir(), 'wishem-launch-tasks-'))
      scripts = join(root, 'scripts')
      productFolder = join(root, 'product')
      await mkdir(scripts)
      await mkdir(productFolder)
      await writeFile(
        join(scripts, 'Image.script.json'),
        JSON.stringify({ componentType: IMAGE, props: { picture: PICTURE, note: NOTE } }),
      )
      await writeFile(join(scripts, 'Image.ts'), CODE(service.url))
      const store = createByteStore({ folder: productFolder })
      const manager = attachConstructManager({
        hub: workbench,
        log: () => undefined,
        launch: childProcessLauncher({
          productScripts: scripts,
          readBytes: (hash) => store.read(hash),
          writeBytes: (data) => store.write(data),
        }),
      })
      try {
        expect((await tester.submit(constructInputs.start('play', { running: false }))).ok).toBe(true)
        const construct = await vi.waitFor(
          () => {
            const found = manager.running.get('play')
            if (found === undefined) {
              throw new Error('The construct does not run.')
            }
            return found
          },
          { timeout: WAIT_MS },
        )
        launched.push(construct)
        const inputs: Collector<RecordedInput> = collector<RecordedInput>(WAIT_MS)
        construct.reader.subscribe((event) => {
          if (event.type === 'applied') {
            inputs.push(event.input)
          }
        })
        const sent = await construct.input.submit({ type: 'update/send', payload: { component: C1, name: 'put' } })
        expect(sent.ok).toBe(true)
        await inputs.until((input) => input.type === 'tasks/result')
        expect(inputs.items.some((input) => input.type === 'bytes/add')).toBe(true)
        expect(
          seen.items.filter(
            (input) => input.type === 'bytes/add' || input.type.startsWith('tasks/') || input.source === 'task-runner',
          ),
        ).toEqual([])
      } finally {
        await manager.close()
        workbench.stop()
      }
    },
    TEST_MS,
  )

  it(
    'rejects a put when the launcher has no writeBytes',
    async () => {
      const { construct, inputs, send } = await open({ writeBytes: false })
      expect((await send('small')).ok).toBe(true)
      await inputs.until((input) => input.type === 'tasks/result')
      expect(fieldOf(construct, NOTE)).toBe('The construct gives no byte services to a task.')
      expect(inputs.items.some((input) => input.type === 'bytes/add')).toBe(false)
    },
    TEST_MS,
  )

  it(
    'gives the line of a task on time/advance at each reload',
    async () => {
      const lines: string[] = []
      const plain = CODE('http://unused.invalid').replace(
        "'time/advance': task(async () => undefined)",
        "'time/advance': async () => undefined",
      )
      await open({ lines, code: plain })
      expect(lines.filter((line) => line.includes('runs a task at each tick'))).toEqual([])
      await writeFile(join(scripts, 'Image.ts.tmp'), CODE('http://unused.invalid'))
      await rename(join(scripts, 'Image.ts.tmp'), join(scripts, 'Image.ts'))
      await vi.waitFor(
        () => {
          expect(lines).toContain('the script Image runs a task at each tick of time/advance')
        },
        { timeout: WAIT_MS },
      )
    },
    TEST_MS,
  )

  it(
    'gives the line of a task on time/advance and the lines of the runner to the hook',
    async () => {
      const lines: string[] = []
      const { inputs, send } = await open({ lines })
      expect(lines).toContain('the script Image runs a task at each tick of time/advance')
      expect((await send('small')).ok).toBe(true)
      await inputs.until((input) => input.type === 'tasks/result')
      expect(lines).toContain(`the task small of ${C1} started`)
      expect(lines).toContain(`the task small of ${C1} ended`)
    },
    TEST_MS,
  )
})
