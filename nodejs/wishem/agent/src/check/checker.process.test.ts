import { fork } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CodeCheckError, createCodeChecker } from './checker.js'
import type { CodeChecker, CodeCheckerOptions } from './checker.js'
import { NESTED, TIME2, UNION } from './limit-cases.js'
import type { FromProcess } from './messages.js'
import { PROCESS_FILE, processArguments, processForkOptions } from './options.js'
import { COUNT_SIDECAR, countDefinition, countHead } from './view-test-support.js'

// The tests start real processes of `dist/check/process.js`. Build the package first.
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const TEST_TIMEOUT = 30_000
const WAIT_MS = 10_000

const definition = {
  id: COLOR,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
} as ComponentTypeDefinition
const SIDECAR = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })
const HEAD = "import type { Handlers } from './A.script.gen.ts'\n"
const GOOD = `${HEAD}export default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers\n`
const WRONG = `${HEAD}export default { 'time/advance': () => ({ color: 1 }) } satisfies Handlers\n`
const VIEW = `${countHead('wishem: ViewTools')}const V = ({ count }: P) => <p>{count}</p>\nexport default V\n`
const WRONG_VIEW = `${countHead('wishem: ViewTools')}const V = ({ count }: P) => <p>{String(count).nope}</p>\nexport default V\n`

interface Probe {
  readonly checker: CodeChecker
  readonly started: number[]
  readonly exits: { pid: number; code: number | null; signal: string | null }[]
  /** Resolves at the exit event of the process, or rejects after the wait limit. */
  exited(pid: number): Promise<void>
}

let base: string
let folder: string
const probes: Probe[] = []
const pids = new Set<number>()

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'wishem-checker-'))
  folder = join(base, 'scripts')
  await mkdir(folder)
})

afterEach(async () => {
  for (const probe of probes.splice(0)) {
    await probe.checker.close()
  }
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process is gone.
    }
  }
  pids.clear()
  await rm(base, { recursive: true, force: true })
})

const start = (options: CodeCheckerOptions = {}): Probe => {
  const started: number[] = []
  const exits: Probe['exits'] = []
  const waiters = new Map<number, (() => void)[]>()
  const checker = createCodeChecker({
    ...options,
    onStarted: (pid) => {
      pids.add(pid)
      started.push(pid)
      options.onStarted?.(pid)
    },
    onExit: (pid, code, signal) => {
      exits.push({ pid, code, signal })
      for (const done of waiters.get(pid) ?? []) {
        done()
      }
      options.onExit?.(pid, code, signal)
    },
  })
  const probe: Probe = {
    checker,
    started,
    exits,
    exited: (pid) =>
      new Promise<void>((resolve, reject) => {
        if (exits.some((exit) => exit.pid === pid)) {
          resolve()
          return
        }
        const timer = setTimeout(() => {
          reject(new Error(`The process ${String(pid)} did not exit.`))
        }, WAIT_MS)
        waiters.set(pid, [
          ...(waiters.get(pid) ?? []),
          () => {
            clearTimeout(timer)
            resolve()
          },
        ])
      }),
  }
  probes.push(probe)
  return probe
}

const script = (probe: Probe, code: string, texts?: Record<string, string | null>) =>
  probe.checker.checkCode('script', 'A', code, SIDECAR, [definition], { folder, ...(texts ? { texts } : {}) })

const error = async (promise: Promise<unknown>): Promise<CodeCheckError> => {
  try {
    await promise
  } catch (caught) {
    if (caught instanceof CodeCheckError) {
      return caught
    }
    throw caught
  }
  throw new Error('The promise did not reject.')
}

describe('createCodeChecker with a real process', () => {
  it(
    'passes a correct script and finds the problem of a wrong script',
    async () => {
      const probe = start()
      const good = await script(probe, GOOD)
      expect(good.problems).toEqual([])
      expect(good.props).toEqual({ color: COLOR_FIELD })
      const wrong = await script(probe, WRONG)
      expect(wrong.problems[0]).toMatchObject({ file: 'A.ts', code: 'TS2322' })
    },
    TEST_TIMEOUT,
  )

  it(
    'passes a correct view and finds the problem of a wrong view',
    async () => {
      const probe = start()
      const views = join(base, 'views')
      await mkdir(views)
      const view = (code: string) =>
        probe.checker.checkCode('view', 'Count', code, COUNT_SIDECAR, [countDefinition], { folder: views })
      expect((await view(VIEW)).problems).toEqual([])
      expect((await view(WRONG_VIEW)).problems[0]).toMatchObject({ file: 'Count.tsx', code: 'TS2339' })
    },
    TEST_TIMEOUT,
  )

  it(
    'uses the text of files.texts in place of a file of the disk',
    async () => {
      await writeFile(join(folder, 'colors.ts'), 'export const color = 1\n')
      const code = `${HEAD}import { color } from './colors.ts'\nexport default { 'time/advance': () => ({ color }) } satisfies Handlers\n`
      const probe = start()
      expect((await script(probe, code)).problems[0]).toMatchObject({ code: 'TS2322' })
      const result = await script(probe, code, { 'colors.ts': "export const color = '#fff'\n" })
      expect(result.problems).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the problem of a second script that only files.texts holds',
    async () => {
      const probe = start()
      const other = JSON.stringify({ componentType: COLOR, props: {} })
      const result = await script(probe, GOOD, { 'Other.script.json': other })
      expect(result.problems.some((problem) => problem.message.includes('Other.script.json'))).toBe(true)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives a problem for an import of a file that files.texts removes',
    async () => {
      await writeFile(join(folder, 'colors.ts'), "export const color = '#fff'\n")
      const code = `${HEAD}import { color } from './colors.ts'\nexport default { 'time/advance': () => ({ color }) } satisfies Handlers\n`
      const probe = start()
      expect((await script(probe, code)).problems).toEqual([])
      const result = await script(probe, code, { 'colors.ts': null })
      expect(result.problems.length).toBeGreaterThan(0)
    },
    TEST_TIMEOUT,
  )

  it(
    'runs two checks at one time in one process',
    async () => {
      const probe = start()
      const [first, second] = await Promise.all([script(probe, GOOD), script(probe, WRONG)])
      expect(first.problems).toEqual([])
      expect(second.problems.length).toBeGreaterThan(0)
      expect(probe.started).toHaveLength(2)
      expect(probe.started[0]).toBe(probe.started[1])
    },
    TEST_TIMEOUT,
  )

  it(
    'starts a new process for a check after the idle time',
    async () => {
      const probe = start({ idleMs: 200 })
      await script(probe, GOOD)
      const [first] = probe.started
      expect(first).toBeDefined()
      await probe.exited(first as number)
      await script(probe, GOOD)
      expect(probe.started).toHaveLength(2)
      expect(probe.started[1]).not.toBe(first)
    },
    TEST_TIMEOUT,
  )

  it(
    'starts a new process for a check that is sent in onExit of the idle process',
    async () => {
      let next: ReturnType<typeof script> | undefined
      const holder: { probe?: Probe } = {}
      const probe = start({
        idleMs: 200,
        onExit: () => {
          next ??= script(holder.probe as Probe, GOOD)
        },
      })
      holder.probe = probe
      await script(probe, GOOD)
      const [first] = probe.started
      await probe.exited(first as number)
      expect((await (next as ReturnType<typeof script>)).problems).toEqual([])
      expect(probe.started).toHaveLength(2)
      expect(probe.started[1]).not.toBe(first)
    },
    TEST_TIMEOUT,
  )

  it(
    'rejects with failed when the test kills the process during a check, and the next check runs',
    async () => {
      let isFirst = true
      const probe = start({
        onStarted: (pid) => {
          if (isFirst) {
            isFirst = false
            process.kill(pid, 'SIGKILL')
          }
        },
      })
      const caught = await error(script(probe, GOOD))
      expect(caught.reason).toBe('failed')
      expect(caught.message).toBe('The check process ended (SIGKILL). Check again.')
      const [killed] = probe.started
      await probe.exited(killed as number)
      expect((await script(probe, GOOD)).problems).toEqual([])
      expect(probe.started[1]).not.toBe(killed)
    },
    TEST_TIMEOUT,
  )

  it(
    'rejects with failed for a fault of TypeScript, and the process stays',
    async () => {
      const probe = start()
      const caught = await error(script(probe, NESTED))
      expect(caught.reason).toBe('failed')
      expect(caught.message).toMatch(/^The check failed: /)
      expect((await script(probe, GOOD)).problems).toEqual([])
      expect(probe.started).toHaveLength(2)
      expect(probe.started[1]).toBe(probe.started[0])
      expect(probe.exits).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('the limits of a check', () => {
  const expectLimit = async (probe: Probe, code: string, reason: 'time' | 'memory', text: string): Promise<void> => {
    const rejected = script(probe, code)
    const caught = await error(rejected)
    const exitsAtRejection = probe.exits.length
    expect(caught.reason).toBe(reason)
    expect(caught.message.startsWith(text)).toBe(true)
    expect(probe.started).toHaveLength(1)
    // onExit came before the rejection.
    expect(exitsAtRejection).toBe(1)
    expect(probe.exits[0]?.pid).toBe(probe.started[0])
    expect((await script(probe, GOOD)).problems).toEqual([])
    expect(probe.started).toHaveLength(2)
    expect(probe.started[1]).not.toBe(probe.started[0])
  }

  it(
    'ends types that do not end at the time limit',
    async () => {
      const probe = start({ timeoutMs: 5000 })
      await expectLimit(probe, UNION, 'time', 'The check did not end in 5 seconds, so it was stopped.')
    },
    30_000,
  )

  it(
    'ends types that need too much memory at the memory limit',
    async () => {
      const probe = start({ memoryMb: 128, timeoutMs: 20_000 })
      await expectLimit(probe, TIME2, 'memory', 'The check needed more than 128 MB of JavaScript heap, so it was stopped.')
    },
    60_000,
  )

  it(
    'takes a SIGABRT of the process as the memory limit',
    async () => {
      let isFirst = true
      const probe = start({
        onStarted: (pid) => {
          if (isFirst) {
            isFirst = false
            process.kill(pid, 'SIGABRT')
          }
        },
      })
      const caught = await error(script(probe, GOOD))
      expect(caught.reason).toBe('memory')
      expect(caught.message.startsWith('The check needed more than 512 MB of JavaScript heap')).toBe(true)
      expect(probe.exits[0]?.signal).toBe('SIGABRT')
    },
    TEST_TIMEOUT,
  )

  it(
    'ends the check in the process with no timer of the parent, and the process ends at disconnect',
    async () => {
      const child = fork(PROCESS_FILE, processArguments(512, 5000), processForkOptions())
      if (child.pid !== undefined) {
        pids.add(child.pid)
      }
      const exit = new Promise<string | null>((resolve) => {
        child.on('exit', (_code, signal) => {
          resolve(signal)
        })
      })
      const limit = new Promise<FromProcess>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('The process sent no limit.'))
        }, 20_000)
        child.on('message', (message: FromProcess) => {
          if (message.kind === 'need') {
            const files = Object.fromEntries(message.paths.map((path) => [path, null]))
            child.send({ kind: 'files', id: message.id, files })
          } else if (message.kind === 'limit') {
            clearTimeout(timer)
            resolve(message)
          }
        })
      })
      child.send({
        kind: 'check',
        id: 7,
        request: {
          kind: 'script',
          name: 'A',
          code: UNION,
          sidecar: SIDECAR,
          definitions: [definition],
          folder,
          root: folder,
          others: [],
        },
      })
      expect(await limit).toEqual({ kind: 'limit', id: 7, reason: 'time' })
      expect(child.connected).toBe(true)
      child.disconnect()
      const signal = await Promise.race([
        exit,
        new Promise<string>((resolve) => {
          setTimeout(() => {
            resolve('no exit')
          }, 6000)
        }),
      ])
      expect(signal).toBe('SIGKILL')
    },
    30_000,
  )
})
