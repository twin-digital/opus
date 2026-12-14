import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storeInputs } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Hub, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import type { TaskEntry, TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import {
  BAR,
  TITLE,
  RENAMES,
  makeModel,
  makeScripts as makeBarScripts,
  startWorkbench,
  untilApplied,
} from './attach-test-support.js'
import type { Workbench } from './attach-test-support.js'
import { startScriptHost } from './host.js'
import type { ScriptHost, ScriptHostOptions } from './host.js'
import { SECRET_REFUSAL } from '../task-process.js'
import { copyTaskScripts, product, requestOf, workbench } from '../task-process-support.js'
import {
  C1,
  COUNT,
  E1,
  MODEL,
  TITLE as WIDGET_TITLE,
  WIDGET,
  input,
  makeScripts,
  processesOf,
  send,
  untilNone,
} from './host-test-support.js'

/**
 * A task is a function with the registry symbol `wishem.task`.
 */
const CODE = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 5 } })
export default {
  generate: task(async () => ({ title: 'made' })),
}
`

const GATED_CODE = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 5 } })
export default {
  generate: task(async () => ({ title: 'made' })),
  changed: task(async () => ({ title: 'changed' })),
}
`

/**
 * The limit of the start of the script process: at least 3 times the expected time of less than 3 seconds.
 */
const START_MS = 9000

describe('the part tasks in the workbench script process', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []

  afterEach(async () => {
    try {
      while (hosts.length > 0) {
        await hosts[0]?.close()
        hosts.shift()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const host of hosts.splice(0)) {
        try {
          process.kill(host.pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, 30_000)

  it('refuses a second update/send of a working task and applies the result of its mark', async () => {
    const folder = await makeScripts(CODE)
    folders.push(folder)
    const host = await startScriptHost({ folder, startTimeoutMs: START_MS })
    hosts.push(host)
    const read = (tasks: TasksPart) => ({ read: () => ({ store: MODEL, tasks }) })
    const started = host.update.apply(host.update.initial, input('update/start'), read({}))
    const marked = host.update.apply(started, send('generate'), read({}))
    const [mark] = marked.marks
    expect(mark).toMatchObject({ component: C1, entity: E1 })
    const { component: _component, ...rest } = mark
    const entry: TaskEntry = {
      ...rest,
      status: 'working',
      pending: [],
      cycle: null,
      error: null,
      progress: null,
      made: null,
      outOfDate: false,
    }
    const tasks: TasksPart = { [C1]: entry }

    let refused: unknown
    try {
      host.update.apply(marked, send('generate'), read(tasks))
    } catch (error) {
      refused = error
    }
    expect(refused).toBeInstanceOf(InputRefusedError)
    expect((refused as InputRefusedError).problems).toEqual([
      expect.objectContaining({ message: `The task of the component ${C1} is working.` }),
    ])

    const applied = host.update.apply(
      marked,
      input('tasks/result', { component: C1, seq: entry.seq, result: { title: 'made' } }),
      read(tasks),
    )
    expect(applied.fault).toBeNull()
    expect(applied.taskResult).toEqual({
      seq: entry.seq,
      component: C1,
      error: null,
      cycle: null,
      made: {
        fields: ['fld_22222222-2222-4222-8222-222222222222'],
        hash: expect.stringMatching(/^fnv1a64-[0-9a-f]{16}$/) as unknown,
      },
    })
    expect(applied.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: 'made' } }])
  }, 60_000)

  it('gives the gate of isPerson to the script process, also after a restart', async () => {
    const sidecar = { componentType: WIDGET, props: { title: WIDGET_TITLE, count: COUNT }, secrets: ['fake-image'] }
    const folder = await makeScripts(GATED_CODE, JSON.stringify(sidecar))
    folders.push(folder)
    const host = await startScriptHost({
      folder,
      startTimeoutMs: START_MS,
      isPerson: (source) => source === 'person',
    })
    hosts.push(host)
    const read = { read: () => ({ store: MODEL }) }
    const ofPerson = (recorded: RecordedInput): RecordedInput => ({ ...recorded, source: 'person' })
    const refusal = [
      expect.objectContaining({
        message: 'The script Widget uses a secret. Only an action of a person starts its task.',
      }),
    ]
    const problemsOf = (run: () => unknown) => {
      try {
        run()
        return []
      } catch (error) {
        return (error as InputRefusedError).problems
      }
    }

    const started = host.update.apply(host.update.initial, input('update/start'), read)
    expect(problemsOf(() => host.update.apply(started, send('generate'), read))).toEqual(refusal)
    const marked = host.update.apply(started, ofPerson(send('generate')), read)
    expect(marked.marks).toMatchObject([{ component: C1, secrets: ['fake-image'] }])
    const renamed = host.update.apply(
      marked,
      ofPerson(input('store/set-field', { component: C1, field: WIDGET_TITLE, value: 'B' })),
      read,
    )
    expect(renamed.marks).toEqual([])

    const next = await host.restart(renamed.version)
    const reloaded = host.update.apply(
      renamed,
      input('update/reload', { version: next.version, digest: next.digest }),
      read,
    )
    next.commit()
    expect(problemsOf(() => host.update.apply(reloaded, send('generate'), read))).toEqual(refusal)
    expect(host.update.apply(reloaded, ofPerson(send('generate')), read).marks).toHaveLength(1)
  }, 60_000)
})

const KEY = 'fake-key-5f2c'
const major = Number(process.versions.node.split('.')[0])
const TEST_MS = 40_000
const WAIT_MS = 15_000
const HOOK_MS = 30_000
/**
 * The limit of a call while the task waits: at least 3 times its time of less than 1 second.
 */
const CALL_MS = 5000

/**
 * A fake byte service of the workbench construct: `put` keeps the data under a fixed hash.
 */
const fakeBytes = (puts: Uint8Array[] = []): TaskBytes => ({
  put: (data) => {
    puts.push(data)
    return Promise.resolve(`sha256-fake-${puts.length}`)
  },
  get: () => Promise.resolve(undefined),
})

/**
 * The scripts of the tasks. `url` is the image service.
 */
const taskScripts = (url: string): string => `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })
const fetchImage = async (bytes, signal) => {
  const response = await fetch(${JSON.stringify(`${url}${FAKE_IMAGE_PATH}`)}, {
    method: 'POST',
    signal,
    headers: { authorization: 'Bearer ${KEY}', 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'a slime', image_size: { width: 32, height: 32 } }),
  })
  const body = await response.json()
  const data = Buffer.from(body.image.base64.split(',')[1], 'base64')
  return bytes.put(new Uint8Array(data), 'image/png')
}
export default {
  changed: (props) => ({ renames: (props.renames ?? 0) + 1 }),
  generate: task(async (_props, { bytes, signal }) => ({ title: await fetchImage(bytes, signal) })),
  start: task(async (_props, { bytes }) => ({ title: await bytes.put(new Uint8Array([7]), 'application/octet-stream') })),
}
`

const taskScriptsNoStart = (url: string): string => taskScripts(url).replace(/ {2}start: task[^\n]*\n/, '')

/**
 * A promise that the test resolves by hand.
 */
const deferred = <T = void>() => {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/**
 * The scripts of the tasks that declare a secret.
 */
const SECRET_SCRIPTS = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })
export default {
  shout: task(async (_props, { secrets }) => ({ title: secrets['fake-image'].toUpperCase() })),
  leak: task(async (_props, { secrets }) => ({ title: secrets['fake-image'] })),
}
`
const SECRET_SIDECAR = JSON.stringify({
  componentType: BAR,
  props: { title: TITLE, renames: RENAMES },
  secrets: ['fake-image'],
})
const STORED_KEY = 'fake-key-7a91'
const CHANGED_KEY = 'fake-key-9b03'
/**
 * Limits: start 30 s (expected 8 s), 3 task waits of 10 s (expected 2 s), stop 20 s (expected 3 s).
 * The sum is 80 s. The test timeout is 100 s.
 */
const SECRET_START_MS = 30_000
const SECRET_WAIT_MS = 10_000
const SECRET_TEST_MS = 100_000

describe('the workbench tasks of the script host', () => {
  const benches: Workbench[] = []
  const folders: string[] = []
  const scriptFolders: string[] = []
  let service: FakeImageService | undefined

  const open = async (
    code: (url: string) => string,
    taskBytes: () => Promise<TaskBytes>,
    lines: string[] = [],
    extra: { sidecar?: string; host?: Partial<ScriptHostOptions> } = {},
  ) => {
    service = await startFakeImageService({ key: KEY })
    const scripts = await makeBarScripts(code(service.url), extra.sidecar)
    const model = await makeModel()
    scriptFolders.push(scripts)
    folders.push(scripts, model)
    const bench = await startWorkbench({
      scripts,
      model,
      tasks: true,
      host: { taskBytes, ...extra.host },
      onLine: (line) => lines.push(line),
    })
    benches.push(bench)
    const client = bench.construct.hub.attach({ id: 'client', kind: 'input' })
    return { bench, client, scripts, hub: bench.construct.hub }
  }

  const entryOf = (hub: Hub) => (hub.read().tasks as TasksPart | undefined)?.[C1]
  const fieldOf = (reader: Port | Hub, field: string): unknown =>
    (reader.read().store as { entities: { components: { fields: Record<string, unknown> }[] }[] }).entities[0]
      ?.components[0]?.fields[field]
  const results = (hub: Hub) => hub.record().filter((recorded) => recorded.type === 'tasks/result')
  const generate = (client: Port) =>
    client.submit({ type: 'update/send', payload: { component: C1, name: 'generate' } })

  afterEach(async () => {
    try {
      service?.release()
      for (const bench of benches.splice(0)) {
        await bench.construct.close()
        await bench.host.close()
      }
      await service?.close()
      service = undefined
      for (const folder of scriptFolders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const folder of scriptFolders.splice(0)) {
        for (const pid of processesOf(folder)) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // The process is gone.
          }
        }
      }
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, HOOK_MS)

  it(
    'gives a declared value of the store to a task, and refuses a result that holds it',
    async () => {
      const storeFolder = await mkdtemp(join(tmpdir(), 'wishem-host-secrets-'))
      folders.push(storeFolder)
      const store = createSecretStore({ file: join(storeFolder, 'secrets.json') })
      await store.set('fake-image', STORED_KEY)
      const lines: string[] = []
      const reads: (readonly string[])[] = []
      const { hub, client } = await open(
        () => SECRET_SCRIPTS,
        () => Promise.resolve(fakeBytes()),
        lines,
        {
          sidecar: SECRET_SIDECAR,
          host: {
            startTimeoutMs: SECRET_START_MS,
            readSecrets: (names) => {
              reads.push(names)
              return store.get(names)
            },
            onLine: (line) => lines.push(line),
          },
        },
      )
      const submit = (name: string) => client.submit({ type: 'update/send', payload: { component: C1, name } })

      // The start reads no secret.
      expect(reads).toEqual([])

      expect((await submit('shout')).ok).toBe(true)
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', SECRET_WAIT_MS)
      expect(reads).toEqual([['fake-image']])
      expect(entryOf(hub)).toMatchObject({ status: 'idle', error: null })
      expect(fieldOf(hub, TITLE)).toBe(STORED_KEY.toUpperCase())

      expect((await submit('leak')).ok).toBe(true)
      await untilApplied(hub, () => results(hub).length === 2, SECRET_WAIT_MS)
      expect(entryOf(hub)).toMatchObject({ status: 'failed', error: SECRET_REFUSAL('fake-image') })
      expect(fieldOf(hub, TITLE)).toBe(STORED_KEY.toUpperCase())

      // A change after a task: the next task must get the new value.
      await store.set('fake-image', CHANGED_KEY)
      expect((await submit('shout')).ok).toBe(true)
      await untilApplied(hub, () => results(hub).length === 3, SECRET_WAIT_MS)
      expect(entryOf(hub)).toMatchObject({ status: 'idle', error: null })
      expect(fieldOf(hub, TITLE)).toBe(CHANGED_KEY.toUpperCase())
      for (const value of [STORED_KEY, CHANGED_KEY]) {
        expect(JSON.stringify([hub.record(), hub.read(), lines]).includes(value)).toBe(false)
      }
    },
    SECRET_TEST_MS,
  )

  it(
    'runs a task that fetches from the service and puts the hash that the byte service gives',
    async () => {
      const lines: string[] = []
      const puts: Uint8Array[] = []
      const { hub, client } = await open(taskScriptsNoStart, () => Promise.resolve(fakeBytes(puts)), lines)
      expect((await generate(client)).ok).toBe(true)
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', WAIT_MS)
      expect(fieldOf(hub, TITLE)).toBe('sha256-fake-1')
      expect(entryOf(hub)).toMatchObject({ status: 'idle', error: null })
      expect(service?.requests()).toHaveLength(1)
      expect(Buffer.from(puts[0] ?? []).equals(Buffer.from(FAKE_PNG))).toBe(true)
      expect(lines).toContain(`wishem: the task generate of ${C1} started`)
      expect(lines).toContain(`wishem: the task generate of ${C1} ended`)
    },
    TEST_MS,
  )

  it(
    'gives a task a frozen null-prototype object of values, also with no values',
    async () => {
      const code = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 20 } })
export default {
  generate: task(async (_props, { event }) => ({
    title: JSON.stringify({
      values: event.values,
      nullPrototype: Object.getPrototypeOf(event.values) === null,
      frozen: Object.isFrozen(event) && Object.isFrozen(event.values),
      toString: typeof event.values.toString,
    }),
  })),
}
`
      const { hub, client } = await open(
        () => code,
        () => Promise.resolve(fakeBytes()),
      )
      // At least 3 times the expected time of about 1 second.
      const seenMs = 8000
      const seenFor = async (values?: Record<string, number>): Promise<unknown> => {
        const sent = await client.submit({
          type: 'update/send',
          payload: { component: C1, name: 'generate', ...(values === undefined ? {} : { values }) },
        })
        const seq = sent.ok ? sent.seq : Number.POSITIVE_INFINITY
        await untilApplied(hub, (recorded) => recorded.type === 'tasks/result' && recorded.seq > seq, seenMs)
        return JSON.parse(String(fieldOf(hub, TITLE)))
      }
      const seen = { nullPrototype: true, frozen: true, toString: 'undefined' }
      expect(await seenFor({ size: 64 })).toEqual({ ...seen, values: { size: 64 } })
      expect(await seenFor()).toEqual({ ...seen, values: {} })
    },
    TEST_MS,
  )

  it(
    'runs a task on start one time, and the put waits until taskBytes resolves after the start',
    async () => {
      const gate = deferred<TaskBytes>()
      const puts: Uint8Array[] = []
      const { hub } = await open(taskScripts, () => gate.promise)
      expect(entryOf(hub)).toMatchObject({ status: 'working', event: { type: 'start' } })
      expect(fieldOf(hub, TITLE)).toBe('T1')
      gate.resolve(fakeBytes(puts))
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', WAIT_MS)
      expect(entryOf(hub)).toMatchObject({ status: 'idle', error: null })
      expect(fieldOf(hub, TITLE)).toBe('sha256-fake-1')
      expect(puts).toHaveLength(1)
      expect(results(hub)).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'applies a store/set-field with a handler of changed in its call limit while a task waits for the service',
    async () => {
      const { hub, client } = await open(taskScriptsNoStart, () => Promise.resolve(fakeBytes()))
      const began = Date.now()
      service?.hold()
      const arrived = service?.nextRequest()
      expect((await generate(client)).ok).toBe(true)
      await arrived
      expect(entryOf(hub)).toMatchObject({ status: 'working' })

      const set = await client.submit(storeInputs().setField({ component: C1, field: TITLE, value: 'T2' }))
      expect(Date.now() - began).toBeLessThan(CALL_MS)
      expect(set.ok).toBe(true)
      expect(fieldOf(hub, TITLE)).toBe('T2')
      expect(fieldOf(hub, RENAMES)).toBe(1)
      expect((hub.read().update as UpdatePart).fault).toBeNull()
      expect(results(hub)).toHaveLength(0)
      expect(entryOf(hub)).toMatchObject({ status: 'working' })

      service?.release()
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', WAIT_MS)
      expect(entryOf(hub)).toMatchObject({ status: 'idle', error: null })
      expect(fieldOf(hub, TITLE)).toBe('sha256-fake-1')
    },
    TEST_MS,
  )

  it(
    'fails the task at once with the fault when the script process ends during the task',
    async () => {
      const { hub, client, bench } = await open(taskScriptsNoStart, () => Promise.resolve(fakeBytes()))
      service?.hold()
      const arrived = service?.nextRequest()
      expect((await generate(client)).ok).toBe(true)
      await arrived
      const down = new Promise<string>((resolve) => bench.host.onDown(resolve))
      process.kill(bench.host.pid, 'SIGKILL')
      const message = await down
      service?.release()
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', WAIT_MS)
      const fault = (hub.read().update as UpdatePart).fault
      expect(fault).toMatchObject({ script: 'workbench scripts', event: 'tasks/result', message })
      expect(entryOf(hub)).toMatchObject({ status: 'failed', error: message })
    },
    TEST_MS,
  )

  it(
    'fails the task and keeps the fault null when the task process ends during the task',
    async () => {
      const { hub, client, scripts, bench } = await open(taskScriptsNoStart, () => Promise.resolve(fakeBytes()))
      service?.hold()
      const arrived = service?.nextRequest()
      expect((await generate(client)).ok).toBe(true)
      await arrived
      const pids = processesOf(`task-process-entry.js ${scripts}`)
      expect(pids).toHaveLength(1)
      for (const pid of pids) {
        process.kill(pid, 'SIGKILL')
      }
      await untilApplied(hub, (recorded) => recorded.type === 'tasks/result', WAIT_MS)
      expect(entryOf(hub)).toMatchObject({ status: 'failed', error: 'The task process ended (SIGKILL).' })
      expect((hub.read().update as UpdatePart).fault).toBeNull()
      expect(bench.host.state).toBe('running')
    },
    TEST_MS,
  )
})

describe('the targets of the workbench tasks', () => {
  it(
    'gives context.ref the target stores through the script host',
    async () => {
      const folder = copyTaskScripts()
      const hosts: ScriptHost[] = []
      try {
        const request = { ...(await requestOf(folder, 'ref')), state: { store: workbench, product } }
        const withTargets = await startScriptHost({ folder, targets: ['product'], startTimeoutMs: START_MS })
        hosts.push(withTargets)
        const outcome = await withTargets.tasks.execute(request, new AbortController().signal, () => undefined)
        expect(outcome).toEqual({ result: { target: { name: 'slime' } } })
        const without = await startScriptHost({ folder, startTimeoutMs: START_MS })
        hosts.push(without)
        expect(await without.tasks.execute(request, new AbortController().signal, () => undefined)).toEqual({
          result: { target: null },
        })
      } finally {
        for (const host of hosts) {
          await host.close()
        }
        expect(await untilNone(folder, 9000)).toEqual([])
        await rm(folder, { recursive: true, force: true })
      }
    },
    TEST_MS,
  )
})

describe('the task warnings of the workbench script process', () => {
  it(
    'prints a line for a task on time/advance at the start and at each load, as a line of the script process',
    async () => {
      const code = `
const task = (handler) => Object.assign(handler, { [Symbol.for('wishem.task')]: { timeLimit: 5 } })
export default { 'time/advance': task(async () => ({ title: 'tick' })) }
`
      const folder = await makeBarScripts(code)
      const lines: string[] = []
      const second = deferred()
      const warning = 'the script AppBar runs a task at each tick of time/advance'
      const host = await startScriptHost({
        folder,
        quietMs: 20,
        onLine: (line) => {
          lines.push(line)
          if (lines.filter((candidate) => candidate === warning).length === 2) {
            second.resolve()
          }
        },
      })
      try {
        expect(lines.filter((line) => line === warning)).toHaveLength(1)
        await writeFile(join(folder, 'AppBar.ts'), `${code}\n// changed\n`)
        await Promise.race([
          second.promise,
          new Promise((_resolve, reject) => {
            setTimeout(() => {
              reject(new Error('no second line'))
            }, 15_000)
          }),
        ])
        expect(lines.filter((line) => line === warning)).toHaveLength(2)
      } finally {
        await host.close()
        expect(await untilNone(folder, 9000)).toEqual([])
        await rm(folder, { recursive: true, force: true })
      }
    },
    TEST_MS,
  )
})
