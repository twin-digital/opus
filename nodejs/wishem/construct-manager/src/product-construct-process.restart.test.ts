import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { cp, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubEvent, JoinedState, RemoteLink } from '@thrashplay/wishem-hub'
import {
  COLOR_COMPONENT,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { readScriptDigests } from '@thrashplay/wishem-scripts/node'
import type { ScriptDigests, TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID } from './ids.js'
import { ipcChannel } from './ipc-channel.js'
import type { IpcEndpoint } from './ipc-channel.js'
import { scriptProcessOptions } from './script-process.js'

const PROCESS_FILE = fileURLToPath(new URL('../dist/product-construct-process.js', import.meta.url))
const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

/**
 * The limit of a wait: at least 3 times the expected time of less than 5 seconds.
 */
const WAIT_MS = 15000
const TEST_MS = 60000

const STEP_MS = 10

/**
 * The script `Color` gets a task that the test does not answer, so its entry stays `working`.
 */
const TASK_CODE = `export default {
  go: Object.assign(async () => undefined, { [Symbol.for('wishem.task')]: { timeLimit: 60 } }),
}
`

const countCode = (step: number, note = ''): string =>
  `${note}\nexport default { 'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + ${String(step)} } : undefined) }\n`

/**
 * A script whose load fails in a process with no variable `LOADS_HERE`.
 */
const ENV_CODE = `if (process.env.LOADS_HERE === undefined) throw new Error('not here')
${countCode(10)}`

/**
 * A script whose load waits for the message `load-release` of the test, and then runs `last`.
 */
const heldCode = (last: string): string => `process.send({ t: 'load-held' })
await new Promise((resolve) => {
  const release = (message) => {
    if (message.t === 'load-release') {
      process.off('message', release)
      resolve()
    }
  }
  process.on('message', release)
})
process.send({ t: 'load-released' })
${last}`

interface Message {
  t: string
  [key: string]: unknown
}

interface Frozen extends Message {
  seq: number
  state: JoinedState
  versions: [number, ScriptDigests][]
}

const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`timeout: ${what}`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const onDisk = <T>(promise: Promise<T>): Promise<T> => within(promise, 'a file step')

const until = (check: () => void) => vi.waitFor(check, { timeout: WAIT_MS, interval: 5 })

const canListen = (port: number) =>
  within(
    new Promise<boolean>((resolve) => {
      const probe = createServer()
      probe.once('error', () => {
        resolve(false)
      })
      probe.listen(port, '127.0.0.1', () => {
        probe.close(() => {
          resolve(true)
        })
      })
    }),
    'the probe of the port',
  )

const countOf = (state: JoinedState): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const ticksOf = (state: JoinedState): number => (state.time as TimePart).ticks
const updateOf = (state: JoinedState): UpdatePart => state.update as UpdatePart

describe('a product construct process that starts again', () => {
  let model: Model
  let folder = ''
  const children: ChildProcess[] = []
  const links: RemoteLink[] = []

  beforeAll(async () => {
    model = (await onDisk(readModelFolder(MODEL_FOLDER))).data as Model
  })

  afterEach(async () => {
    for (const link of links.splice(0)) {
      link.close()
    }
    await Promise.all(
      children.splice(0).map(async (child) => {
        if (child.exitCode === null && child.signalCode === null) {
          const closed = new Promise((resolve) => child.once('close', resolve))
          child.kill('SIGKILL')
          await within(closed, 'the end of a process')
        }
      }),
    )
    if (folder !== '') {
      await onDisk(rm(folder, { recursive: true, force: true }))
      folder = ''
    }
  }, 60_000)

  /**
   * Writes a code file in one step, so the watch reads no part of a file.
   */
  const save = async (name: string, code: string) => {
    const part = join(folder, `${name}.part`)
    await onDisk(writeFile(part, code))
    await onDisk(rename(part, join(folder, name)))
  }

  const makeFolder = async () => {
    folder = await onDisk(realpath(await onDisk(mkdtemp(join(tmpdir(), 'wishem-process-restart-')))))
    await onDisk(cp(SAMPLE_SCRIPTS, folder, { recursive: true }))
    await save('Count.ts', countCode(1))
    await save('Color.ts', TASK_CODE)
  }

  const digestOf = async () => (await within(readScriptDigests(folder), 'the digests')).digest

  const spawn = (variables: NodeJS.ProcessEnv = {}) => {
    const { execArgv, env } = scriptProcessOptions(folder, { link: true, slots: true })
    const child = fork(PROCESS_FILE, [], {
      execArgv,
      env: { ...env, ...variables },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    children.push(child)
    const lines: string[] = []
    for (const stream of [child.stdout, child.stderr]) {
      if (stream) {
        createInterface({ input: stream }).on('line', (line) => lines.push(line))
      }
    }
    const messages: Message[] = []
    child.on('message', (message: Message) => {
      if (message.t !== 'link') {
        messages.push(message)
      }
    })
    const send = (message: Message) => {
      child.send(message)
    }
    /**
     * Waits for the next message of the type, and removes it from `messages`.
     */
    const next = async <T extends Message = Message>(t: string): Promise<T> => {
      await until(() => {
        expect(messages.map((message) => message.t)).toContain(t)
      })
      return messages.splice(
        messages.findIndex((message) => message.t === t),
        1,
      )[0] as T
    }
    /**
     * The number of `scanned` messages that no wait took. A ping gets the messages that the process sent before.
     */
    const scanned = async () => {
      send({ t: 'ping' })
      await next('pong')
      return messages.filter((message) => message.t === 'scanned').length
    }
    return { child, lines, messages, send, next, scanned }
  }

  type Process = ReturnType<typeof spawn>

  const startMessage = (extra: object = {}): Message => ({
    t: 'start',
    id: 'play',
    model,
    running: false,
    bytes: {},
    stepMs: STEP_MS,
    productScripts: folder,
    tasks: true,
    ...extra,
  })

  /**
   * The manager link on the IPC channel.
   */
  const managerLink = async (process: Process) => {
    const link = await within(
      openLink(ipcChannel(process.child as unknown as IpcEndpoint), [
        { id: CONSTRUCT_MANAGER_ID, kind: 'input' },
        { id: CONSTRUCT_MANAGER_READER_ID, kind: 'output' },
      ]),
      'the manager link',
    )
    links.push(link)
    const input = link.ports[CONSTRUCT_MANAGER_ID]
    const reader = link.ports[CONSTRUCT_MANAGER_READER_ID]
    const applied: string[] = []
    reader.subscribe((event: HubEvent) => {
      if (event.type === 'applied') {
        applied.push(event.input.type)
      }
    })
    const submit = async (item: { type: string; payload?: unknown }) => {
      const result = await within(input.submit(item), item.type)
      expect(result).toMatchObject({ ok: true })
      return result
    }
    return { read: () => reader.read(), applied, submit }
  }

  const start = async (extra: object = {}) => {
    const process = spawn()
    process.send(startMessage(extra))
    await process.next('ready')
    const manager = await managerLink(process)
    process.send({ t: 'serve' })
    const linkUrl = String((await process.next('serving')).linkUrl)
    return { ...process, manager, linkUrl, port: Number(new URL(linkUrl).port) }
  }

  type Started = Awaited<ReturnType<typeof start>>

  /**
   * Saves `Count.ts` and waits for the scan.
   */
  const reload = async (process: Started, code: string) => {
    await save('Count.ts', code)
    return process.next('scanned')
  }

  /**
   * Gives `play` the version 3, the tick 40, the count 57, and one byte entry. The time is paused.
   */
  const prepare = async (process: Started) => {
    await reload(process, countCode(1, '// 2'))
    await reload(process, countCode(1, '// 3'))
    for (let tick = 0; tick < 40; tick++) {
      await process.manager.submit(timeInputs.advance(50))
    }
    await process.manager.submit(
      storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 57 }),
    )
    await process.manager.submit({ type: 'bytes/add', payload: { hash: HASH, mediaType: 'image/png', size: 3 } })
  }

  const freeze = async (process: Started): Promise<Frozen> => {
    process.send({ t: 'freeze' })
    return process.next<Frozen>('frozen')
  }

  const startSecond = async (extra: object = {}, variables: NodeJS.ProcessEnv = {}) => {
    const process = spawn(variables)
    process.send(startMessage({ restart: true, ...extra }))
    const loaded = await process.next('loaded')
    return { ...process, loaded }
  }

  const resume = async (process: Process, frozen: Frozen) => {
    process.send({ t: 'resume', from: { seq: frozen.seq, state: frozen.state }, earlier: frozen.versions })
    await process.next('ready')
    return managerLink(process)
  }

  const serve = async (process: Process, port: number) => {
    process.send({ t: 'serve', port })
    return String((await process.next('serving')).linkUrl)
  }

  const client = async (linkUrl: string) => {
    const opened = webSocketChannel(new WebSocket(linkUrl)).then((channel) =>
      openLink(channel, [{ id: 'viewer', kind: 'output' }]),
    )
    const link = await within(opened, 'a client')
    links.push(link)
    const events: string[] = []
    link.ports.viewer.subscribe((event) => events.push(event.type))
    return { link, events, read: () => link.ports.viewer.read() }
  }

  it('sends scanned after each scan that loads the folder', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()

    expect(await reload(old, countCode(2))).toEqual({
      t: 'scanned',
      loaded: true,
      digest: expect.any(String) as string,
    })
    await until(() => {
      expect(updateOf(old.manager.read()).version).toBe(2)
    })

    expect(await reload(old, 'export default {')).toEqual({
      t: 'scanned',
      loaded: false,
      digest: expect.any(String) as string,
    })
    await until(() => {
      expect(updateOf(old.manager.read()).reloadError?.message).toContain('Count.ts')
    })
    expect(await old.scanned()).toBe(0)
  })

  it('answers loaded to start with restart, and starts no hub', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const second = await startSecond()

    expect(second.loaded.digest).toBe(await digestOf())
    second.send({ t: 'serve' })
    expect((await second.next('failed')).message).toBe('The construct has not started.')
    // Each message that the process sent before `failed` is here.
    expect(second.messages).toEqual([{ t: 'starting' }])
  })

  it(
    'freezes: stops the ticks, closes the clients, frees the port, and gives the state',
    { timeout: TEST_MS },
    async () => {
      await makeFolder()
      const old = await start()
      await prepare(old)
      await old.manager.submit(timeInputs.setRunning(true))
      const viewer = await client(old.linkUrl)
      await until(() => {
        expect(ticksOf(old.manager.read())).toBeGreaterThan(40)
      })

      const frozen = await freeze(old)
      await within(viewer.link.closed, 'the close of the client')

      expect(viewer.events.at(-1)).toBe('stopping')
      expect(await canListen(old.port)).toBe(true)
      // The start of a second process takes the time of many ticks.
      await startSecond()
      await old.manager.submit({ type: 'bytes/add', payload: { hash: HASH, mediaType: 'image/png', size: 3 } })
      expect(ticksOf(old.manager.read())).toBe(ticksOf(frozen.state))
      expect(frozen.seq).toBeGreaterThan(40)
      expect(countOf(frozen.state)).toBe(countOf(old.manager.read()))
      expect(Object.keys(frozen.state.bytes as ByteIndexPart)).toEqual([HASH])
      expect(frozen.versions.map(([version]) => version)).toEqual([1, 2, 3])
      expect(frozen.versions[2]?.[1].digest).toBe(await digestOf())
      expect(Object.keys(frozen.versions[2]?.[1].digests ?? {})).toEqual(['Color', 'Count'])
    },
  )

  it('thaws on the same port, and the ticks go on', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await prepare(old)
    await old.manager.submit(timeInputs.setRunning(true))
    const frozen = await freeze(old)

    old.send({ t: 'thaw' })

    expect((await old.next('serving')).linkUrl).toBe(old.linkUrl)
    const viewer = await client(old.linkUrl)
    await until(() => {
      expect(ticksOf(viewer.read())).toBeGreaterThan(ticksOf(frozen.state) + 2)
    })
  })

  it('sends no scanned for the first scan after thaw', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await prepare(old)
    await freeze(old)
    await save('Count.ts', countCode(10))

    old.send({ t: 'thaw' })
    await old.next('serving')
    await until(() => {
      expect(updateOf(old.manager.read()).version).toBe(4)
    })
    await reload(old, countCode(11))
    await until(() => {
      expect(updateOf(old.manager.read()).version).toBe(5)
    })

    expect(await old.scanned()).toBe(0)
  })

  it('resumes the state of the first process on the same port, with no input', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await prepare(old)
    const frozen = await freeze(old)

    const second = await startSecond({ running: true })
    const manager = await resume(second, frozen)

    expect(manager.read()).toEqual(frozen.state)
    expect(await serve(second, old.port)).toBe(old.linkUrl)
    const viewer = await client(old.linkUrl)
    expect(viewer.read()).toEqual(frozen.state)
    expect(countOf(viewer.read())).toBe(57)
    expect(ticksOf(viewer.read())).toBe(40)
    expect((viewer.read().time as TimePart).running).toBe(false)
    expect(updateOf(viewer.read())).toMatchObject({ version: 3, reloadError: null })
    expect(second.lines).toContain('the scripts are loaded again (version 3)')

    // The next number follows the freeze, so the process submitted no input.
    expect(await manager.submit(timeInputs.setRunning(true))).toEqual({ ok: true, seq: frozen.seq + 1 })
    await until(() => {
      expect(ticksOf(manager.read())).toBeGreaterThan(42)
    })
    expect(countOf(manager.read())).toBe((countOf(frozen.state) as number) + ticksOf(manager.read()) - 40)
    expect(manager.applied).not.toContain('update/reload')

    second.send({ t: 'freeze' })
    const again = await second.next<Frozen>('frozen')
    expect(again.versions).toEqual(frozen.versions)
  })

  it.each([
    ['a new text', countCode(10), 10],
    ['the text of an earlier version', countCode(1, '// 2'), 1],
  ])(
    'reloads at the next version when Count.ts changes to %s after the freeze',
    { timeout: TEST_MS },
    async (_name, code, step) => {
      await makeFolder()
      const old = await start()
      await prepare(old)
      const frozen = await freeze(old)
      await save('Count.ts', code)

      const second = await startSecond()
      const manager = await resume(second, frozen)

      expect(updateOf(manager.read())).toMatchObject({ version: 4, digest: await digestOf() })
      expect(countOf(manager.read())).toBe(57)
      expect(second.lines).toContain('the scripts are loaded again (version 4): Count')
      await serve(second, old.port)
      await manager.submit(timeInputs.advance(50))
      expect(countOf(manager.read())).toBe(57 + step)

      second.send({ t: 'freeze' })
      const again = await second.next<Frozen>('frozen')
      expect(again.versions.map(([version]) => version)).toEqual([1, 2, 3, 4])
      expect(again.seq).toBe(frozen.seq + 2)
    },
  )

  it('clears the reloadError of a load that failed in the first process', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await prepare(old)
    await reload(old, ENV_CODE)
    await until(() => {
      expect(updateOf(old.manager.read()).reloadError?.message).toContain('not here')
    })
    const frozen = await freeze(old)
    expect(updateOf(frozen.state).version).toBe(3)
    expect(updateOf(frozen.state).reloadError?.message).toContain('not here')

    const second = await startSecond({}, { LOADS_HERE: '1' })
    const manager = await resume(second, frozen)

    expect(updateOf(manager.read())).toMatchObject({ version: 4, digest: await digestOf(), reloadError: null })
    await serve(second, old.port)
    await save('Count.ts', countCode(11))
    await second.next('scanned')
    await until(() => {
      expect(updateOf(manager.read())).toMatchObject({ version: 5, reloadError: null })
    })
  })

  it(
    'clears the reloadError when the script is reverted to the version after the freeze',
    { timeout: TEST_MS },
    async () => {
      await makeFolder()
      const old = await start()
      await prepare(old)
      const reverted = await digestOf()
      await reload(old, ENV_CODE)
      await until(() => {
        expect(updateOf(old.manager.read()).reloadError?.message).toContain('not here')
      })
      const frozen = await freeze(old)
      await save('Count.ts', countCode(1, '// 3'))
      expect(await digestOf()).toBe(reverted)

      const second = await startSecond()
      const manager = await resume(second, frozen)

      expect(updateOf(manager.read())).toMatchObject({ version: 3, digest: reverted, reloadError: null })
      expect(countOf(manager.read())).toBe(57)
      expect(second.lines).toContain('the scripts are loaded again (version 3)')
    },
  )

  it.each([
    ['loads', countCode(10)],
    ['fails', "throw new Error('late')\n"],
  ])('drops a scan that runs at the freeze and then %s', { timeout: TEST_MS }, async (_name, last) => {
    await makeFolder()
    const old = await start()
    await save('Count.ts', heldCode(last))
    await old.next('load-held')
    const frozen = await freeze(old)

    old.send({ t: 'load-release' })
    // The rest of the scan waits for no I/O, so it ends before the process reads the ping.
    await old.next('load-released')

    expect(await old.scanned()).toBe(0)
    expect(old.manager.read()).toEqual(frozen.state)
  })

  it('loads a file that changes after loaded and before serve', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await prepare(old)
    const frozen = await freeze(old)
    const second = await startSecond()
    await save('Count.ts', countCode(10))

    const manager = await resume(second, frozen)
    expect(updateOf(manager.read()).version).toBe(3)
    await serve(second, old.port)

    await second.next('scanned')
    await until(() => {
      expect(updateOf(manager.read()).version).toBe(4)
    })
    expect(updateOf(manager.read()).digest).toBe(await digestOf())
    await manager.submit(timeInputs.advance(50))
    expect(countOf(manager.read())).toBe(67)
  })

  it('answers busy with a working task, and runs on', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start({ holdFreeze: true })
    await old.manager.submit(timeInputs.setRunning(true))
    old.send({ t: 'freeze' })
    await old.next('freeze-held')
    await old.manager.submit({ type: 'update/send', payload: { component: COLOR_COMPONENT, name: 'go' } })
    const heldAt = ticksOf(old.manager.read())

    old.send({ t: 'freeze-release' })
    await old.next('busy')

    expect((old.manager.read().tasks as TasksPart)[COLOR_COMPONENT].status).toBe('working')
    const viewer = await client(old.linkUrl)
    await until(() => {
      expect(ticksOf(viewer.read())).toBeGreaterThan(heldAt + 2)
    })
    expect(old.messages.map((message) => message.t)).not.toContain('frozen')
  })

  it('loads after busy a file that changed during the freeze, with no scanned', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start({ holdFreeze: true })
    old.send({ t: 'freeze' })
    await old.next('freeze-held')
    await save('Count.ts', countCode(10))
    await old.manager.submit({ type: 'update/send', payload: { component: COLOR_COMPONENT, name: 'go' } })

    old.send({ t: 'freeze-release' })
    await old.next('busy')
    await until(() => {
      expect(updateOf(old.manager.read()).version).toBe(2)
    })
    expect(updateOf(old.manager.read()).digest).toBe(await digestOf())
    await reload(old, countCode(11))
    await until(() => {
      expect(updateOf(old.manager.read()).version).toBe(3)
    })

    expect(await old.scanned()).toBe(0)
  })

  it('answers busy with a held fault', { timeout: TEST_MS }, async () => {
    await makeFolder()
    const old = await start()
    await reload(old, "export default { 'time/advance': () => { throw new Error('boom') } }\n")
    await old.manager.submit(timeInputs.advance(50))
    expect(updateOf(old.manager.read()).fault?.message).toBe('boom')

    old.send({ t: 'freeze' })

    await old.next('busy')
    await client(old.linkUrl)
  })
})
