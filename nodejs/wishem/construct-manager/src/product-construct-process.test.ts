import { fork, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { hubInputs, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubEvent, RemoteLink } from '@thrashplay/wishem-hub'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID } from './ids.js'
import { childProcessLauncher } from './node.js'
import type { LaunchedConstruct } from './node.js'

const stall = vi.hoisted(() => ({ ms: 0 }))

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:child_process')>()
  return {
    ...original,
    // Blocks this process when the child reports `ready`, before the launcher reads the message.
    fork: (...args: Parameters<typeof original.fork>) => {
      const child = original.fork(...args)
      child.on('message', (message: { t?: string }) => {
        if (message.t === 'ready' && stall.ms > 0) {
          const end = Date.now() + stall.ms
          while (Date.now() < end) {
            // Busy wait.
          }
        }
      })
      return child
    },
  }
})

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const NODE_ENTRY = new URL('../dist/node.js', import.meta.url).href

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const countOf = (state: Readonly<Record<string, unknown>>): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const canListen = (port: number) =>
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
  })

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait polls.
 * Rejects after `ms`.
 */
const untilGone = async (pid: number, ms = 4000): Promise<void> => {
  await vi.waitFor(
    () => {
      if (alive(pid)) {
        throw new Error(`The process ${String(pid)} was not gone in ${String(ms)} ms.`)
      }
    },
    { timeout: ms, interval: 20 },
  )
}

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

const portOf = (linkUrl: string) => Number(new URL(linkUrl).port)

// Each wait on the child process ends in less than 1.2 s; the test timeout is 5000 ms.
const MESSAGE_LIMIT_MS = 4000
const WAIT_LIMIT_MS = 4000

const PROCESS_FILE = fileURLToPath(new URL('../dist/product-construct-process.js', import.meta.url))

describe('the messages of the product construct process', () => {
  const children: ChildProcess[] = []

  afterEach(() => {
    for (const child of children.splice(0)) {
      child.kill('SIGKILL')
    }
  })

  const rawChild = () => {
    const child = fork(PROCESS_FILE, [], { execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
    children.push(child)
    const messages: { t: string; message?: string; count?: number; linkUrl?: string }[] = []
    child.on('message', (message: { t: string }) => messages.push(message))
    const exit = new Promise<number | null>((resolve) => {
      child.once('exit', (code) => {
        resolve(code)
      })
    })
    const seen = (type: string) =>
      new Promise<void>((resolve, reject) => {
        if (messages.some((message) => message.t === type)) {
          resolve()
          return
        }
        const timer = setTimeout(() => {
          child.off('message', onMessage)
          reject(
            new Error(
              `No message of the type ${type} in ${String(MESSAGE_LIMIT_MS)} ms. Seen: ${JSON.stringify(messages)}`,
            ),
          )
        }, MESSAGE_LIMIT_MS)
        const onMessage = (message: { t: string }) => {
          if (message.t === type) {
            clearTimeout(timer)
            child.off('message', onMessage)
            resolve()
          }
        }
        child.on('message', onMessage)
      })
    return { child, messages, exit, seen }
  }

  it('sends failed and ends with the exit code 1 when the product scripts folder is missing', async () => {
    const { child, messages, exit, seen } = rawChild()
    child.send({ t: 'start', id: 'play', model, running: true, productScripts: '/missing/scripts' })
    await seen('failed')
    expect(messages.find((message) => message.t === 'failed')?.message).toContain('/missing/scripts')
    expect(await exit).toBe(1)
  })

  it('answers check-scripts with the count and ends with the exit code 0', async () => {
    const { child, messages, exit, seen } = rawChild()
    child.send({ t: 'check-scripts', folder: SAMPLE_SCRIPTS })
    await seen('checked')
    expect(messages).toEqual([{ t: 'checking' }, { t: 'checked', count: 2 }])
    expect(await exit).toBe(0)
  })

  it('answers check-scripts with refused and the reason scripts for a folder that is missing', async () => {
    const { child, messages, exit, seen } = rawChild()
    child.send({ t: 'check-scripts', folder: '/missing/scripts' })
    await seen('refused')
    expect(messages[1]).toMatchObject({ t: 'refused', reason: 'scripts' })
    expect(await exit).toBe(0)
  })

  it('sends failed and ends with the exit code 1 for serve before start', async () => {
    const { child, messages, exit, seen } = rawChild()
    child.send({ t: 'serve' })
    await seen('failed')
    expect(messages[0]).toEqual({ t: 'failed', message: 'The construct has not started.' })
    expect(await exit).toBe(1)
  })

  it('answers ping with pong', async () => {
    const { child, messages, seen } = rawChild()
    child.send({ t: 'ping' })
    // The child handles the messages in order, so `refused` follows the answer to the ping.
    child.send({ t: 'check-scripts', folder: '/missing/scripts' })
    await seen('refused')
    expect(messages.map((message) => message.t)).toEqual(['pong', 'checking', 'refused'])
  })

  it('serves no byte requests when the start message has readsBytes false', async () => {
    const { child, messages, seen } = rawChild()
    const entries: ByteIndexPart = { [H1]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } }
    child.send({ t: 'start', id: 'play', model, running: true, bytes: entries, readsBytes: false })
    await seen('ready')
    child.send({ t: 'serve' })
    await seen('serving')
    const { port } = new URL(messages.find((message) => message.t === 'serving')?.linkUrl ?? '')
    const answer = await Promise.race([
      fetch(`http://127.0.0.1:${port}/bytes/${H1}`).then((response) => response.status),
      new Promise<string>((resolve) => setTimeout(resolve, 1500, 'no answer')),
    ])
    expect(answer).toBe(404)
    expect(messages.some((message) => message.t === 'bytes-request')).toBe(false)
  })

  it('sends starting before ready', async () => {
    const { child, messages, seen } = rawChild()
    child.send({ t: 'start', id: 'play', model, running: true })
    await seen('ready')
    expect(messages.map((message) => message.t).slice(0, 2)).toEqual(['starting', 'ready'])
  })

  it('ends with the exit code 0 on stop', async () => {
    const { child, seen, exit } = rawChild()
    child.send({ t: 'start', id: 'play', model, running: true })
    await seen('ready')
    child.send({ t: 'serve' })
    await seen('serving')
    child.send({ t: 'stop' })
    expect(await exit).toBe(0)
  })

  it('writes a line and ends with the exit code 1 when it runs with no IPC channel', async () => {
    const child = spawn(process.execPath, [PROCESS_FILE], { stdio: ['ignore', 'ignore', 'pipe'] })
    children.push(child)
    let text = ''
    child.stderr.on('data', (chunk: Buffer) => {
      text += chunk.toString()
    })
    const code = await new Promise<number | null>((resolve) => {
      child.once('exit', (exitCode) => {
        resolve(exitCode)
      })
    })
    expect(code).toBe(1)
    expect(text).toContain('runs as a child process with an IPC channel')
  })
})

describe('the product construct process', () => {
  const launched: LaunchedConstruct[] = []
  const links: RemoteLink[] = []
  const sockets: WebSocket[] = []
  const spawned: ChildProcess[] = []
  const grandchildren: number[] = []
  const groups: number[] = []
  let folder = ''

  const launch = async (
    options: Parameters<typeof childProcessLauncher>[0] = {},
    hooks: Parameters<ReturnType<typeof childProcessLauncher>>[1] = {},
    running = true,
    bytes?: ByteIndexPart,
  ) => {
    const construct = await childProcessLauncher({ productScripts: SAMPLE_SCRIPTS, ...options })(
      { id: 'play', model, running, ...(bytes === undefined ? {} : { bytes }) },
      hooks,
    )
    launched.push(construct)
    return construct
  }

  const connect = async (construct: LaunchedConstruct, subsystem: { id: string; kind: 'input' | 'output' }) => {
    const socket = new WebSocket(construct.linkUrl)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket), [subsystem])
    links.push(link)
    return link.ports[subsystem.id]
  }

  /**
   * Writes the script `Counter` of the type Counter. `code` is the text of `Counter.ts`.
   */
  const writeScripts = async (code: string, name = 'scripts') => {
    const scripts = join(folder, name)
    await mkdir(scripts, { recursive: true })
    await writeFile(
      join(scripts, 'Counter.script.json'),
      JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
    )
    await writeFile(join(scripts, 'Counter.ts'), code)
    return scripts
  }

  afterEach(async () => {
    for (const group of groups.splice(0)) {
      try {
        process.kill(-group, 'SIGKILL')
      } catch {
        // The group is gone.
      }
    }
    for (const parent of spawned.splice(0)) {
      parent.kill('SIGKILL')
    }
    for (const pid of grandchildren.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    for (const link of links.splice(0)) {
      link.close()
    }
    for (const socket of sockets.splice(0)) {
      socket.close()
    }
    for (const construct of launched.splice(0)) {
      await construct.close()
    }
    if (folder !== '') {
      await rm(folder, { recursive: true, force: true })
    }
  })

  const setup = async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-product-construct-process-'))
  }

  it('does not count the start of the process in startMs', { timeout: 40000 }, async () => {
    await setup()
    let resume: NodeJS.Timeout | undefined
    // After `starting`, the start takes less than 1 second.
    const startMs = 4000
    // The process does not run for longer than startMs.
    const hold = (pid: number) => {
      process.kill(pid, 'SIGSTOP')
      resume = setTimeout(() => process.kill(pid, 'SIGCONT'), startMs + 1000)
    }
    try {
      await expect(launch({ startMs }, { onProcess: hold })).resolves.toMatchObject({ id: 'play' })
    } finally {
      clearTimeout(resume)
    }
  })

  it('gives a link whose welcome has the parts time and store and the step length 50', async () => {
    await setup()
    const construct = await launch()
    const port = await connect(construct, { id: 'probe', kind: 'output' })
    expect(Object.keys(port.read())).toEqual(['time', 'update', 'store', 'tasks'])
    expect((port.read().time as TimePart).stepMs).toBe(50)
  })

  it(
    'gives the part bytes with the entries of the start message, and the parts of main with no entries',
    { timeout: 30000 },
    async () => {
      await setup()
      const entries: ByteIndexPart = { [H1]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } }
      // The launch waits for `ready` and `serving`, in the limit `startMs` (10 seconds).
      const withBytes = await launch({}, {}, true, entries)
      const port = await connect(withBytes, { id: 'probe', kind: 'output' })
      expect(Object.keys(withBytes.reader.read())).toEqual(['time', 'bytes', 'update', 'store', 'tasks'])
      expect(Object.keys(port.read())).toEqual(['time', 'bytes', 'update', 'store', 'tasks'])
      expect(port.read().bytes).toEqual(entries)
      const without = await launch()
      expect(Object.keys(without.reader.read())).toEqual(['time', 'update', 'store', 'tasks'])
      await withBytes.close()
      await without.close()
      await untilGone(withBytes.pid)
      await untilGone(without.pid)
    },
  )

  it('gives a link whose welcome has the step length of the start message', async () => {
    await setup()
    const construct = await launch({ stepMs: 200 })
    const port = await connect(construct, { id: 'probe', kind: 'output' })
    expect((port.read().time as TimePart).stepMs).toBe(200)
  })

  it('does not tick the clock before the step of the start message has passed', async () => {
    await setup()
    const construct = await launch({ stepMs: 60000 })
    const before = countOf(construct.reader.read())
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(countOf(construct.reader.read())).toBe(before)
  })

  it('gives a pid that is not this process, and onProcess gets it before the launch resolves', async () => {
    await setup()
    const pids: number[] = []
    const construct = await launch({}, { onProcess: (pid) => pids.push(pid) })
    expect(construct.pid).not.toBe(process.pid)
    expect(pids).toEqual([construct.pid])
    expect(alive(construct.pid)).toBe(true)
  })

  it('grows the count with the scripts of the sample product', async () => {
    await setup()
    const construct = await launch()
    await vi.waitFor(
      () => {
        expect(countOf(construct.reader.read())).toBeGreaterThan(0)
      },
      { timeout: WAIT_LIMIT_MS },
    )
  })

  it('keeps the count with no product scripts', async () => {
    await setup()
    const construct = await childProcessLauncher({ stepMs: 5 })({ id: 'play', model, running: true })
    launched.push(construct)
    await vi.waitFor(
      () => {
        expect((construct.reader.read().time as TimePart).ticks).toBeGreaterThan(3)
      },
      { timeout: WAIT_LIMIT_MS },
    )
    expect(countOf(construct.reader.read())).toBe(0)
  })

  it('gives ok for time/set-running, and the reader holds the value when the result arrives', async () => {
    await setup()
    const construct = await launch()
    const result = await construct.input.submit(timeInputs.setRunning(false))
    expect(result.ok).toBe(true)
    expect((construct.reader.read().time as TimePart).running).toBe(false)
  })

  it('refuses a WebSocket client that takes an ID of the manager', async () => {
    await setup()
    const construct = await launch()
    for (const id of [CONSTRUCT_MANAGER_ID, CONSTRUCT_MANAGER_READER_ID]) {
      await expect(
        connect(construct, { id, kind: id === CONSTRUCT_MANAGER_ID ? 'input' : 'output' }),
      ).rejects.toMatchObject({
        reason: 'id-in-use',
      })
    }
  })

  it('refuses hub/rewind from a WebSocket client and accepts it from the manager', async () => {
    await setup()
    const construct = await launch()
    const client = await connect(construct, { id: 'client', kind: 'input' })
    expect(await client.submit(hubInputs.rewind(0))).toMatchObject({ ok: false, reason: 'not-permitted' })
    expect((await construct.input.submit(hubInputs.rewind(0))).ok).toBe(true)
  })

  it.each(['client', 'task-storage'])('refuses tasks/restore from a WebSocket client with the ID %s', async (id) => {
    await setup()
    const construct = await launch()
    const applied: string[] = []
    construct.reader.subscribe((event: HubEvent) => {
      if (event.type === 'applied') {
        applied.push(event.input.type)
      }
    })
    const client = await connect(construct, { id, kind: 'input' })
    expect(await client.submit({ type: 'tasks/restore', payload: { facts: {} } })).toEqual({
      ok: false,
      reason: 'not-permitted',
      problems: [{ message: 'The link does not permit the input tasks/restore.' }],
    })
    // The reader gets each applied input before the result of a later input of the manager.
    expect((await construct.input.submit(timeInputs.setRunning(false))).ok).toBe(true)
    expect(applied).toContain('time/set-running')
    expect(applied).not.toContain('tasks/restore')
  })

  it('shows no tick to the manager before the first one that it sees has the sequence number 2', async () => {
    await setup()
    stall.ms = 600
    const construct = await launch({ stepMs: 200 })
    stall.ms = 0
    const seen: { type: string; seq: number }[] = []
    construct.reader.subscribe((event: HubEvent) => {
      if (event.type === 'applied') {
        seen.push({ type: event.input.type, seq: event.input.seq })
      }
    })
    await vi.waitFor(
      () => {
        expect(seen.length).toBeGreaterThan(0)
      },
      { timeout: 4000 },
    )
    // update/start has the sequence number 1, and the product construct sends it before the link opens.
    expect(seen[0]).toEqual({ type: 'time/advance', seq: 2 })
  })

  it('applies the inputs of one turn with no tick between them, in 20 runs', async () => {
    await setup()
    const construct = await launch({ stepMs: 5 })
    const record: { type: string; seq: number }[] = []
    construct.reader.subscribe((event: HubEvent) => {
      if (event.type === 'applied') {
        record.push({ type: event.input.type, seq: event.input.seq })
      }
    })
    const set = storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 0 })
    for (let run = 0; run < 20; run++) {
      await construct.input.submit(timeInputs.setRunning(true))
      const before = record.length
      await vi.waitFor(
        () => {
          expect(record.length).toBeGreaterThan(before + 1)
        },
        { timeout: WAIT_LIMIT_MS },
      )
      const last = record[record.length - 1].seq
      const start = record.length
      await Promise.all([
        construct.input.submit(hubInputs.rewind(last - 1)),
        construct.input.submit(set),
        construct.input.submit(timeInputs.setRunning(false)),
      ])
      const at = record.findIndex((item, position) => position >= start && item.type === 'hub/rewind')
      expect(record.slice(at, at + 3).map((item) => item.type)).toEqual([
        'hub/rewind',
        'store/set-field',
        'time/set-running',
      ])
    }
  })

  describe('with product scripts', () => {
    const launchScripts = async (productScripts: string, hooks: { onLine?: (line: string) => void } = {}) => {
      const construct = await childProcessLauncher({ productScripts, stepMs: 10 })(
        { id: 'play', model, running: true },
        hooks,
      )
      launched.push(construct)
      return construct
    }

    it('starts update first, and grows the count with the sample scripts', async () => {
      await setup()
      const construct = await launchScripts(SAMPLE_SCRIPTS)
      await vi.waitFor(
        () => {
          expect(countOf(construct.reader.read())).toBeGreaterThan(2)
        },
        { timeout: WAIT_LIMIT_MS },
      )
      expect((construct.reader.read().update as { begun: boolean }).begun).toBe(true)
    })

    it('writes the fault line of a handler that throws, one time, and pauses the time', async () => {
      await setup()
      const scripts = await writeScripts("export default { 'time/advance': () => { throw new Error('boom') } }\n")
      const lines: string[] = []
      const construct = await launchScripts(scripts, { onLine: (line) => lines.push(line) })
      await vi.waitFor(
        () => {
          expect((construct.reader.read().time as TimePart).running).toBe(false)
        },
        { timeout: WAIT_LIMIT_MS },
      )
      await vi.waitFor(
        () => {
          expect(lines.filter((line) => line.includes('failed at the event'))).toHaveLength(1)
        },
        { timeout: WAIT_LIMIT_MS },
      )
      // A second fault line, if any, comes within a few steps of 50 ms.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(lines.filter((line) => line.includes('failed at the event'))).toEqual([
        'the script Counter failed at the event time/advance: boom',
      ])
    })

    it('rejects the launch with a message that names the file of a script that cannot be loaded, and ends the process', async () => {
      await setup()
      const scripts = await writeScripts('export default {\n')
      const pids: number[] = []
      await expect(
        childProcessLauncher({ productScripts: scripts })(
          { id: 'play', model, running: true },
          { onProcess: (pid) => pids.push(pid) },
        ),
      ).rejects.toThrow('Counter.ts')
      await untilGone(pids[0])
    })

    it('runs the code of a script in the process of the construct', async () => {
      await setup()
      const scripts = await writeScripts(
        "console.log(`pid ${process.pid}`)\nexport default { 'time/advance': () => undefined }\n",
      )
      const lines: string[] = []
      const construct = await launchScripts(scripts, { onLine: (line) => lines.push(line) })
      expect(lines).toContain(`pid ${construct.pid}`)
      expect(construct.pid).not.toBe(process.pid)
    })

    it('writes the line of a reload and ends the process after a reload on close', async () => {
      await setup()
      const scripts = await writeScripts("export default { 'time/advance': () => undefined }\n")
      const lines: string[] = []
      const construct = await launchScripts(scripts, { onLine: (line) => lines.push(line) })
      await writeFile(join(folder, 'Counter.ts.tmp'), "export default { 'time/advance': () => ({ count: 5 }) }\n")
      await rename(join(folder, 'Counter.ts.tmp'), join(scripts, 'Counter.ts'))
      await vi.waitFor(
        () => {
          expect(lines).toContain('the scripts are loaded again (version 2): Counter')
        },
        { timeout: 10000 },
      )
      await vi.waitFor(
        () => {
          expect(countOf(construct.reader.read())).toBe(5)
        },
        { timeout: 10000 },
      )
      await construct.close()
      await untilGone(construct.pid)
    }, 40000)
  })

  it('sends stopping on close, frees the port, ends the process, and gives the same promise', async () => {
    await setup()
    const construct = await launch()
    const client = await connect(construct, { id: 'client', kind: 'output' })
    const events: string[] = []
    client.subscribe((event) => events.push(event.type))
    const first = construct.close()
    const second = construct.close()
    expect(second).toBe(first)
    await first
    expect(events).toContain('stopping')
    expect(await canListen(portOf(construct.linkUrl))).toBe(true)
    await untilGone(construct.pid)
  })

  /**
   * Starts a parent script that launches one product construct, and gives the process IDs and the link URL.
   */
  const startParent = async (productScripts: string, launcherOptions: string, detached: boolean) => {
    const modelFile = join(folder, 'model.json')
    await writeFile(modelFile, JSON.stringify(model))
    const script = join(folder, 'parent-group.mjs')
    await writeFile(
      script,
      `import { readFileSync } from 'node:fs'
import { childProcessLauncher } from ${JSON.stringify(NODE_ENTRY)}
const model = JSON.parse(readFileSync(${JSON.stringify(modelFile)}, 'utf8'))
const construct = await childProcessLauncher({ productScripts: ${JSON.stringify(productScripts)}, ${launcherOptions} })({ id: 'play', model, running: true })
console.log(JSON.stringify({ pid: construct.pid, linkUrl: construct.linkUrl }))
setInterval(() => {}, 1000)
`,
    )
    const parent = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'inherit'], detached })
    spawned.push(parent)
    const info = await new Promise<{ pid: number; linkUrl: string }>((resolve, reject) => {
      let text = ''
      parent.stdout.on('data', (chunk: Buffer) => {
        text += chunk.toString()
        if (text.includes('\n')) {
          resolve(JSON.parse(text.split('\n')[0]) as { pid: number; linkUrl: string })
        }
      })
      parent.once('exit', () => {
        reject(new Error('The parent script ended.'))
      })
    })
    grandchildren.push(info.pid)
    return { parent, ...info }
  }

  it(
    'gives stopping to a client and ends each process when the process group gets SIGINT',
    { timeout: 40000 },
    async () => {
      await setup()
      const { parent, pid, linkUrl } = await startParent(SAMPLE_SCRIPTS, '', true)
      const parentPid = parent.pid as number
      groups.push(parentPid)
      const socket = new WebSocket(linkUrl)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket), [{ id: 'client', kind: 'output' }])
      links.push(link)
      const events: string[] = []
      const waiters = new Map<string, () => void>()
      link.ports.client.subscribe((event) => {
        events.push(event.type)
        waiters.get(event.type)?.()
      })
      const seen = (type: string, timeout: number) =>
        new Promise<void>((resolve, reject) => {
          if (events.includes(type)) {
            resolve()
            return
          }
          const timer = setTimeout(() => {
            reject(new Error(`no ${type} event in ${String(timeout)} ms`))
          }, timeout)
          waiters.set(type, () => {
            clearTimeout(timer)
            resolve()
          })
        })
      await seen('applied', 5000)
      const stopping = seen('stopping', 5000)
      process.kill(-parentPid, 'SIGINT')
      await untilGone(pid, 10000)
      await stopping
      await untilGone(parentPid, 10000)
    },
  )

  it(
    'kills a child under the permission model whose event loop is blocked when it fails a ping',
    { timeout: 20000 },
    async () => {
      await setup()
      const productScripts = await writeScripts("export default { 'time/advance': () => { for (;;) {} } }\n")
      const { pid } = await startParent(productScripts, 'stepMs: 10, pingMs: 100, answerMs: 500, startMs: 60000', false)
      expect(alive(pid)).toBe(true)
      await untilGone(pid, 10000)
    },
  )

  it(
    'leaves no child when the parent gets SIGKILL, and the link refuses a connection',
    { timeout: 30000 },
    async () => {
      await setup()
      const modelFile = join(folder, 'model.json')
      await writeFile(modelFile, JSON.stringify(model))
      const script = join(folder, 'parent.mjs')
      await writeFile(
        script,
        `import { readFileSync } from 'node:fs'
import { childProcessLauncher } from ${JSON.stringify(NODE_ENTRY)}
const model = JSON.parse(readFileSync(${JSON.stringify(modelFile)}, 'utf8'))
const construct = await childProcessLauncher({ productScripts: ${JSON.stringify(SAMPLE_SCRIPTS)} })({ id: 'play', model, running: true })
console.log(JSON.stringify({ pid: construct.pid, linkUrl: construct.linkUrl }))
setInterval(() => {}, 1000)
`,
      )
      const parent = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'inherit'] })
      spawned.push(parent)
      const info = await new Promise<{ pid: number; linkUrl: string }>((resolve, reject) => {
        let text = ''
        parent.stdout.on('data', (chunk: Buffer) => {
          text += chunk.toString()
          const line = text.split('\n')[0]
          if (text.includes('\n')) {
            resolve(JSON.parse(line) as { pid: number; linkUrl: string })
          }
        })
        parent.once('exit', () => {
          reject(new Error('The parent script ended.'))
        })
      })
      grandchildren.push(info.pid)
      expect(alive(info.pid)).toBe(true)
      parent.kill('SIGKILL')
      await untilGone(info.pid, 10000)
      const refused = await new Promise<boolean>((resolve) => {
        const socket = new WebSocket(info.linkUrl)
        socket.addEventListener('error', () => {
          resolve(true)
        })
        socket.addEventListener('open', () => {
          socket.close()
          resolve(false)
        })
      })
      expect(refused).toBe(true)
    },
  )
})

describe('the output streams of the product construct process', () => {
  const children: ChildProcess[] = []
  let folder = ''

  afterEach(async () => {
    for (const child of children.splice(0)) {
      child.kill('SIGKILL')
    }
    await rm(folder, { recursive: true, force: true })
  })

  it('writes the line of an asynchronous script error to the standard error and not to the standard output', async () => {
    folder = await mkdtemp(join(tmpdir(), 'wishem-streams-'))
    await writeFile(
      join(folder, 'Counter.script.json'),
      JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
    )
    await writeFile(
      join(folder, 'Counter.ts'),
      "export default { 'time/advance': () => { setTimeout(() => { throw new Error('late') }, 0) } }\n",
    )
    const child = fork(PROCESS_FILE, [], { execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
    children.push(child)
    let out = ''
    let err = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      err += chunk.toString()
    })
    child.on('message', (message: { t?: string }) => {
      if (message.t === 'ready') {
        child.send({ t: 'serve' })
      }
    })
    child.send({ t: 'start', id: 'play', model, running: true, stepMs: 50, productScripts: folder })
    await vi.waitFor(
      () => {
        if (!err.includes('has an asynchronous error: late')) {
          throw new Error(`No error line on the standard error. Out: ${out} Err: ${err}`)
        }
      },
      { timeout: WAIT_LIMIT_MS, interval: 10 },
    )
    expect(out).not.toContain('asynchronous error')
  })
})
