// @vitest-environment node
// Three builds in beforeAll (measured: about 0.2 s each). The beforeAll limit and the limits of the 5 tests add up to
// 20 + 4 * 20 + 10 = 110 seconds.
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { COLOR_FIELD, COUNT_FIELD, makeRunBuild } from './run-build.js'
import type { RunBuild } from './run-build.js'
import { cleanupRuns, connect, copyBuild, linkOf, runProduct, until } from './run-process.js'

const BUILD_MS = 20_000
const RUN_MS = 20_000
const FAST_MS = 10_000

const builds: RunBuild[] = []
let plain: RunBuild
let pids: RunBuild
let faulting: RunBuild

beforeAll(async () => {
  plain = await makeRunBuild()
  pids = await makeRunBuild({
    scripts: {
      Count: 'export default { start: () => ({ count: process.pid }) }\n',
      Color: 'export default { start: () => ({ color: String(process.ppid) }) }\n',
    },
  })
  faulting = await makeRunBuild({
    scripts: { Count: "export default { 'time/advance': () => { throw new Error('boom') } }\n" },
  })
  builds.push(plain, pids, faulting)
}, BUILD_MS)

afterAll(async () => {
  await Promise.all(builds.map((build) => build.dispose()))
})

afterEach(cleanupRuns)

const fieldOf = (store: unknown, id: string): unknown => {
  const pattern = new RegExp(`"${id}":("[^"]*"|-?\\d+)`)
  const match = pattern.exec(JSON.stringify(store))?.[1]
  return match === undefined ? undefined : (JSON.parse(match) as unknown)
}

describe('run.mjs of a real build', () => {
  it(
    'prints the link line on the standard output, and a start error on the standard error',
    { timeout: RUN_MS },
    async () => {
      const running = runProduct(plain.folder, ['--port', '0'])
      let out = ''
      running.child.stdout?.on('data', (chunk: Buffer) => (out += chunk.toString()))
      await until(
        () => linkOf(running.output()) !== undefined,
        () => running.output(),
      )
      expect(out).toContain('wishem: link at')

      const holder = createServer()
      await new Promise<void>((resolve) => holder.listen(0, '127.0.0.1', resolve))
      const port = (holder.address() as { port: number }).port
      try {
        const failing = runProduct(plain.folder, ['--port', String(port)])
        let failOut = ''
        let failErr = ''
        failing.child.stdout?.on('data', (chunk: Buffer) => (failOut += chunk.toString()))
        failing.child.stderr?.on('data', (chunk: Buffer) => (failErr += chunk.toString()))

        expect(await failing.exit).toBe(1)
        expect(failErr).toContain(`port ${String(port)} is in use`)
        expect(failOut).not.toContain('is in use')
      } finally {
        await new Promise((resolve) => holder.close(resolve))
      }
    },
  )

  it('ends with exit code 1 and a line when the construct process cannot start', { timeout: FAST_MS }, async () => {
    const preload = encodeURIComponent("process.execPath = '/nonexistent/node'")
    const started = runProduct(plain.folder, [], { env: { NODE_OPTIONS: `--import=data:text/javascript,${preload}` } })

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('wishem: cannot start the construct process: spawn /nonexistent/node ENOENT')
  })

  it('prints the lines of the product, and a client of the link gets the parts', { timeout: RUN_MS }, async () => {
    const started = runProduct(plain.folder, ['--port', '0'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )

    // Node.js prints a warning on stderr for --allow-net (Active development).
    const lines = started
      .output()
      .split('\n')
      .filter((line) => !/ExperimentalWarning|--trace-warnings/.test(line))
    expect(lines).toEqual([
      'wishem: product fixture',
      'wishem: 4 component types, 1 entity',
      expect.stringMatching(/^wishem: link at ws:\/\/127\.0\.0\.1:\d+\/link$/),
      '',
    ])
    expect(started.output()).not.toContain('wishem: page at')
    const link = await connect(linkOf(started.output()) ?? '')
    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
    await until(
      () => Number(fieldOf(link.ports.viewer.read().store, COUNT_FIELD)) > 0,
      () => JSON.stringify(link.ports.viewer.read().store),
    )
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('runs the hub in a child process of run.mjs, which loads no script', { timeout: RUN_MS }, async () => {
    const started = runProduct(pids.folder, ['--port', '0'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )
    const link = await connect(linkOf(started.output()) ?? '')
    await until(
      () => fieldOf(link.ports.viewer.read().store, COLOR_FIELD) !== '#1d4ed8',
      () => JSON.stringify(link.ports.viewer.read().store),
    )

    // The scripts wrote their own pid and the pid of their parent at `start`.
    const store = link.ports.viewer.read().store
    expect(fieldOf(store, COLOR_FIELD)).toBe(String(started.child.pid))
    expect(fieldOf(store, COUNT_FIELD)).not.toBe(started.child.pid)
    expect(await readFile(join(pids.folder, 'run.mjs'), 'utf8')).not.toContain('process.ppid')
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('prints the fault line and pauses the time when a handler throws', { timeout: RUN_MS }, async () => {
    const started = runProduct(faulting.folder, ['--port', '0'])
    await until(
      () => started.output().includes('wishem: the script Count failed at the event time/advance: boom'),
      () => started.output(),
    )
    const link = await connect(linkOf(started.output()) ?? '')

    await until(
      () => !(link.ports.viewer.read().time as { running: boolean }).running,
      () => JSON.stringify(link.ports.viewer.read().time),
    )
    expect(Object.keys(link.ports.viewer.read()).sort()).toEqual(['store', 'tasks', 'time', 'update'])
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('starts the time of the product paused with --paused', { timeout: RUN_MS }, async () => {
    const started = runProduct(plain.folder, ['--port', '0', '--paused'])
    await until(
      () => linkOf(started.output()) !== undefined,
      () => started.output(),
    )

    expect(started.output()).toContain('wishem: the time of the product starts paused')
    const link = await connect(linkOf(started.output()) ?? '')
    expect((link.ports.viewer.read().time as { running: boolean }).running).toBe(false)
    started.signalGroup('SIGINT')
    expect(await started.exit).toBe(0)
  })

  it('prints the problem of a model that is not correct and ends with exit code 1', { timeout: FAST_MS }, async () => {
    const folder = await copyBuild(plain.folder)
    await writeFile(join(folder, 'model', 'state.json'), '{')
    const started = runProduct(folder, ['--port', '0'], { exitMs: FAST_MS })

    expect(await started.exit).toBe(1)
    expect(started.output()).toContain('wishem: problem in state.json:1:2: the text is not valid JSON')
    expect(started.output()).toContain('wishem: the model is not correct, so the product did not start')
    expect(linkOf(started.output())).toBeUndefined()
  })
})
