import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createByteIndex, createStore } from '@thrashplay/wishem-core'
import { PRODUCT_BYTES_ID } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { createHub } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import { childProcessLauncher } from './node.js'
import type { LaunchedConstruct } from './node.js'
import { collector, type Collector } from './script-host/attach-test-support.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'

const major = Number(process.versions.node.split('.')[0])
const KEY = 'fake-key-5f2c'
const TEST_MS = 90_000
const WAIT_MS = 20_000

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

const CODE = (url: string): string => `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 30 } })
export default {
  put: task(async (_props, { bytes }) => ({ picture: await bytes.put(new Uint8Array([1, 2, 3]), 'application/octet-stream') })),
  'time/advance': task(async () => undefined),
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
      lines?: string[]
      code?: string
      write?: (data: Uint8Array) => Promise<string>
    } = {},
  ) => {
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
    await writeFile(join(scripts, 'Image.ts'), options.code ?? CODE(service.url))
    const store = createByteStore({ folder: productFolder })
    const construct = await childProcessLauncher({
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
      { id: 'play', model, running: false, bytes: {} },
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
