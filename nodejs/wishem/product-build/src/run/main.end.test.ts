// @vitest-environment node
// Three builds in beforeAll (measured: about 0.2 s each). The beforeAll limit and the limits of the tests add up to
// 15 + 7 * 15 = 120 seconds, and each test ends in less than 12 seconds.
import { execFileSync } from 'node:child_process'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { HubEvent } from '@thrashplay/wishem-hub'
import { writeFakeGodot } from './fixture-build.js'
import { makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import {
  cleanupRuns,
  connect,
  END_AT_LISTENING,
  freePort,
  groupAlive,
  HOLD_LISTEN,
  isFree,
  linkOf,
  pidAlive,
  runProduct,
  until,
} from './run-process.js'
import { earlyConstruct, linkedConstruct, onTrigger, trigger, waitEnded } from './stop-support.js'

const BUILD_MS = 15_000
const TEST_MS = 15_000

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
        env: { WISHEM_TEST_START_LIMIT_MS: '1500' },
      })
      const pid = await earlyConstruct(started)

      expect(await started.exit).toBe(1)
      expect(started.output()).toContain('wishem: the construct process did not start in 1.5 seconds')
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

  it('stops the Godot application when the construct process ends at the link line', { timeout: TEST_MS }, async () => {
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

/**
 * The `pgrep` output for the processes whose command line holds `text`.
 */
const processesOf = (text: string): string => {
  try {
    return execFileSync('pgrep', ['-f', text], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}
