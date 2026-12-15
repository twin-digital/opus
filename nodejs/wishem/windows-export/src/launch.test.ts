// @vitest-environment node
// Real Node.js processes: `launch.mjs` with `run.mjs` of real builds. Each wait takes under 2 s.
import { execFileSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reapWhenParentDies } from '@thrashplay/wishem-product-build/run/reap'
import { makeRunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import type { RunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import {
  cleanupRuns,
  connectWithInput,
  linkOf,
  pidAlive,
  until,
} from '@thrashplay/wishem-product-build/run/run-process'
import { makeTaskBuild, TASK_COMPONENT } from '@thrashplay/wishem-product-build/run/task-build'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

const BUILD_MS = 120_000
const START_MS = 15_000
const STOP_MS = 15_000
const TEST_MS = 90_000
const LAUNCH = join(import.meta.dirname, '..', 'shell', 'launch.mjs')
const PAGE_LINE = /^wishem: page at http:\/\/127\.0\.0\.1:\d+\/$/m
const SECRET = 'a-secret-outside-the-build-7d1e'

let plain: RunBuild
let reading: RunBuild
let task: RunBuild
let tools: string

beforeAll(async () => {
  tools = await mkdtemp(join(tmpdir(), 'wishem-launch-test-'))
  const secretFile = join(tools, 'secret.txt')
  await writeFile(secretFile, SECRET)
  // a run file that is still at its start: it has no signal listener yet, and it stays
  await writeFile(join(tools, 'starting.mjs'), "console.log('starting')\nsetInterval(() => undefined, 1000)\n")
  plain = await makeRunBuild({ page: true })
  reading = await makeRunBuild({
    page: true,
    scripts: {
      Count: `import { readFileSync } from 'node:fs'\nexport default { start: () => { console.log(readFileSync(${JSON.stringify(secretFile)}, 'utf8')) } }\n`,
    },
  })
}, BUILD_MS)

beforeAll(async () => {
  task = await makeTaskBuild({ asset: false })
}, BUILD_MS)

afterAll(async () => {
  await Promise.all([plain.dispose(), reading.dispose(), task.dispose()])
  await rm(tools, { recursive: true, force: true })
})

interface Launched {
  child: ChildProcess
  output(): string
}

const launched: Launched[] = []

/**
 * Starts `node launch.mjs <runFile> --port 0` with an IPC channel, in its own process group.
 */
const launch = (runFile: string): Launched => {
  const child = spawn(process.execPath, [LAUNCH, runFile, '--port', '0'], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  })
  if (child.pid !== undefined) {
    reapWhenParentDies(child.pid)
  }
  let text = ''
  child.stdout?.on('data', (chunk: Buffer) => (text += chunk.toString()))
  child.stderr?.on('data', (chunk: Buffer) => (text += chunk.toString()))
  const product = { child, output: () => text }
  launched.push(product)
  return product
}

const ended = ({ child }: Launched) => child.exitCode !== null || child.signalCode !== null

afterEach(async () => {
  for (const product of launched.splice(0)) {
    try {
      process.kill(-(product.child.pid ?? 0), 'SIGKILL')
    } catch {
      // The group has ended.
    }
    await until(
      () => ended(product),
      () => product.output(),
      STOP_MS,
    )
  }
  await cleanupRuns()
})

const waitFor = (product: Launched, check: () => boolean, ms = START_MS) => until(check, () => product.output(), ms)

/**
 * The process IDs of the children of `run.mjs` that run `construct.mjs`.
 */
const constructs = ({ child }: Launched): { pid: number; tasks: boolean }[] =>
  execFileSync('ps', ['-ww', '-o', 'pid=,args=', '--ppid', String(child.pid)], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.includes('construct.mjs'))
    .map((line) => ({ pid: Number(line.trim().split(' ')[0]), tasks: line.trimEnd().endsWith('--tasks') }))

const constructOf = (product: Launched) => {
  const found = constructs(product).find((item) => !item.tasks)
  if (found === undefined) {
    throw new Error(`no construct process:\n${product.output()}`)
  }
  return found.pid
}

// the exit of `run.mjs` with code 0, and the end of each process of `pids`
const expectStop = async (product: Launched, pids: number[]) => {
  await waitFor(product, () => ended(product), STOP_MS)
  expect({ code: product.child.exitCode, signal: product.child.signalCode }).toEqual({ code: 0, signal: null })
  await waitFor(product, () => !pids.some(pidAlive), STOP_MS)
}

const stops = {
  'a stop message': (child: ChildProcess) => child.send({ type: 'stop' }),
  'a disconnect of the channel': (child: ChildProcess) => {
    child.disconnect()
  },
}

describe('launch.mjs', () => {
  it.each(Object.entries(stops))(
    'stops run.mjs and the construct process at %s',
    { timeout: TEST_MS },
    async (_name, stop) => {
      const product = launch(join(plain.folder, 'run.mjs'))
      await waitFor(product, () => PAGE_LINE.test(product.output()))
      const construct = constructOf(product)

      stop(product.child)

      await expectStop(product, [construct])
    },
  )

  it.each(Object.entries(stops))(
    'ends a run.mjs that has no signal listener yet at %s',
    { timeout: TEST_MS },
    async (_name, stop) => {
      const product = launch(join(tools, 'starting.mjs'))
      await waitFor(product, () => product.output().includes('starting'))

      stop(product.child)

      await expectStop(product, [])
    },
  )

  it('keeps the permission model: a read outside the build is denied', { timeout: TEST_MS }, async () => {
    const product = launch(join(reading.folder, 'run.mjs'))

    const denied = /wishem: the script Count failed at the event start: .*ERR_ACCESS_DENIED/
    // the script writes the text of the file when it can read it
    await waitFor(product, () => denied.test(product.output()) || product.output().includes(SECRET))

    expect(product.output()).not.toContain(SECRET)
    expect(product.output()).toMatch(denied)
  })

  it('ends the task process too at a disconnect while a task runs', { timeout: TEST_MS }, async () => {
    const product = launch(join(task.folder, 'run.mjs'))
    await waitFor(product, () => linkOf(product.output()) !== undefined)
    let progress = false
    const link = await connectWithInput(linkOf(product.output()) ?? '')
    link.ports.viewer.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'tasks/progress') {
        progress = true
      }
    })
    // the task `block` never ends
    expect(
      await link.ports.input.submit({ type: 'update/send', payload: { component: TASK_COMPONENT, name: 'block' } }),
    ).toMatchObject({ ok: true })
    await waitFor(product, () => progress)
    const pids = constructs(product)
    expect(pids.map((item) => item.tasks).sort()).toEqual([false, true])

    product.child.disconnect()

    await expectStop(
      product,
      pids.map((item) => item.pid),
    )
  })
})
