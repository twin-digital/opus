import { execFile, fork, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, parse } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CodeCheckError, createCodeChecker } from './checker.js'
import type { CodeChecker, CodeCheckerOptions } from './checker.js'
import { NESTED, TIME2, UNION } from './limit-cases.js'
import type { FromProcess } from './messages.js'
import { PROCESS_FILE, processArguments, processForkOptions, workerOptions } from './options.js'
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
  /**
   * Resolves at the exit event of the process, or rejects after the wait limit.
   */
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
    'gives the types of the toolkit to a view in the process, with the map only',
    async () => {
      const UI = '@thrashplay/wishem-ui'
      const packages = { [UI]: dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`)) }
      const probe = start()
      const views = join(base, 'views')
      await mkdir(views)
      const badge = (variant: string) =>
        `${countHead('wishem: ViewTools')}import { Badge } from '${UI}'\n` +
        `const V = ({ count }: P) => <Badge variant='${variant}'>{count}</Badge>\nexport default V\n`
      const view = (code: string, withMap: boolean) =>
        probe.checker.checkCode('view', 'Count', code, COUNT_SIDECAR, [countDefinition], {
          folder: views,
          ...(withMap ? { packages } : {}),
        })
      expect((await view(badge('info'), true)).problems).toEqual([])
      expect((await view(badge('nonsense'), true)).problems[0]).toMatchObject({ file: 'Count.tsx', code: 'TS2322' })
      expect((await view(badge('info'), false)).problems[0]?.message).toContain(
        `The module "${UI}" cannot be imported.`,
      )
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
    'gives the same result for a folder and an import root that end with a slash',
    async () => {
      await writeFile(join(folder, 'colors.ts'), "export const color = '#fff'\n")
      const code = `${HEAD}import { color } from './colors.ts'\nexport default { 'time/advance': () => ({ color }) } satisfies Handlers\n`
      const probe = start()
      const check = (files: { folder: string; importRoot?: string }) =>
        probe.checker.checkCode('script', 'A', code, SIDECAR, [definition], files)
      expect((await check({ folder })).problems).toEqual([])
      expect((await check({ folder: `${folder}/` })).problems).toEqual([])
      expect((await check({ folder: `${folder}/`, importRoot: `${folder}/` })).problems).toEqual([])
      expect((await check({ folder, importRoot: `${base}/` })).problems).toEqual([])
      expect((await check({ folder: `${folder}/`, importRoot: base })).problems).toEqual([])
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
      await probe.exited(first)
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
      await probe.exited(first)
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
      await probe.exited(killed)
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
  // The recovery check runs on `next`, so its cold start does not count against a short limit.
  const expectLimit = async (
    probe: Probe,
    code: string,
    reason: 'time' | 'memory',
    text: string,
    next: Probe = probe,
  ): Promise<void> => {
    const rejected = script(probe, code)
    const caught = await error(rejected)
    const exitsAtRejection = probe.exits.length
    expect(caught.reason).toBe(reason)
    expect(caught.message.startsWith(text)).toBe(true)
    expect(probe.started).toHaveLength(1)
    // onExit came before the rejection.
    expect(exitsAtRejection).toBe(1)
    expect(probe.exits[0]?.pid).toBe(probe.started[0])
    expect((await script(next, GOOD)).problems).toEqual([])
    expect(next.started).toHaveLength(next === probe ? 2 : 1)
    expect(next.started.at(-1)).not.toBe(probe.started[0])
  }

  it('ends types that do not end at the time limit', async () => {
    const probe = start({ timeoutMs: 2000 })
    const next = start({ timeoutMs: 60_000 })
    await expectLimit(probe, UNION, 'time', 'The check did not end in 2 seconds, so it was stopped.', next)
  }, 30_000)

  it('has a time limit of 10 s by default', async () => {
    let onStart: () => void = () => undefined
    const started = new Promise<void>((resolve) => {
      onStart = resolve
    })
    const probe = start({
      onStarted: () => {
        onStart()
      },
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let isEnded = false
      const caught = error(script(probe, UNION)).finally(() => {
        isEnded = true
      })
      await started
      await vi.advanceTimersByTimeAsync(9999)
      expect(isEnded).toBe(false)
      expect(probe.exits).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect((await caught).message).toMatch(/^The check did not end in 10 seconds/)
    } finally {
      vi.useRealTimers()
    }
  }, 30_000)

  it('ends types that need too much memory at the memory limit', async () => {
    const probe = start({ memoryMb: 128, timeoutMs: 20_000 })
    await expectLimit(
      probe,
      TIME2,
      'memory',
      'The check needed more than 128 MB of JavaScript heap, so it was stopped.',
    )
  }, 60_000)

  it('takes a SIGABRT of the process as the memory limit', async () => {
    let isFirst = true
    const probe = start({
      timeoutMs: 60_000,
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
  }, 90_000)

  it('ends the check in the process with no timer of the parent, and the process ends at disconnect', async () => {
    const child = fork(PROCESS_FILE, processArguments(512, 2000), processForkOptions())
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
  }, 30_000)
})

const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'checker.child.ts')
const PACKAGE_FOLDER = fileURLToPath(new URL('../../', import.meta.url))
const isLinux = process.platform === 'linux'

interface ProgramEvent {
  readonly event: string
  readonly [key: string]: unknown
}

interface Program {
  readonly child: ChildProcess
  readonly events: ProgramEvent[]
  /**
   * Resolves with the first event that fits, or rejects after `limitMs`.
   */
  waitFor(match: (event: ProgramEvent) => boolean, limitMs: number): Promise<ProgramEvent>
  /**
   * Resolves at the exit event of the program.
   */
  readonly exited: Promise<string | null>
}

const programs: Program[] = []

afterEach(() => {
  for (const program of programs.splice(0)) {
    program.child.kill('SIGKILL')
  }
})

/**
 * Starts `checker.child.ts`; `viaSh` opens the core limit of the shell to its hard limit.
 */
const startProgram = (args: string[], options: { cwd: string; viaSh?: boolean; mode?: string }): Program => {
  const command = options.viaSh === true ? 'sh' : process.execPath
  const modeArgs = options.mode === undefined ? [] : [options.mode]
  const full =
    options.viaSh === true ?
      ['-c', 'ulimit -S -c "$(ulimit -H -c)" && exec "$0" "$@"', process.execPath, CHILD, ...args, ...modeArgs]
    : [CHILD, ...args, ...modeArgs]
  const child = spawn(command, full, { cwd: options.cwd, stdio: ['ignore', 'pipe', 'ignore'] })
  const events: ProgramEvent[] = []
  const listeners: ((event: ProgramEvent) => void)[] = []
  createInterface({ input: child.stdout }).on('line', (line) => {
    const event = JSON.parse(line) as ProgramEvent
    if (event.event === 'started' || event.event === 'forked') {
      pids.add(event.pid as number)
    }
    events.push(event)
    for (const listener of [...listeners]) {
      listener(event)
    }
  })
  const exited = new Promise<string | null>((resolve) => {
    child.on('exit', (_code, signal) => {
      resolve(signal)
    })
  })
  const program: Program = {
    child,
    events,
    exited,
    waitFor: (match, limitMs) =>
      new Promise<ProgramEvent>((resolve, reject) => {
        const found = events.find(match)
        if (found) {
          resolve(found)
          return
        }
        const timer = setTimeout(() => {
          reject(new Error(`The program printed no fitting event in ${String(limitMs)} ms.`))
        }, limitMs)
        listeners.push((event) => {
          if (match(event)) {
            clearTimeout(timer)
            resolve(event)
          }
        })
      }),
  }
  programs.push(program)
  return program
}

const coreFiles = async (folders: string[]): Promise<string[]> => {
  const found: string[] = []
  for (const directory of folders) {
    try {
      for (const name of await readdir(directory)) {
        if (name.startsWith('core')) {
          found.push(join(directory, name))
        }
      }
    } catch {
      // A folder that cannot be read has no file to report.
    }
  }
  return found.sort()
}

describe('the files that the memory limit leaves', () => {
  it.skipIf(!isLinux)(
    'ends the process with SIGKILL, not SIGABRT, and leaves no core file',
    async () => {
      const work = join(base, 'work')
      await mkdir(work)
      const folders = ['/', work, folder, PACKAGE_FOLDER]
      const before = await coreFiles(folders)
      const program = startProgram(['time2', folder, '128', '20000'], { cwd: work, viaSh: true })
      await program.waitFor((event) => event.event === 'done', 55_000)
      expect(await coreFiles(folders)).toEqual(before)
      expect(program.events.find((event) => event.event === 'exit')).toMatchObject({ signal: 'SIGKILL' })
      expect(program.events.find((event) => event.event === 'error')).toMatchObject({ reason: 'memory' })
    },
    60_000,
  )

  it.skipIf(!isLinux || process.getuid?.() === 0)(
    'ends with SIGABRT and the reason memory for a real abort, and leaves no core file',
    async () => {
      const work = join(base, 'work')
      await mkdir(work)
      const folders = ['/', work, folder, PACKAGE_FOLDER]
      const before = await coreFiles(folders)
      const program = startProgram(['good', folder, '512', '20000'], { cwd: work, viaSh: true, mode: 'abort' })
      await program.waitFor((event) => event.event === 'done', 55_000)
      expect(await coreFiles(folders)).toEqual(before)
      expect(program.events.find((event) => event.event === 'exit')).toMatchObject({ signal: 'SIGABRT' })
      expect(program.events.find((event) => event.event === 'error')).toMatchObject({ reason: 'memory' })
    },
    60_000,
  )
})

describe('the end of a checker', () => {
  it(
    'rejects the running check with closed at close(), and onExit came when close ends',
    async () => {
      const holder: { closing?: Promise<void>; probe?: Probe; exitsAtClose?: number } = {}
      const probe = start({
        timeoutMs: 60_000,
        onStarted: () => {
          holder.closing = holder.probe?.checker.close().then(() => {
            holder.exitsAtClose = holder.probe?.exits.length
          })
        },
      })
      holder.probe = probe
      const caught = await error(script(probe, UNION))
      expect(caught.reason).toBe('closed')
      await holder.closing
      expect(holder.exitsAtClose).toBe(1)
      expect(probe.exits).toHaveLength(1)
      expect(probe.exits[0]?.pid).toBe(probe.started[0])
    },
    TEST_TIMEOUT,
  )

  it('gives the same promise for each call of close()', async () => {
    const probe = start()
    const first = probe.checker.close()
    expect(probe.checker.close()).toBe(first)
    await first
    await probe.checker.close()
  })

  it('rejects checkCode after close with closed', async () => {
    const probe = start()
    await probe.checker.close()
    const caught = await error(script(probe, GOOD))
    expect(caught.reason).toBe('closed')
    expect(probe.started).toEqual([])
  })

  it('ends an idle process at close()', async () => {
    const probe = start()
    await script(probe, GOOD)
    await probe.checker.close()
    expect(probe.exits.map((exit) => exit.pid)).toEqual(probe.started.slice(0, 1))
  })

  it('closes with no process', async () => {
    const probe = start()
    await probe.checker.close()
    expect(probe.started).toEqual([])
    expect(probe.exits).toEqual([])
  })

  it('rejects a waiting check with closed at close()', async () => {
    const holder: { closing?: Promise<void>; waiting?: Promise<CodeCheckError> } = {}
    const probe = start({
      timeoutMs: 60_000,
      onStarted: () => {
        holder.waiting = error(script(probe, GOOD))
        holder.closing = probe.checker.close()
      },
    })
    const running = error(script(probe, UNION))
    expect((await running).reason).toBe('closed')
    expect((await (holder.waiting as Promise<CodeCheckError>)).reason).toBe('closed')
    await holder.closing
  })
})

const isAlive = async (pid: number): Promise<boolean> => {
  try {
    const stat = await readFile(`/proc/${String(pid)}/stat`, 'utf8')
    return stat.slice(stat.lastIndexOf(')') + 2, stat.lastIndexOf(')') + 3) !== 'Z'
  } catch {
    return false
  }
}

/**
 * Waits until a process of a killed program is gone. Rejects after `limitMs`.
 */
const untilGone = async (pid: number, limitMs: number): Promise<void> => {
  await vi.waitFor(
    async () => {
      if (await isAlive(pid)) {
        throw new Error(`The process ${String(pid)} was not gone in ${String(limitMs)} ms.`)
      }
    },
    { timeout: limitMs, interval: 20 },
  )
}

describe('untilGone', () => {
  it('rejects when the process stays', async () => {
    await expect(untilGone(process.pid, 100)).rejects.toThrow('was not gone in 100 ms')
  })
})

describe('a kill of the program that holds the checker', () => {
  // Below the 60 s limit of the check, so a process that waits for its own limit fails.
  const WAIT_LIMIT_MS = 30_000

  it.skipIf(!isLinux)(
    'ends the process of a check that does not end',
    async () => {
      const program = startProgram(['union', folder, '512', '60000'], { cwd: base })
      const started = await program.waitFor((event) => event.event === 'started', 20_000)
      program.child.kill('SIGKILL')
      await untilGone(started.pid as number, WAIT_LIMIT_MS)
    },
    TEST_TIMEOUT,
  )

  it.skipIf(!isLinux)(
    'ends an idle process',
    async () => {
      const program = startProgram(['good', folder, '512', '60000'], { cwd: base, mode: 'idle' })
      await program.waitFor((event) => event.event === 'idle', 20_000)
      const started = program.events.find((event) => event.event === 'started')
      expect(await isAlive(started?.pid as number)).toBe(true)
      program.child.kill('SIGKILL')
      await untilGone(started?.pid as number, WAIT_LIMIT_MS)
    },
    TEST_TIMEOUT,
  )

  it.skipIf(!isLinux)(
    'ends a process that starts when the program dies',
    async () => {
      const program = startProgram(['union', folder, '512', '60000'], { cwd: base, mode: 'fork' })
      const forked = await program.waitFor((event) => event.event === 'forked', 20_000)
      await program.waitFor((event) => event.event === 'sent', 20_000)
      program.child.kill('SIGKILL')
      await untilGone(forked.pid as number, WAIT_LIMIT_MS)
    },
    TEST_TIMEOUT,
  )
})

const nodeMajor = Number(process.versions.node.split('.')[0])
const PERMISSIONS = join(dirname(fileURLToPath(import.meta.url)), 'permissions.child.ts')

interface Attempt {
  readonly name: string
  readonly outcome: string
  readonly code?: string
}
interface Report {
  readonly main: Attempt[]
  readonly env: string[]
  readonly cwd: string
  readonly worker: { attempts: Attempt[]; env: string[]; cwd: string }
}

describe.skipIf(nodeMajor < 26)('what the process can do (Node.js 26)', () => {
  it(
    'refuses a write, a link, a process, a connection, and a server, in the main thread and the worker',
    async () => {
      const target = join(base, 'target')
      await mkdir(target)
      const source = join(base, 'source.js')
      await writeFile(source, '0')
      let connections = 0
      const server = createServer(() => {
        connections += 1
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const port = (server.address() as { port: number }).port
      try {
        const input = JSON.stringify({ workerOptions: workerOptions(512), port, target, source })
        const child = fork(PERMISSIONS, [input], processForkOptions())
        if (child.pid !== undefined) {
          pids.add(child.pid)
        }
        const report = await new Promise<Report>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('The program sent no report.'))
          }, 20_000)
          child.on('message', (message: Report) => {
            clearTimeout(timer)
            resolve(message)
          })
          child.on('exit', () => {
            clearTimeout(timer)
            reject(new Error('The program ended with no report.'))
          })
        })
        const names = ['write', 'hard link', 'symbolic link', 'spawn', 'fork', 'connect', 'server']
        for (const attempts of [report.main, report.worker.attempts]) {
          expect(attempts.map((attempt) => attempt.name)).toEqual(names)
          for (const attempt of attempts) {
            expect(attempt).toEqual({ name: attempt.name, outcome: 'refused', code: 'ERR_ACCESS_DENIED' })
          }
        }
        expect(report.env).toEqual([])
        expect(report.worker.env).toEqual([])
        expect(report.cwd).toBe(parse(process.execPath).root)
        expect(report.worker.cwd).toBe(report.cwd)
        expect(await readdir(target)).toEqual([])
        expect(connections).toBe(0)
      } finally {
        await new Promise<void>((resolve) =>
          server.close(() => {
            resolve()
          }),
        )
      }
    },
    TEST_TIMEOUT,
  )

  it(
    'runs no code of the designer: a top level that writes a file gives no file',
    async () => {
      const written = join(base, 'ran.txt')
      const code = `process.getBuiltinModule('node:fs').writeFileSync(${JSON.stringify(written)}, 'x')\nexport default {}\n`
      const probe = start()
      const result = await script(probe, code)
      expect(result.problems.length).toBeGreaterThan(0)
      await expect(stat(written)).rejects.toMatchObject({ code: 'ENOENT' })
    },
    TEST_TIMEOUT,
  )
})

describe('the import graphs', () => {
  const run = promisify(execFile)
  const INDEX = fileURLToPath(new URL('../../dist/index.js', import.meta.url))
  const PROCESS = fileURLToPath(new URL('../../dist/check/process.js', import.meta.url))

  it('does not load typescript in the main thread of the workbench', async () => {
    const program = [
      "import { registerHooks } from 'node:module'",
      'const seen = new Set()',
      'registerHooks({ resolve: (specifier, context, next) => { const result = next(specifier, context); seen.add(result.url); return result } })',
      'await import(process.argv[1])',
      "console.log(JSON.stringify([...seen].filter((url) => url.includes('/typescript/') || url.endsWith('/check/check-program.js'))))",
    ].join('\n')
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', program, pathToFileURL(INDEX).href], {
      timeout: 60_000,
    })
    expect(JSON.parse(stdout.trim()) as string[]).toEqual([])
  }, 90_000)

  it('does not import typescript in the main thread of the process', async () => {
    const seen = new Set<string>()
    const bare = new Set<string>()
    const crawl = async (file: string): Promise<void> => {
      if (seen.has(file)) {
        return
      }
      seen.add(file)
      const text = await readFile(file, 'utf8').catch(() => '')
      for (const match of text.matchAll(/^(?:import|export)\b[^'"\n]*?['"]([^'"]+)['"]/gm)) {
        const specifier = match[1]
        if (specifier.startsWith('.')) {
          await crawl(join(dirname(file), specifier))
        } else {
          bare.add(specifier)
        }
      }
    }
    await crawl(PROCESS)
    expect([...bare].filter((name) => !name.startsWith('node:'))).toEqual([])
    expect([...seen].map((file) => file.slice(file.lastIndexOf('/') + 1)).sort()).toEqual(['options.js', 'process.js'])
  })
})
