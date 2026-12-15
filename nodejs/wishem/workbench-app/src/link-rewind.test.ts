// @vitest-environment node
/**
 * Runs `scripts/link-rewind.ts` as a child process against an in-process construct with a scripted history.
 * Limits: the start of the construct 10 s (expected 1 s), each input and each listen 3 s (under 1 s), the close of the
 * construct 5 s (under 1 s), and the client run 30 s (5 s). The run with no answer has a client limit of 1 s,
 * and the same 30 s for its run (2 s).
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { startConstruct } from '@thrashplay/wishem-host-nodejs'
import type { Input, ModelSubsystem } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { limitFrom } from '../scripts/link-rewind-limit.ts'

const model = join(import.meta.dirname, '..', 'tests', 'fixtures', 'tasks-milestone', 'workbench', 'model')
const client = join(import.meta.dirname, '..', 'scripts', 'link-rewind.ts')

const G = 'c_2a7f4c19-8e53-4b06-9d12-c5e0a8f3b764'
const F_ROUND = 'fld_c47d1e96-8f02-4a5b-93c8-5b1a7e2f4d09'
const USAGE = 'Usage: node link-rewind.ts --component <id> [--url <link>]'

const START_MS = 10_000
const RUN_MS = 30_000
const SHORT_LIMIT_MS = 1000
const INPUT_MS = 3000
const LISTEN_MS = 3000
const CLOSE_MS = 5000
const TEST_MS = 60_000

/**
 * The part `tasks` of the test. An input sets the entry of a component. The default `seq` of the entry is the input.
 */
const tasks: ModelSubsystem<Readonly<Record<string, unknown>>> = {
  id: 'tasks',
  inputs: ['tasks/script'],
  initial: {},
  apply: (part, input) => {
    const { component, entry } = input.payload as { component: string; entry: object }
    return { ...part, [component]: { seq: input.seq, error: null, ...entry } }
  },
}

const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const listen = (server: Server) =>
  within(
    new Promise<string>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        resolve(`ws://127.0.0.1:${String((server.address() as AddressInfo).port)}/link`)
      })
    }),
    'the listen',
    LISTEN_MS,
  )

describe('link-rewind', () => {
  let folder = ''
  let construct: Awaited<ReturnType<typeof startConstruct>> | undefined
  const children: ChildProcess[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'link-rewind-'))
  })

  afterEach(async () => {
    children.splice(0).forEach((child) => child.kill('SIGKILL'))
    try {
      await within(construct?.close() ?? Promise.resolve(), 'the close of the construct', CLOSE_MS)
    } finally {
      construct = undefined
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  })

  const run = (args: string[], env: NodeJS.ProcessEnv = {}) => {
    const child = spawn('node', [client, ...args], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    children.push(child)
    let output = ''
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const done = new Promise<{ code: number | null; lines: string[] }>((resolve) => {
      child.once('close', (code) => {
        resolve({ code, lines: output.split('\n').filter((line) => line !== '') })
      })
    })
    return within(done, `the client: ${args.join(' ')}`, RUN_MS)
  }

  const start = async () => {
    cpSync(model, join(folder, 'model'), { recursive: true })
    const started = await within(
      startConstruct({ folder: join(folder, 'model'), port: 0, subsystems: [tasks], log: () => undefined }),
      'the start of the construct',
      START_MS,
    )
    construct = started
    const port = started.hub.attach({ id: 'history', kind: 'input' })
    const submit = async (input: Input) => {
      const result = await within(port.submit(input), `the input ${input.type}`, INPUT_MS)
      if (!result.ok) {
        throw new Error(`refused: ${input.type}`)
      }
      return result.seq
    }
    const setRound = (value: number) => submit(storeInputs().setField({ component: G, field: F_ROUND, value }))
    const setEntry = (entry: object) => submit({ type: 'tasks/script', payload: { component: G, entry } })
    const fields = () =>
      (port.read().store as Model).entities.flatMap((e) => e.components).find((c) => c.id === G)?.fields ?? {}
    return { url: started.linkUrl, hub: started.hub, setRound, setEntry, fields }
  }

  it('rewinds to the input before the mark and replays', { timeout: TEST_MS }, async () => {
    const { url, setRound, setEntry, fields } = await start()
    await setRound(1)
    await setEntry({ status: 'idle', outOfDate: true })
    const mark = await setEntry({ status: 'idle', outOfDate: false })
    const last = await setRound(2)
    const current = fields()
    const { code, lines } = await run(['--url', url, '--component', G])
    expect(lines).toEqual([
      `rewound to ${String(mark - 1)} (input ${String(last + 1)})`,
      `fields: ${JSON.stringify({ ...current, [F_ROUND]: 1 })}`,
      'task: {"status":"idle","error":null,"outOfDate":true}',
      `replayed to ${String(last)} (input ${String(last + 2)})`,
      `fields: ${JSON.stringify(current)}`,
      'task: {"status":"idle","error":null,"outOfDate":false}',
    ])
    expect(code).toBe(0)
    expect(fields()).toEqual(current)
  })

  it('sends no input for a component with no task entry', { timeout: TEST_MS }, async () => {
    const { url, hub } = await start()
    const before = hub.record().length
    const result = await run(['--url', url, '--component', 'c_nope'])
    expect(result).toEqual({ code: 1, lines: ['link-rewind: the component c_nope has no task entry'] })
    expect(hub.record()).toHaveLength(before)
  })

  it('reports a refused rewind and sends no second rewind', { timeout: TEST_MS }, async () => {
    const { url, hub, setEntry } = await start()
    const last = await setEntry({ status: 'idle', outOfDate: false, seq: 1000 })
    const before = hub.record().length
    const { code, lines } = await run(['--url', url, '--component', G])
    const problems = [{ message: `The target must be an integer from 0 to ${String(last)}.`, path: ['payload', 'seq'] }]
    expect(lines).toEqual([`link-rewind: the rewind was refused: invalid ${JSON.stringify(problems)}`])
    expect(code).toBe(1)
    expect(hub.record()).toHaveLength(before)
  })

  it('reports a link that cannot open', { timeout: TEST_MS }, async () => {
    const server = createServer()
    const url = await listen(server)
    server.close()
    const { code, lines } = await run(['--url', url, '--component', G])
    expect(lines).toEqual([`link-rewind: cannot open the link ${url}: The socket closed before it opened.`])
    expect(code).toBe(1)
  })

  it('has a limit of 10 s by default', () => {
    expect(limitFrom({})).toBe(10_000)
  })

  it('stops at its limit with no answer', { timeout: TEST_MS }, async () => {
    const sockets: Socket[] = []
    const server = createServer((socket) => sockets.push(socket))
    const url = await listen(server)
    try {
      const env = { WISHEM_LINK_REWIND_LIMIT_MS: String(SHORT_LIMIT_MS) }
      const result = await run(['--url', url, '--component', G], env)
      expect(result).toEqual({ code: 1, lines: ['link-rewind: no answer in 1 s'] })
    } finally {
      sockets.forEach((socket) => socket.destroy())
      server.close()
    }
  })

  it.each([[[]], [['--component', '']], [['--component', G, '--other']]])(
    'prints the usage line for the options %j',
    async (args) => {
      expect(await run(args)).toEqual({ code: 2, lines: [USAGE] })
    },
    TEST_MS,
  )
})
