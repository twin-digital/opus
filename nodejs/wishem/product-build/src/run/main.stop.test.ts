// @vitest-environment node
// One build in beforeAll (measured: about 0.2 s). The beforeAll limit and the limits of the tests add up to
// 15 + 6 * 15 + 25 = 130 seconds, and each test ends in less than 12 seconds.
import { createServer } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { HubEvent } from '@thrashplay/wishem-hub'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  BLOCK_STOP,
  cleanupRuns,
  connect,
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
import { earlyConstruct, KILL_WAIT_MS, linkedConstruct } from './stop-support.js'

const BUILD_MS = 15_000
const TEST_MS = 15_000
const SLOW_TEST_MS = 25_000
// The signal of run.mjs follows the death of the construct process by this time. The wait of run.mjs is 10 times longer.
const LATE_SIGNAL_MS = 50
// The exit limit of a stop before the link line. The hold of the preload is 10 seconds, so an exit in this time did not wait for it.
const HOLD_EXIT_MS = 8000

let build: RunBuild

beforeAll(async () => {
  build = await makeRunBuild({ godot: true })
}, BUILD_MS)

afterAll(async () => {
  await build.dispose()
})

afterEach(cleanupRuns)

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
    const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_LISTEN, exitMs: HOLD_EXIT_MS })
    await until(
      () => started.output().includes('wishem: product fixture'),
      () => started.output(),
    )

    expect(linkOf(started.output())).toBeUndefined()
    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(await isFree(port)).toBe(true)
    expect(groupAlive(started)).toBe(false)
  })

  it(
    'ends with exit code 0 for Ctrl+C before the link line, with no wait for the hold',
    { timeout: TEST_MS },
    async () => {
      const started = runProduct(build.folder, ['--port', '0'], { preload: HOLD_LISTEN, exitMs: HOLD_EXIT_MS })
      await until(
        () => started.output().includes('wishem: product fixture'),
        () => started.output(),
      )

      started.signalGroup('SIGINT')

      expect(await started.exit).toBe(0)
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

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'ends with exit code 0 when the signal of run.mjs arrives after the construct process died from %s',
    { timeout: TEST_MS },
    async (signal) => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_EARLY })
      const pid = await earlyConstruct(started)

      process.kill(pid, signal)
      await until(
        () => !pidAlive(pid),
        () => started.output(),
      )
      // eslint-disable-next-line wishem/no-fixed-wait -- the late signal is the subject of the test
      await new Promise((resolve) => setTimeout(resolve, LATE_SIGNAL_MS))
      started.child.kill('SIGINT')

      expect(await started.exit).toBe(0)
      expect(await isFree(port)).toBe(true)
      expect(groupAlive(started)).toBe(false)
    },
  )

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'ends with exit code 1 when only the construct process gets %s',
    { timeout: TEST_MS },
    async (signal) => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port)], { preload: HOLD_EARLY })
      const pid = await earlyConstruct(started)

      process.kill(pid, signal)

      expect(await started.exit).toBe(1)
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
      const started = runProduct(build.folder, ['--port', String(port)], { preload: BLOCK_STOP, exitMs: KILL_WAIT_MS })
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
