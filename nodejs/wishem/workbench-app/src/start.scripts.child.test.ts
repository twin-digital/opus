// @vitest-environment node
// Runs the `start` script as a child process with the workbench scripts, and checks the processes.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storeInputs } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'

const script = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const baseScripts = join(import.meta.dirname, '..', '..', 'workbench', 'scripts')
const PORT_RACE_PRELOAD = join(import.meta.dirname, 'start.port-race.preload.ts')
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const APP_BAR_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'

// The expected time of a start is 3 seconds. Each wait has a limit of at least 3 times that.
const LINE_LIMIT_MS = 10_000
const EXIT_LIMIT_MS = 8000
const END_LIMIT_MS = 12_000
const NONE_LIMIT_MS = 3000
const START_LIMIT_WAIT_MS = 18_000
const REAPER_LIMIT_MS = 5000
// The workbench process reads no output of the script process while a handler blocks, so a blocked handler shows as
// CPU time of the script process. The call limit of the host is longer than the test, so only the reaper ends the process.
const BLOCKED_LIMIT_MS = 15_000
const CALL_LIMIT_MS = 120_000
const BLOCKED_CPU_TICKS = 20

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

/**
 * Resolves when `check` is true. Rejects after `ms` with the state.
 */
const until = async (check: () => boolean, describeState: () => string, ms: number) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error(`timeout: ${describeState()}`)
      }
    },
    { timeout: ms, interval: 25 },
  )
}

/**
 * True when the process exists and is not a zombie.
 */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return false
  }
}

/**
 * The CPU time of the process in clock ticks.
 */
const cpuTicks = (pid: number) => {
  try {
    const stat = readFileSync(`/proc/${String(pid)}/stat`, 'utf8')
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
    return Number(fields[11]) + Number(fields[12])
  } catch {
    return 0
  }
}

/**
 * The IDs of the processes that hold the pattern in their command line.
 */
const processesOf = (pattern: string): number[] =>
  spawnSync('pgrep', ['-f', pattern], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => line !== '')
    .map(Number)

const untilNone = async (pattern: string, ms: number) => {
  let found = processesOf(pattern)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        found = processesOf(pattern)
        if (found.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: ms, interval: 100 },
    )
    .catch(() => undefined)
  return found
}

describe('the start script with the workbench scripts, as a process', () => {
  let folder = ''
  let model = ''
  let scripts = ''
  const runs: Run[] = []

  const writeAppBar = (code: string) => {
    writeFileSync(join(scripts, 'AppBar.ts'), code)
  }

  const run = (args: string[], env: Record<string, string> = {}): Run => {
    const child = spawn(
      'node',
      [script, '--model', model, '--scripts', scripts, '--port', '0', '--hub-port', '0', '--no-view-types', ...args],
      { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, ...env } },
    )
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    const started = { child, output: () => text, exit }
    runs.push(started)
    return started
  }

  const running = async (started: Run) => {
    await until(
      () => started.output().includes('wishem: workbench at') || started.child.exitCode !== null,
      () => started.output(),
      LINE_LIMIT_MS,
    )
    const link = /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/.exec(started.output())?.[1]
    const pid = /wishem: workbench scripts run in the process (\d+)/.exec(started.output())?.[1]
    if (link === undefined || pid === undefined) {
      expect.fail(`the script stopped with no address:\n${started.output()}`)
    }
    return { link, scriptPid: Number(pid) }
  }

  /**
   * The reaper of the script process has the IDs of the two processes at the end of its command line.
   */
  const reapersOf = (workbenchPid: number, scriptPid: number) =>
    processesOf(` ${String(workbenchPid)} ${String(scriptPid)}$`)

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-scripts-child-'))
    model = join(folder, 'model')
    cpSync(baseModel, model, { recursive: true })
    scripts = join(folder, 'scripts')
    cpSync(baseScripts, scripts, { recursive: true })
  })

  afterEach(async () => {
    for (const started of runs.splice(0)) {
      try {
        if (started.child.pid !== undefined) {
          process.kill(-started.child.pid, 'SIGKILL')
        }
      } catch {
        // The group is already gone.
      }
    }
    for (const pid of processesOf(folder)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // The process is already gone.
      }
    }
    expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
    rmSync(folder, { recursive: true, force: true })
  }, 5000)

  it(
    'prints the lines in order, and stops with exit code 0 on SIGINT with no process left',
    { timeout: 22_000 },
    async () => {
      const started = run([])
      const { scriptPid } = await running(started)
      const pattern = new RegExp(
        `^wishem: model ${model}\\nwishem: scripts ${scripts}\\nwishem: workbench scripts run in the process ${String(scriptPid)}\\nwishem: link at ws://127\\.0\\.0\\.1:\\d+/link\\nwishem: tool server at \\S+\\nwishem: secret store at \\S+\\nwishem: workbench at http://127\\.0\\.0\\.1:\\d+/\\n`,
      )
      expect(started.output()).toMatch(pattern)
      expect(alive(scriptPid)).toBe(true)

      started.child.kill('SIGINT')

      expect(
        await Promise.race([started.exit, new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'late'))]),
      ).toBe(0)
      expect(alive(scriptPid)).toBe(false)
      expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
      expect(await untilNone(` ${String(started.child.pid)} ${String(scriptPid)}$`, NONE_LIMIT_MS)).toEqual([])
    },
  )

  it(
    'stops with exit code 0 on SIGTERM while the start of the script process is held',
    { timeout: 22_000 },
    async () => {
      const started = run([], { WISHEM_TEST_HOLD_SCRIPT_HOST: '1' })
      await until(
        () => started.output().includes('wishem: the script host start is held') || started.child.exitCode !== null,
        () => started.output(),
        LINE_LIMIT_MS,
      )
      expect(started.output()).toContain('wishem: the script host start is held')
      expect(started.output()).not.toContain('wishem: workbench scripts run')

      started.child.kill('SIGTERM')

      const code = await Promise.race([
        started.exit,
        new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'late')),
      ])
      expect({ code, output: started.output() }).toMatchObject({ code: 0 })
      expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
    },
  )

  it(
    'starts when another server takes the port that the page probed, and stops on SIGTERM',
    { timeout: 22_000 },
    async () => {
      const started = run([], { NODE_OPTIONS: `--import ${PORT_RACE_PRELOAD}` })
      await until(
        () => started.output().includes('wishem: workbench at') || started.child.exitCode !== null,
        () => started.output(),
        LINE_LIMIT_MS,
      )
      expect(started.output()).toContain('is taken')
      expect(started.output()).toContain('wishem: workbench at')

      started.child.kill('SIGTERM')

      const code = await Promise.race([
        started.exit,
        new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'late')),
      ])
      expect({ code, output: started.output() }).toMatchObject({ code: 0 })
    },
  )

  it('ends the script process when the workbench process ends with SIGKILL', { timeout: 22_000 }, async () => {
    const started = run([])
    const { scriptPid } = await running(started)
    const workbenchPid = started.child.pid as number

    started.child.kill('SIGKILL')

    await until(
      () => !alive(scriptPid),
      () => 'the script process stays',
      END_LIMIT_MS,
    )
    expect(await untilNone(` ${String(workbenchPid)} ${String(scriptPid)}$`, NONE_LIMIT_MS)).toEqual([])
  })

  it(
    'ends a script process that a handler blocks, in less than 5 seconds after SIGKILL',
    { timeout: 40_000 },
    async () => {
      writeAppBar('export default { changed: () => { while (true) {} } }\n')
      const started = run([], { WISHEM_TEST_SCRIPT_HOST_CALL_LIMIT_MS: String(CALL_LIMIT_MS) })
      const { link: address, scriptPid } = await running(started)
      const workbenchPid = started.child.pid as number
      const idleTicks = cpuTicks(scriptPid)
      const channel = await webSocketChannel(new WebSocket(address))
      const link = await openLink(channel, [{ id: 'tester', kind: 'input' }])
      try {
        void link.ports.tester
          .submit(storeInputs().setField({ component: APP_BAR_COMPONENT, field: TITLE, value: 'A' }))
          .catch(() => undefined)
        await until(
          () => cpuTicks(scriptPid) - idleTicks >= BLOCKED_CPU_TICKS,
          () => 'the handler does not block',
          BLOCKED_LIMIT_MS,
        )
        expect(reapersOf(workbenchPid, scriptPid)).toHaveLength(1)
        expect(alive(scriptPid)).toBe(true)

        started.child.kill('SIGKILL')
        const killed = Date.now()
        await until(
          () => !alive(scriptPid),
          () => 'the script process stays',
          REAPER_LIMIT_MS,
        )

        expect(Date.now() - killed).toBeLessThan(REAPER_LIMIT_MS)
        expect(await untilNone(` ${String(workbenchPid)} ${String(scriptPid)}$`, NONE_LIMIT_MS)).toEqual([])
      } finally {
        link.close()
      }
    },
  )

  it('stops the start of a code file that does not end, with the limit of the test', { timeout: 45_000 }, async () => {
    writeAppBar('while (true) {}\nexport default {}\n')
    const started = run([], { WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS: '2000' })
    await until(
      () => started.output().includes(`wishem: scripts ${scripts}`),
      () => started.output(),
      LINE_LIMIT_MS,
    )
    const begun = Date.now()

    const code = await Promise.race([
      started.exit,
      new Promise((resolve) => setTimeout(resolve, START_LIMIT_WAIT_MS, 'late')),
    ])

    const elapsed = Date.now() - begun
    expect(code).toBe(1)
    expect(elapsed).toBeGreaterThanOrEqual(2000)
    expect(elapsed).toBeLessThanOrEqual(6000)
    expect(started.output()).toContain(
      'wishem: the workbench scripts are not correct: the script process did not start in 2 seconds\n',
    )
    expect(await untilNone(folder, NONE_LIMIT_MS)).toEqual([])
  })
})
