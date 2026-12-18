// @vitest-environment node
// One build in beforeAll (measured: about 0.2 s). The tests run `run.mjs` and end before or at the start of the construct process.
// The beforeAll limit and the limits of the 12 tests add up to 15 + 9 * 5 + 20 + 2 * 10 = 100 seconds.
import { createServer } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanupRuns, groupAlive, linkOf, runProduct, until } from './run-process.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'

const BUILD_MS = 15_000
const USAGE = 'usage: node run.mjs [--port <number>] [--paused] [--godot <path> [-- <godot argument>...]]'
const FAST_MS = 5_000
const RUN_MS = 20_000
const START_MS = 10_000
// More than 3 times the start time of a construct process on a loaded CI runner.
const START_LIMIT_MS = 1500
const AFTER_LIMIT_MS = 500

let build: RunBuild

beforeAll(async () => {
  build = await makeRunBuild()
}, BUILD_MS)

afterAll(async () => {
  await build.dispose()
})

afterEach(cleanupRuns)

describe('run.mjs of a real build: the options and the start', () => {
  it('names the port and the limits in the line for a port that is too large', { timeout: FAST_MS }, async () => {
    const started = runProduct(build.folder, ['--port', '70000'], { exitMs: FAST_MS })

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('wishem: the port must be a number from 0 to 65535, not "70000"')
  })

  it.each([
    ['an empty port', ['--port', '']],
    ['a port of 65536', ['--port', '65536']],
    ['a port with a sign', ['--port', '-1']],
    ['a port that is not a number', ['--port', 'many']],
    ['an empty path of Godot', ['--godot', '']],
    ['arguments for Godot with no --godot', ['--', '--x']],
    ['an option that does not exist', ['--bogus']],
  ])('ends with exit code 2 and the usage line for %s', { timeout: FAST_MS }, async (_name, args) => {
    const started = runProduct(build.folder, args, { exitMs: FAST_MS })

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain(USAGE)
    expect(started.output()).toMatch(/^wishem: \S/m)
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('refuses --godot for a build with no Godot application with exit code 2', { timeout: FAST_MS }, async () => {
    const started = runProduct(build.folder, ['--port', '0', '--godot', 'godot'], { exitMs: FAST_MS })

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('wishem: this build has no Godot application')
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('refuses a Node.js older than 24 with exit code 1', { timeout: FAST_MS }, async () => {
    const fake = "data:text/javascript,Object.defineProperty(process.versions,'node',{value:'20.1.0'})"
    const child = runProduct(build.folder, ['--port', '0'], {
      exitMs: FAST_MS,
      env: { NODE_OPTIONS: `--import=${fake}` },
    })

    expect(await child.exit).toBe(1)
    expect(child.output()).toContain('wishem: this product needs Node.js 24 or later')
    expect(linkOf(child.output())).toBeUndefined()
  })

  it('accepts the port 65535', { timeout: RUN_MS }, async () => {
    const started = runProduct(build.folder, ['--port', '65535'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )

    expect(linkOf(started.output())).toBe('ws://127.0.0.1:65535/link')
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('names the port and ends with exit code 1 when the port is in use', { timeout: START_MS }, async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const port = (blocker.address() as { port: number }).port
    try {
      const started = runProduct(build.folder, ['--port', String(port)], { exitMs: START_MS })

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain(`wishem: port ${String(port)} is in use`)
      expect(linkOf(started.output())).toBeUndefined()
    } finally {
      await new Promise((resolve) => blocker.close(resolve))
    }
  })

  it('ends with exit code 2 for a start limit of 0', { timeout: FAST_MS }, async () => {
    const started = runProduct(build.folder, ['--port', '0'], {
      env: { WISHEM_TEST_START_LIMIT_MS: '0' },
      exitMs: FAST_MS,
    })

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('WISHEM_TEST_START_LIMIT_MS must be a positive integer, not "0"')
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('ends with exit code 2 for a Godot kill limit that is not a positive integer', { timeout: FAST_MS }, async () => {
    const started = runProduct(build.folder, ['--port', '0'], {
      env: { WISHEM_TEST_GODOT_KILL_MS: '0' },
      exitMs: FAST_MS,
    })

    expect(await started.exit).toBe(2)
    expect(started.output()).toContain('WISHEM_TEST_GODOT_KILL_MS must be a positive integer, not "0"')
    expect(linkOf(started.output())).toBeUndefined()
  })

  it('keeps a construct process that listens in the start limit', { timeout: RUN_MS }, async () => {
    const spawnedAt = Date.now()
    const started = runProduct(build.folder, ['--port', '0'], {
      env: { WISHEM_TEST_START_LIMIT_MS: String(START_LIMIT_MS) },
    })
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
      START_MS,
    )

    const passedAt = spawnedAt + START_LIMIT_MS + AFTER_LIMIT_MS
    // eslint-disable-next-line wishem/no-fixed-wait -- the test must pass the start limit of the product
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, passedAt - Date.now())))

    expect(started.output()).not.toContain('did not start')
    expect(started.child.exitCode).toBeNull()
    expect(groupAlive(started)).toBe(true)
  })

  it(
    'names the port 4770 and ends with exit code 1 when it gets no port and 4770 is in use',
    { timeout: START_MS },
    async (context) => {
      const blocker = createServer()
      const held = await new Promise<boolean>((resolve) => {
        blocker.once('error', () => {
          resolve(false)
        })
        blocker.listen(4770, '127.0.0.1', () => {
          resolve(true)
        })
      })
      // Another run holds 4770 and can free it before the start: the test needs the hold.
      if (!held) {
        context.skip()
      }
      try {
        const started = runProduct(build.folder, [], { exitMs: START_MS })

        expect(await started.exit).toBe(1)
        expect(started.output()).toContain('wishem: port 4770 is in use')
      } finally {
        await new Promise((resolve) => blocker.close(resolve))
      }
    },
  )
})
