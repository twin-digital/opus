// @vitest-environment node
// Three builds in beforeAll (measured: about 0.2 s each). The beforeAll limit and the limits of the tests add up to
// 20 + 5 * 20 + 2 * 25 + 8 * 20 = 330 seconds, and each test ends in less than 12 seconds.
import { execFileSync } from 'node:child_process'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { HubEvent } from '@thrashplay/wishem-hub'
import { writeFakeGodot } from './fixture-build.js'
import { COUNT_FIELD, makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  BLOCK_STOP,
  cleanupRuns,
  connect,
  connectWithInput,
  constructPid,
  END_AT_LISTENING,
  freePort,
  groupAlive,
  HOLD_EARLY,
  HOLD_LISTEN,
  isFree,
  linkOf,
  pidAlive,
  runProduct,
  until,
} from './run-process.js'
import type { RunningProduct } from './run-process.js'

const BUILD_MS = 20_000
const TEST_MS = 20_000
const SLOW_TEST_MS = 25_000
const WAIT_MS = 15_000

const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const TRIGGER = 99

/** A script of `Count` that runs `body` when the count changes to the trigger value. */
const onTrigger = (body: string) =>
  `export default { changed: ({ count }) => { if (count === ${String(TRIGGER)}) { ${body} } } }\n`

let build: RunBuild
let blocking: RunBuild
let exiting: RunBuild
let tools: string

beforeAll(async () => {
  build = await makeRunBuild({ godot: true })
  blocking = await makeRunBuild({ scripts: { Count: onTrigger("console.log('script: blocking'); for (;;) {}") } })
  exiting = await makeRunBuild({ godot: true, scripts: { Count: onTrigger('process.exit(3)') } })
  tools = await mkdtemp(join(tmpdir(), 'wishem-stop-tools-'))
}, BUILD_MS)

afterAll(async () => {
  await Promise.all([build.dispose(), blocking.dispose(), exiting.dispose()])
  await rm(tools, { recursive: true, force: true })
})

afterEach(cleanupRuns)

/** Waits for the link line, then gives the process ID of the construct process. */
const linkedConstruct = async (started: RunningProduct): Promise<number> => {
  await until(
    () => linkOf(started.output()) !== undefined,
    () => started.output(),
  )
  const pid = constructPid(started)
  if (pid === undefined) {
    throw new Error(`no construct process:\n${started.output()}`)
  }
  return pid
}

/** Gives the process ID of the construct process as soon as it exists. */
const earlyConstruct = async (started: RunningProduct): Promise<number> => {
  let pid: number | undefined
  await until(
    () => (pid = constructPid(started)) !== undefined,
    () => started.output(),
  )
  return pid ?? 0
}

/** Sets the count of the sample component to the trigger value through the link. Does not wait for the result. */
const trigger = async (started: RunningProduct) => {
  const link = await connectWithInput(linkOf(started.output()) ?? '')
  void link.ports.input
    .submit({ type: 'store/set-field', payload: { component: COUNTER, field: COUNT_FIELD, value: TRIGGER } })
    .catch(() => undefined)
}

const waitEnded = (pid: number, started: RunningProduct) =>
  until(
    () => !pidAlive(pid),
    () => `the construct process ${String(pid)} stays:\n${started.output()}`,
    WAIT_MS,
  )

describe('run.mjs of a real build: the stop', () => {
  it('stops on Ctrl+C with an open link: stopping, exit code 0, and a free port', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = runProduct(build.folder, ['--port', String(port)])
    const pid = await linkedConstruct(started)
    const link = await connect(linkOf(started.output()) ?? '')
    const events: HubEvent[] = []
    link.ports.viewer.subscribe((event) => events.push(event))

    started.signalGroup('SIGINT')

    expect(await started.exit).toBe(0)
    await link.closed
    expect(events.some((event) => event.type === 'stopping')).toBe(true)
    expect(pidAlive(pid)).toBe(false)
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it('ends with exit code 0 and a free port for SIGTERM before the link line', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_LISTEN })
    await until(
      () => started.output().includes('wishem: product fixture'),
      () => started.output(),
    )

    expect(linkOf(started.output())).toBeUndefined()
    const signalled = Date.now()
    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(Date.now() - signalled).toBeLessThan(5000)
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it(
    'ends with exit code 0 for Ctrl+C before the link line, with no wait for the hold',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(build.folder, ['--port', '0'], { preload: HOLD_LISTEN })
      await until(
        () => started.output().includes('wishem: product fixture'),
        () => started.output(),
      )
      const signalled = Date.now()

      started.signalGroup('SIGINT')

      expect(await started.exit).toBe(0)
      expect(Date.now() - signalled).toBeLessThan(5000)
      expect(groupAlive(started)).toBe(false)
    },
  )

  it('ends with exit code 0 when the start fails after a SIGTERM', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_LISTEN })
      await until(
        () => started.output().includes('wishem: product fixture'),
        () => started.output(),
      )

      started.child.kill('SIGTERM')

      expect(await started.exit).toBe(0)
      expect(started.output()).not.toContain('is in use')
      expect(groupAlive(started)).toBe(false)
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })

  it('ends the construct process and frees the port for SIGTERM to run.mjs only', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = runProduct(build.folder, ['--port', String(port)])
    const pid = await linkedConstruct(started)

    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(pidAlive(pid)).toBe(false)
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it(
    'ends with exit code 0 when SIGINT reaches a construct process that holds before its listeners',
    { timeout: TEST_MS },
    async () => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_EARLY })
      const pid = await earlyConstruct(started)

      started.signalGroup('SIGINT')

      expect(await started.exit).toBe(0)
      expect(pidAlive(pid)).toBe(false)
      expect(await isFree(port)).toBe(true)
      expect(groupAlive(started)).toBe(false)
    },
  )

  it(
    'kills a construct process that does not stop, prints the line, and ends with exit code 1',
    { timeout: SLOW_TEST_MS },
    async () => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port)], { preload: BLOCK_STOP, exitMs: WAIT_MS })
      const pid = await linkedConstruct(started)
      const signalled = Date.now()

      started.child.kill('SIGTERM')

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain('wishem: the construct process did not stop in 5 seconds')
      expect(Date.now() - signalled).toBeGreaterThanOrEqual(4500)
      expect(pidAlive(pid)).toBe(false)
      expect(await isFree(port)).toBe(true)
      expect(groupAlive(started)).toBe(false)
    },
  )
})

describe('run.mjs of a real build: the end of run.mjs', () => {
  it('stops the construct process and frees the port when run.mjs gets SIGKILL', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = runProduct(build.folder, ['--port', String(port)])
    const pid = await linkedConstruct(started)
    const link = await connect(linkOf(started.output()) ?? '')
    const events: HubEvent[] = []
    link.ports.viewer.subscribe((event) => events.push(event))

    started.child.kill('SIGKILL')

    // Only a stop of the construct process sends `stopping`. The reaper sends SIGKILL.
    await until(
      () => events.some((event) => event.type === 'stopping'),
      () => `no stopping event:\n${started.output()}`,
    )
    await waitEnded(pid, started)
    expect(await isFree(port)).toBe(true)
  })

  it('ends a construct process with a blocked handler when run.mjs gets SIGKILL', { timeout: TEST_MS }, async () => {
    const port = await freePort()
    const started = runProduct(blocking.folder, ['--port', String(port)])
    const pid = await linkedConstruct(started)
    await trigger(started)
    await until(
      () => started.output().includes('script: blocking'),
      () => started.output(),
    )

    started.child.kill('SIGKILL')

    await waitEnded(pid, started)
    expect(await isFree(port)).toBe(true)
  })
})

describe('run.mjs of a real build: the start', () => {
  it(
    'kills a construct process that does not start, prints the line, and ends with exit code 1',
    { timeout: TEST_MS },
    async () => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port)], {
        preload: HOLD_LISTEN,
        env: { WISHEM_TEST_START_LIMIT_MS: '2000' },
      })
      const pid = await earlyConstruct(started)

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain('wishem: the construct process did not start in 2 seconds')
      expect(pidAlive(pid)).toBe(false)
      expect(await isFree(port)).toBe(true)
      expect(groupAlive(started)).toBe(false)
    },
  )

  it('ends with exit code 1 when the port is in use', { timeout: TEST_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const started = runProduct(build.folder, ['--port', String(port)])

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain(`wishem: port ${String(port)} is in use`)
      expect(groupAlive(started)).toBe(false)
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })
})

describe('run.mjs of a real build: the end of the construct process and of Godot', () => {
  it('stops the construct process and ends with exit code 0 when Godot ends', { timeout: TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'exit', 4)
    const port = await freePort()
    const started = runProduct(build.folder, ['--port', String(port), '--godot', program])

    expect(await started.exit).toBe(0)
    expect(started.output()).toContain('wishem: the Godot application ended (exit code 4)')
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it('stops Godot and ends with the exit code of a construct process that ends', { timeout: TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'wait')
    const port = await freePort()
    const started = runProduct(exiting.folder, ['--port', String(port), '--godot', program])
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )
    await trigger(started)

    expect(await started.exit).toBe(3)
    expect(started.output()).toContain('got SIGTERM')
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it('stops the Godot application that starts while the construct process ends', { timeout: TEST_MS }, async () => {
    const program = join(tools, 'race-godot')
    await writeFile(program, `#!/usr/bin/env node\nsetTimeout(() => process.exit(9), 60000)\n`)
    await chmod(program, 0o755)
    try {
      const started = runProduct(build.folder, ['--port', '0', '--godot', program], { preload: END_AT_LISTENING })

      expect(await started.exit).toBe(5)

      expect(processesOf(program)).toBe('')
    } finally {
      try {
        execFileSync('pkill', ['-KILL', '-f', program])
      } catch {
        // No process is left.
      }
    }
  })
})

/** The `pgrep` output for the processes whose command line holds `text`. */
const processesOf = (text: string): string => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}
