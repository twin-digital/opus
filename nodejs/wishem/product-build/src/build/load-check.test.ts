// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { makeRunBuild } from '../run/run-build.js'
import type { RunBuild } from '../run/run-build.js'
import { HOLD_EARLY } from '../run/run-process.js'
import { checkLoad, loadCheckLine } from './load-check.js'

const TEST_MS = 30_000
const END_LIMIT_MS = 15_000
const HELD_LIMIT_MS = 2000
// The reaper ends up to 500 ms after the child. Each wait has its own limit of at least 3 times that time.
const REAPER_WAIT_MS = 5000
const GONE_WAIT_MS = 15_000
const FIND_WAIT_MS = 5000
const MIB = 1024 * 1024

describe('checkLoad', () => {
  let root: string

  /**
   * Writes a folder with a hand-made `construct.mjs` and gives its path.
   */
  const folderWith = async (name: string, text: string) => {
    const folder = join(root, name)
    await rm(folder, { recursive: true, force: true })
    await mkdir(folder)
    await writeFile(join(folder, 'construct.mjs'), `${text}\n`)
    return folder
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-load-check-'))
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('gives ok for a build that loads', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'loaded',
      "process.send({ type: 'loaded' }, () => process.exit(0)); setInterval(() => undefined, 1000)",
    )

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({ ok: true })
  })

  it('runs under the permission model with an empty environment', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'sandbox',
      [
        'const { permission, env } = process',
        "const sealed = permission?.has('fs.write') === false && permission.has('child') === false && permission.has('worker') === false",
        "process.send({ type: sealed && Object.keys(env).length === 0 ? 'loaded' : 'load-failed', text: JSON.stringify([sealed, env]), stack: '' }, () => process.exit(0))",
      ].join('\n'),
    )
    process.env.WISHEM_LOAD_CHECK_SECRET = 'secret'
    try {
      expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({ ok: true })
    } finally {
      delete process.env.WISHEM_LOAD_CHECK_SECRET
    }
  })

  it('gives failed with the text and the stack of the message', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'failed',
      "process.send({ type: 'load-failed', text: 'boom', stack: 'Error: boom\\n    at construct.mjs:1:1' }, () => process.exit(1))",
    )

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'failed',
      text: 'boom',
      stack: 'Error: boom\n    at construct.mjs:1:1',
    })
  })

  it('gives exit with the code for a process that ends with no answer', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('exit', 'process.exit(3)')

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'exit',
      code: 3,
      signal: null,
    })
  })

  it('gives exit with the signal for a process that a signal ends', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('signal', "process.kill(process.pid, 'SIGKILL')")

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'exit',
      code: null,
      signal: 'SIGKILL',
    })
  })

  it('gives exit and does not reject when the process cannot start', { timeout: TEST_MS }, async () => {
    const folder = join(root, 'missing')

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'exit',
      code: null,
      signal: null,
    })
  })

  it('starts the process with --check in the build folder', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'argv',
      [
        "const ok = process.argv.slice(2).join(' ') === '--check' && process.cwd() === process.argv[1].replace(/\\/construct\\.mjs$/, '')",
        "process.send({ type: ok ? 'loaded' : 'load-failed', text: process.cwd(), stack: '' }, () => process.exit(0))",
      ].join('\n'),
    )

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({ ok: true })
  })

  it('keeps the first answer', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'twice',
      "process.send({ type: 'load-failed', text: 'a', stack: 'b' }); process.send({ type: 'loaded' }, () => process.exit(0))",
    )

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'failed',
      text: 'a',
      stack: 'b',
    })
  })

  it('takes no answer from a message of another type or with no text', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'strange',
      [
        "process.send({ type: 'other' })",
        "process.send({ type: 'load-failed', text: 1, stack: 'b' })",
        "process.send({ type: 'load-failed', text: 'a', stack: 2 })",
        'process.send(null, () => process.exit(4))',
      ].join('\n'),
    )

    expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({
      ok: false,
      reason: 'exit',
      code: 4,
      signal: null,
    })
  })

  it('leaves no timer of its limit after it gives an answer', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('timer', "process.send({ type: 'loaded' }, () => process.exit(0))")
    const timers = () => process.getActiveResourcesInfo().filter((name) => name === 'Timeout').length
    const before = timers()

    expect(await checkLoad({ folder, limitMs: 60_000 })).toEqual({ ok: true })
    expect(timers()).toBeLessThanOrEqual(before)
  })

  it('starts a reaper of the check process that runs while the check runs', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('reaped', 'setInterval(() => undefined, 1000)')
    const result = checkLoad({ folder, limitMs: HELD_LIMIT_MS })
    const pid = await childPidOf(folder)

    expect(reaperOf(pid)).toBe(true)

    expect(await result).toEqual({ ok: false, reason: 'limit', limitMs: HELD_LIMIT_MS })
    await waitFor(() => !reaperOf(pid), REAPER_WAIT_MS, 'the reaper did not end')
  })

  it('gets a 1 MiB answer in full', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'big-answer',
      [
        `const big = 'x'.repeat(${String(MIB)})`,
        "process.send({ type: 'load-failed', text: big, stack: big }, () => process.exit(1))",
      ].join('\n'),
    )

    const result = await checkLoad({ folder, limitMs: END_LIMIT_MS })

    expect(result).toMatchObject({ ok: false, reason: 'failed' })
    expect((result as { text: string }).text).toHaveLength(MIB)
  })

  it(
    'drains 1 MiB on stdout and on stderr that a child must write before it answers',
    { timeout: TEST_MS },
    async () => {
      const folder = await folderWith(
        'drain',
        [
          `const big = 'x'.repeat(${String(MIB)})`,
          "process.stdout.write(big, () => process.stderr.write(big, () => process.send({ type: 'loaded' }, () => process.exit(0))))",
          'setInterval(() => undefined, 1000)',
        ].join('\n'),
      )

      expect(await checkLoad({ folder, limitMs: END_LIMIT_MS })).toEqual({ ok: true })
    },
  )

  it('reads and drops 1 MiB of output from a package that starts an interval', { timeout: TEST_MS }, async () => {
    const build = await printing()

    expect(await checkLoad({ folder: build.folder, limitMs: END_LIMIT_MS })).toEqual({ ok: true })
  })

  it('kills a check that does not end, gives limit, and leaves no process', { timeout: TEST_MS }, async () => {
    const folder = await folderWith('held', "process.send({ type: 'loaded' })")
    const result = checkLoad({ folder, limitMs: HELD_LIMIT_MS, preload: HOLD_EARLY })
    const pid = await childPidOf(folder)

    expect(await result).toEqual({ ok: false, reason: 'limit', limitMs: HELD_LIMIT_MS })

    await waitFor(() => !reaperOf(pid), REAPER_WAIT_MS, 'the reaper did not end')
    await untilGone(pid)
  })

  it('kills with SIGKILL a check that ignores SIGTERM', { timeout: TEST_MS }, async () => {
    const folder = await folderWith(
      'stubborn',
      "process.on('SIGTERM', () => undefined); setInterval(() => undefined, 1000)",
    )
    const result = checkLoad({ folder, limitMs: HELD_LIMIT_MS })
    const pid = await childPidOf(folder)

    expect(await result).toEqual({ ok: false, reason: 'limit', limitMs: HELD_LIMIT_MS })

    await waitFor(() => !reaperOf(pid), REAPER_WAIT_MS, 'the reaper did not end')
    await untilGone(pid)
  })

  it('fails the wait for the end of a process that stays', () => {
    return expect(untilGone(process.pid, 100)).rejects.toThrow(`the process ${String(process.pid)} stays after 100 ms`)
  })

  describe('loadCheckLine', () => {
    it('names the limit in seconds', () => {
      expect(loadCheckLine({ ok: false, reason: 'limit', limitMs: 2000 })).toBe(
        'wishem: the load check of construct.mjs did not end in 2 seconds',
      )
    })

    it('names the exit code', () => {
      expect(loadCheckLine({ ok: false, reason: 'exit', code: 3, signal: null })).toBe(
        'wishem: the load check of construct.mjs ended with exit code 3',
      )
    })

    it('names the signal', () => {
      expect(loadCheckLine({ ok: false, reason: 'exit', code: null, signal: 'SIGKILL' })).toBe(
        'wishem: the load check of construct.mjs ended with the signal SIGKILL',
      )
    })
  })

  const printingBuilds: RunBuild[] = []

  afterAll(async () => {
    await Promise.all(printingBuilds.map((build) => build.dispose()))
  })

  /**
   * A real build whose script prints 1 MiB and starts an interval when `construct.mjs` loads it.
   */
  const printing = async (): Promise<RunBuild> => {
    const build = await makeRunBuild({
      scripts: {
        Count:
          "if (import.meta.url.endsWith('construct.mjs')) { process.stdout.write('x'.repeat(1024 * 1024)); setInterval(() => undefined, 1000) }\nexport default {}\n",
      },
    })
    printingBuilds.push(build)
    return build
  }
})

/**
 * True when a process with this ID exists.
 */
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * Waits until the process is gone. The check can read "alive" for a short time after a kill, so it polls and fails
 * after `ms` when the process stays.
 */
const untilGone = (pid: number, ms = GONE_WAIT_MS): Promise<void> =>
  waitFor(() => !alive(pid), ms, `the process ${String(pid)} stays after ${String(ms)} ms`)

/**
 * The lines that `pgrep -f` finds for `pattern`.
 */
const pgrep = (pattern: string): string[] => {
  try {
    return execFileSync('pgrep', ['-f', pattern], { encoding: 'utf8' }).trim().split('\n')
  } catch {
    return []
  }
}

/**
 * True when a reaper of the child `pid` of this process runs.
 */
const reaperOf = (pid: number): boolean => pgrep(`${String(process.pid)} ${String(pid)}$`).length > 0

/**
 * Polls until `check` is true. The wait has its own limit.
 */
const waitFor = async (check: () => boolean, ms: number, message: string): Promise<void> => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(message)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

/**
 * The process ID of the check process that runs `construct.mjs` in `folder`.
 */
const childPidOf = async (folder: string): Promise<number> => {
  let pid = 0
  await waitFor(
    () => {
      pid = Number(pgrep(`${folder}/construct.mjs --check`)[0] ?? 0)
      return pid > 0
    },
    FIND_WAIT_MS,
    'no check process',
  )
  return pid
}
