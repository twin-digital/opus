import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Input, Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { childProcessLauncher } from './launchers.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const PROCESS_FILE = fileURLToPath(new URL('../dist/product-construct-process.js', import.meta.url))
const OWN_ERROR_PRELOAD = fileURLToPath(new URL('./script-errors.own-error.preload.ts', import.meta.url))

/**
 * The limit of a wait for a start, a reload, or a line: at least 3 times the expected time of less than 3 seconds.
 */
const WAIT_MS = 10_000

/**
 * The limit of a wait for the result of a send: at least 3 times the expected time of less than 1 second.
 */
const SEND_MS = 5000

/**
 * The limit of the test: more than the sum of its waits (3 times `WAIT_MS`, 2 times `WAIT_MS`, and 8 times `SEND_MS`).
 */
const TEST_MS = 120_000

/**
 * The limit of the cleanup: the close of the manager and the kill of the processes.
 */
const CLEANUP_MS = 30_000

/**
 * The limit of the wait for the end of the process of an own error: at least 3 times the expected time.
 */
const END_MS = 10_000

const LINE = /^wishem: construct play: the script Counter has an asynchronous error: /

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

type State = Readonly<Record<string, unknown>>

const countOf = (state: State): FieldValue | undefined =>
  (state.store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const updateOf = (state: State) => state.update as UpdatePart

const advance: Input = { type: 'time/advance', payload: { ms: 50 } }

const setCount = (value: number): Input => ({
  type: 'store/set-field',
  payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value },
})

/**
 * A script file with the handler `time/advance` that holds `body`.
 */
const scriptCode = (body: string, top = '') => `${top}\nexport default { 'time/advance': ({ count }) => { ${body} } }\n`

const step = 'return { count: Number(count) + 1 }'

interface Case {
  name: string
  top?: string
  body: string
  /**
   * The message of the fault of the first tick, or none.
   */
  fault: string | null
  /**
   * The count after the first tick. Default: 8 with no fault, else 7.
   */
  count?: number
}

const CASES: Case[] = [
  {
    name: 'a floating async function',
    body: `(async () => { throw new Error('float boom') })(); ${step}`,
    fault: null,
  },
  {
    name: 'a socket with no listener of the event error',
    top: "import { connect } from 'node:net'",
    body: `connect(1, '127.0.0.1'); ${step}`,
    fault: null,
  },
  {
    name: 'a returned Proxy of a rejected promise',
    body: "return new Proxy(Promise.reject(new Error('proxy boom')), {})",
    fault: 'The handler gives a promise.',
  },
  {
    name: 'a returned Proxy with a getPrototypeOf trap that starts a rejection',
    body: "return new Proxy(Promise.resolve(), { getPrototypeOf() { void Promise.reject(new Error('trap boom')); return Promise.prototype } })",
    fault: 'The handler gives a promise.',
  },
  {
    name: 'a returned Proxy with a defineProperty trap that starts a rejection',
    body: "return new Proxy(Promise.reject(new Error('define boom')), { defineProperty() { void Promise.reject(new Error('trap boom')); return true } })",
    fault: 'The handler gives a promise.',
  },
  {
    name: 'a returned rejected promise with no prototype',
    body: "const p = Promise.reject(new Error('null boom')); Object.setPrototypeOf(p, null); return p",
    fault: null,
    count: 7,
  },
  {
    name: 'a returned rejected promise of a frozen subclass',
    body: "class P extends Promise {}; Object.freeze(P.prototype); Object.freeze(P); return Object.freeze(P.reject(new Error('sub boom')))",
    fault: 'The handler gives a promise.',
  },
  {
    name: 'a rejection with an error message that is a Symbol',
    body: `const error = new Error('a'); Object.defineProperty(error, 'message', { value: Symbol('m') }); void Promise.reject(error); ${step}`,
    fault: null,
  },
  {
    name: 'a thrown value whose toString starts a rejection',
    body: "throw { toString() { void Promise.reject(new Error('text boom')); return 'thrown text' } }",
    fault: 'thrown text',
  },
  {
    name: 'a thrown error whose message is an object that starts a rejection in toString',
    body: "const error = new Error('a'); Object.defineProperty(error, 'message', { value: { toString() { void Promise.reject(new Error('text boom')); return 'object text' } } }); throw error",
    fault: 'object text',
  },
  {
    name: 'a thrown error whose message is an object with a toJSON that starts a rejection',
    body: "const error = new Error('a'); Object.defineProperty(error, 'message', { value: { toJSON() { void Promise.reject(new Error('json boom')); return {} } } }); void Promise.reject(new Error('own boom')); throw error",
    fault: '[object Object]',
  },
  {
    name: 'a thrown Proxy whose getPrototypeOf starts a rejection and throws',
    body: "throw new Proxy({}, { getPrototypeOf() { void Promise.reject(new Error('trap boom')); throw 1 } })",
    fault: 'The error has no text.',
  },
]

describe('a product construct process with an asynchronous error of a script', () => {
  let hub: Hub
  let tester: Port
  let manager: ConstructManager
  let lines: string[]
  let waiters: (() => void)[]
  let pids: number[]
  let folder = ''
  let scripts = ''
  let ownChild: ChildProcess | undefined
  let opened = false

  const setup = async (code: string) => {
    opened = true
    folder = await mkdtemp(join(tmpdir(), 'wishem-manager-script-errors-'))
    scripts = join(folder, 'scripts')
    await mkdir(scripts, { recursive: true })
    await writeFile(
      join(scripts, 'Counter.script.json'),
      JSON.stringify({ componentType: COUNTER_TYPE, props: { count: COUNT_FIELD } }),
    )
    await writeFile(join(scripts, 'Counter.ts'), code)
    lines = []
    waiters = []
    pids = []
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
    })
    hub.start()
    tester = hub.attach({ id: 'tester', kind: 'input' })
    const launch = childProcessLauncher({ productScripts: scripts })
    manager = attachConstructManager({
      hub,
      log: (line) => {
        lines.push(line)
        for (const waiter of [...waiters]) {
          waiter()
        }
      },
      launch: (start, hooks) =>
        launch(start, {
          ...hooks,
          onProcess: (pid) => {
            pids.push(pid)
            hooks?.onProcess?.(pid)
          },
        }),
    })
  }

  afterEach(async () => {
    ownChild?.kill('SIGKILL')
    ownChild = undefined
    if (!opened) {
      return
    }
    opened = false
    let left: number[]
    try {
      await manager.close()
      if (hub.status === 'running') {
        hub.stop()
      }
    } finally {
      left = pids.filter(alive)
      for (const pid of left) {
        process.kill(pid, 'SIGKILL')
      }
      await rm(folder, { recursive: true, force: true })
    }
    expect(left).toEqual([])
  }, CLEANUP_MS)

  const entry = (): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs.play

  const construct = () => {
    const found = manager.running.get('play')
    if (!found) {
      throw new Error('The construct play does not run.')
    }
    return found
  }

  const stateOf = () => construct().reader.read()

  /**
   * Resolves when `check` is true, tested at each event of `port`. Rejects after `ms`.
   */
  const until = (port: Port, check: () => boolean, what: string, ms: number): Promise<void> =>
    new Promise((resolve, reject) => {
      if (check()) {
        resolve()
        return
      }
      const timer = setTimeout(() => {
        off()
        reject(new Error(`timeout: ${what}`))
      }, ms)
      const off = port.subscribe((_event: HubEvent) => {
        if (check()) {
          clearTimeout(timer)
          off()
          resolve()
        }
      })
    })

  /**
   * Resolves with the line of the index `skip` that matches. Rejects after `WAIT_MS`.
   */
  const lineMatching = (pattern: RegExp, skip = 0): Promise<string> =>
    new Promise((resolve, reject) => {
      const matching = () => lines.filter((line) => pattern.test(line))
      if (matching().length > skip) {
        resolve(matching()[skip])
        return
      }
      const timer = setTimeout(() => {
        waiters = waiters.filter((candidate) => candidate !== waiter)
        reject(new Error(`no line ${String(pattern)} in ${String(WAIT_MS)} ms:\n${lines.join('\n')}`))
      }, WAIT_MS)
      const waiter = () => {
        const found = matching().at(skip)
        if (found !== undefined) {
          clearTimeout(timer)
          waiters = waiters.filter((candidate) => candidate !== waiter)
          resolve(found)
        }
      }
      waiters.push(waiter)
    })

  /**
   * The line, raced with the end of the construct.
   */
  const lineBeforeEnd = (skip = 0): Promise<string> =>
    Promise.race([
      lineMatching(LINE, skip),
      construct().ended.then((message) => {
        throw new Error(`the construct ended before the line: ${message}`)
      }),
    ])

  const counterLines = () =>
    lines.filter((candidate) =>
      candidate.startsWith('wishem: construct play: the script Counter has an asynchronous error: '),
    )

  const start = async (running: boolean) => {
    expect((await tester.submit(constructInputs.start('play', { running }))).ok).toBe(true)
    await until(tester, () => entry()?.status === 'running' || entry()?.status === 'failed', 'the start', WAIT_MS)
    expect(entry()?.status).toBe('running')
  }

  const send = async (input: Input) => {
    const result = await tester.submit(constructInputs.send('play', input))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await until(tester, () => entry()?.lastSend?.seq === seq, 'the result of the send', SEND_MS)
  }

  /**
   * Writes `Counter.ts` in one step: a temporary file outside the folder, and a rename.
   */
  const write = async (code: string) => {
    await writeFile(join(folder, 'Counter.ts.tmp'), code)
    await rename(join(folder, 'Counter.ts.tmp'), join(scripts, 'Counter.ts'))
  }

  const reloaded = (version: number) =>
    until(construct().reader, () => updateOf(stateOf()).version === version, `version ${String(version)}`, WAIT_MS)

  it.each(CASES)(
    'gives one line for $name, and the process, the live state, and the handlers continue',
    { timeout: TEST_MS },
    async ({ top, body, fault, count }) => {
      await setup(scriptCode(body, top))
      await start(false)
      const { pid } = construct()
      await send(setCount(7))
      await send(advance)
      const line = await lineBeforeEnd()
      expect(line).toMatch(LINE)
      expect(updateOf(stateOf()).fault?.message ?? null).toBe(fault)
      expect(countOf(stateOf())).toBe(count ?? (fault === null ? 8 : 7))
      await send(setCount(9))
      expect(alive(pid)).toBe(true)
      expect(construct().pid).toBe(pid)
      expect(entry()?.status).toBe('running')
      expect(countOf(stateOf())).toBe(9)
      expect(pids).toEqual([pid])
      // The process has ended after the close, so no later line is possible.
      await manager.close()
      expect(counterLines()).toHaveLength(1)
    },
  )

  it('gives one line for the errors of two ticks of one load', { timeout: TEST_MS }, async () => {
    await setup(scriptCode(`(async () => { throw new Error('float boom') })(); ${step}`))
    await start(false)
    const { pid } = construct()
    await send(setCount(7))
    await send(advance)
    await lineBeforeEnd()
    await send(advance)
    await send(setCount(9))
    expect(countOf(stateOf())).toBe(9)
    expect(construct().pid).toBe(pid)
    await manager.close()
    expect(counterLines()).toHaveLength(1)
  })

  it('gives one line for the top-level code and a handler of one load', { timeout: TEST_MS }, async () => {
    await setup(
      scriptCode(
        `(async () => { throw new Error('float boom') })(); ${step}`,
        "void Promise.reject(new Error('top boom'))",
      ),
    )
    const seen = lineMatching(LINE)
    seen.catch(() => undefined)
    await start(false)
    const { pid } = construct()
    expect(await Promise.race([seen, construct().ended.then(() => 'ended')])).toContain('top boom')
    await send(setCount(7))
    await send(advance)
    await send(setCount(9))
    expect(countOf(stateOf())).toBe(9)
    expect(construct().pid).toBe(pid)
    await manager.close()
    expect(counterLines()).toHaveLength(1)
  })

  it(
    'gives a line for an error that a getter of the default export starts in the check',
    { timeout: TEST_MS },
    async () => {
      await setup(
        "export default { get 'time/advance'() { void Promise.reject(new Error('getter boom')); return () => undefined } }\n",
      )
      const seen = lineMatching(LINE)
      seen.catch(() => undefined)
      await start(false)
      const { pid } = construct()
      expect(await Promise.race([seen, construct().ended.then(() => 'ended')])).toContain('getter boom')
      await send(setCount(9))
      expect(alive(pid)).toBe(true)
      expect(countOf(stateOf())).toBe(9)
    },
  )

  it('gives a new line after a reload of the script', { timeout: TEST_MS }, async () => {
    await setup(scriptCode(`(async () => { throw new Error('first boom') })(); ${step}`))
    await start(false)
    const { pid } = construct()
    await send(setCount(7))
    await send(advance)
    expect(await lineBeforeEnd()).toContain('first boom')
    await write(scriptCode(`(async () => { throw new Error('second boom') })(); ${step}`))
    await reloaded(2)
    await send(advance)
    expect(await lineBeforeEnd(1)).toContain('second boom')
    await send(setCount(9))
    expect(countOf(stateOf())).toBe(9)
    expect(construct().pid).toBe(pid)
    expect(
      lines.filter((candidate) =>
        candidate.startsWith('wishem: construct play: the script Counter has an asynchronous error: '),
      ),
    ).toHaveLength(2)
  })

  it.each([
    [
      'an error with a message that starts a rejection',
      "const e = new Error('a'); Object.defineProperty(e, 'message', { value: { toString() { void Promise.reject(new Error('leak boom')); return 'object text' } } }); throw e",
      'object text',
    ],
    [
      'a Proxy whose getPrototypeOf starts a rejection and throws',
      "throw new Proxy({}, { getPrototypeOf() { void Promise.reject(new Error('trap boom')); throw 1 } })",
      'The error has no text.',
    ],
  ])(
    'keeps the process and the live state at a reload with a top-level throw of %s',
    { timeout: TEST_MS },
    async (_name, top, text) => {
      await setup(scriptCode(step))
      await start(false)
      const { pid } = construct()
      await send(setCount(7))
      await write(`${top}\n${scriptCode(step)}`)
      await lineMatching(
        new RegExp(`the scripts cannot be loaded again: Counter\\.ts: the code file cannot be loaded: ${text}$`),
      )
      await send(setCount(9))
      expect(alive(pid)).toBe(true)
      expect(construct().pid).toBe(pid)
      expect(entry()?.status).toBe('running')
      expect(countOf(stateOf())).toBe(9)
      expect(pids).toEqual([pid])
    },
  )

  it('gives a line for an error of the top-level code, and the construct runs', { timeout: TEST_MS }, async () => {
    await setup(scriptCode(step, "setTimeout(() => { throw new Error('top boom') }, 0)"))
    const seen = lineMatching(LINE)
    seen.catch(() => undefined)
    await start(false)
    const { pid } = construct()
    expect(await Promise.race([seen, construct().ended.then(() => 'ended')])).toContain('top boom')
    await send(setCount(9))
    expect(alive(pid)).toBe(true)
    expect(countOf(stateOf())).toBe(9)
  })

  it('ends the process with exit code 1 and its text for an error of our own code', { timeout: TEST_MS }, async () => {
    const child = fork(PROCESS_FILE, [], {
      execArgv: ['--import', OWN_ERROR_PRELOAD],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    ownChild = child
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    const code = await new Promise<number | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`the process did not end in ${String(END_MS)} ms`))
      }, END_MS)
      child.once('close', (exit) => {
        clearTimeout(timer)
        resolve(exit)
      })
    })
    expect(code).toBe(1)
    expect(stderr).toContain('own boom')
  })
})
