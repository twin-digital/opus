// @vitest-environment node
// One build with a fake Godot pack in beforeAll (measured: about 0.2 s). The beforeAll limit and the limits of the 4 tests
// add up to 15 + 20 + 10 + 20 + 30 = 95 seconds.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { writeFakeGodot } from './fixture-build.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, isFree, freePort, linkOf, runProduct, SEND_AT_EXIT, until } from './run-process.js'

const BUILD_MS = 15_000
const TEST_MS = 20_000
const KILL_TEST_MS = 30_000
const FAST_MS = 10_000
const KILL_AFTER_MS = 500

let build: RunBuild
let tools: string

beforeAll(async () => {
  build = await makeRunBuild({ godot: true })
  tools = await mkdtemp(join(tmpdir(), 'wishem-fake-godot-'))
}, BUILD_MS)

afterAll(async () => {
  await build.dispose()
  await rm(tools, { recursive: true, force: true })
})

afterEach(cleanupRuns)

describe('run.mjs of a real build: the Godot application', () => {
  it('starts no Godot application when the stop comes before the listening message', { timeout: TEST_MS }, async () => {
    const script = await writeFakeGodot(tools, 'wait')
    const started = runProduct(build.folder, ['--godot', script], { preload: SEND_AT_EXIT })
    await until(
      () => started.output().includes('held listening'),
      () => started.output(),
    )

    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(started.output()).not.toContain('Godot runs in the process')
  })

  it(
    'runs Godot with the arguments after --, shows its lines, and ends with exit code 0 when Godot ends',
    { timeout: TEST_MS },
    async () => {
      const program = await writeFakeGodot(tools, 'exit', 4)
      const started = runProduct(build.folder, [
        '--port',
        '0',
        '--godot',
        program,
        '--',
        '--rendering-driver',
        'opengl3',
      ])

      expect(await started.exit).toBe(0)
      expect(started.output()).toContain('wishem-godot: hello')
      expect(started.output()).toContain('wishem: the Godot application ended (exit code 4)')
      const line = /^args (.*)$/m.exec(started.output())?.[1] ?? 'null'
      expect(JSON.parse(line)).toEqual([
        '--main-pack',
        join(build.folder, 'godot', 'product.pck'),
        '--rendering-driver',
        'opengl3',
        '--',
        '--link',
        expect.stringMatching(/^ws:\/\/127\.0\.0\.1:\d+\/link$/),
      ])
      expect(linkOf(started.output())).toBeDefined()
    },
  )

  it(
    'names the reason, ends with exit code 1, and frees the port when Godot cannot start',
    { timeout: FAST_MS },
    async () => {
      const port = await freePort()
      const started = runProduct(build.folder, ['--port', String(port), '--godot', join(tools, 'missing-godot')], {
        exitMs: FAST_MS,
      })

      expect(await started.exit).toBe(1)
      expect(started.output()).toMatch(/wishem: cannot start Godot: .*ENOENT/)
      expect(await isFree(port)).toBe(true)
    },
  )

  it('sends SIGTERM to Godot when it stops', { timeout: TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'wait')
    const started = runProduct(build.folder, ['--port', '0', '--godot', program])
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )

    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(started.output()).toContain('got SIGTERM')
  })

  it('sends SIGKILL to a Godot application that ignores SIGTERM', { timeout: KILL_TEST_MS }, async () => {
    const program = await writeFakeGodot(tools, 'ignore-term')
    const started = runProduct(build.folder, ['--port', '0', '--godot', program], {
      env: { WISHEM_TEST_GODOT_KILL_MS: String(KILL_AFTER_MS) },
      exitMs: KILL_TEST_MS - 5000,
    })
    await until(
      () => started.output().includes('ready'),
      () => started.output(),
    )
    const signalled = Date.now()

    started.child.kill('SIGTERM')

    expect(await started.exit).toBe(0)
    expect(started.output()).toContain('got SIGTERM')
    const waited = Date.now() - signalled
    expect(waited).toBeGreaterThanOrEqual(KILL_AFTER_MS - 50)
    expect(waited).toBeLessThan(4000)
  })
})
