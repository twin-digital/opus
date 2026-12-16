import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { criteriaMarkOf } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createModelHost, type ModelHost } from './model-host.js'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { TaskProcess } from './task-process.js'
import { rmSync } from 'node:fs'
import { createHash } from 'node:crypto'

const FAKE_BIN = pathToFileURL(
  fileURLToPath(
    new URL('../node_modules/@thrashplay/wishem-fake-image-service/bin/wishem-fake-claude.js', import.meta.url),
  ),
).href

// The expected time of a task process start is 2 s, and of one fake ask 0.5 s. Each wait is more than 3 times that.
const START_MS = 20_000
const RUN_MS = 10_000
const CLOSE_MS = 10_000
const NONE_MS = 10_000
const HOLD_MS = 10_000
const TEST_MS = 60_000

const CRITERIA = 'fake criteria: a red square scores high'
const FIXED = 'You judge pictures.\nCriteria: {{criteria}}\nAnswer in JSON.'
// One image: 1000 * 1 + 100 input tokens and 50 output tokens.
const TOKENS = 1150
const SCRIPT = 'Judger'

const FAKE_WRAPPER = `#!/usr/bin/env node
await import(${JSON.stringify(FAKE_BIN)})
`

const HANG_WRAPPER = `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
writeFileSync(process.env.HOLD_FILE, JSON.stringify({ pid: process.pid, child: child.pid }))
setInterval(() => {}, 1000)
`

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('the model service of a task in a task process', { timeout: TEST_MS }, () => {
  let root = ''
  let folder = ''
  let queue = ''
  let fakeLog = ''
  let modelLog = ''
  let holdFile = ''
  let fake = ''
  let hang = ''
  let tmpBefore: string[] = []
  let tasks: TaskProcess | undefined
  let host: ModelHost | undefined
  const pids: number[] = []

  beforeEach(async () => {
    tmpBefore = (await readdir(tmpdir())).filter((name) => name.startsWith('wishem-model-'))
    root = await mkdtemp(join(tmpdir(), 'task-model-test-'))
    await mkdir(join(root, 'bin'))
    fake = join(root, 'bin', 'fake.mjs')
    hang = join(root, 'bin', 'hang.mjs')
    queue = join(root, 'queue.txt')
    fakeLog = join(root, 'fake.jsonl')
    modelLog = join(root, 'model.jsonl')
    holdFile = join(root, 'hold.json')
    for (const [file, text] of [
      [fake, FAKE_WRAPPER],
      [hang, HANG_WRAPPER],
    ] as const) {
      await writeFile(file, text)
      await chmod(file, 0o755)
    }
    folder = copyTaskScripts()
  })

  afterEach(async () => {
    const failures: unknown[] = []
    await within(tasks?.close() ?? Promise.resolve(), CLOSE_MS).catch((error: unknown) => failures.push(error))
    await within(host?.stop() ?? Promise.resolve(), CLOSE_MS).catch((error: unknown) => failures.push(error))
    tasks = undefined
    host = undefined
    for (const pid of pids.splice(0)) {
      if (alive(pid)) {
        process.kill(pid, 'SIGKILL')
      }
    }
    const left = await untilNone(folder, NONE_MS)
    for (const pid of processesOf(folder)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // The process is gone.
      }
    }
    rmSync(folder, { recursive: true, force: true })
    await rm(root, { recursive: true, force: true })
    expect(left).toEqual([])
    expect(failures).toEqual([])
  }, TEST_MS)

  const open = (command: string, env: Record<string, string> = {}, withHost = true) => {
    host = createModelHost({
      command: [command],
      criteria: CRITERIA,
      fixedTexts: [FIXED],
      log: modelLog,
      env: { WISHEM_FAKE_CLAUDE_QUEUE: queue, WISHEM_FAKE_CLAUDE_LOG: fakeLog, HOLD_FILE: holdFile, ...env },
    })
    const model = host
    tasks = startTaskProcess({
      folder,
      bytes: () => Promise.reject(new Error('no bytes in this test')),
      onLine: () => undefined,
      ...(withHost ? { model } : {}),
    })
    return tasks
  }

  const execute = async (
    taskProcess: TaskProcess,
    type: string,
    system: string,
    script = SCRIPT,
    signal?: AbortSignal,
  ) =>
    taskProcess.execute(
      await requestOf(folder, type, { system }, 1, script),
      signal ?? new AbortController().signal,
      () => undefined,
    )

  const fakeLines = async (): Promise<{ model: string; images: number; system: string }[]> =>
    (await readFile(fakeLog, 'utf8').catch(() => ''))
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line) as { model: string; images: number; system: string })

  it('gives a stage with model true the answer of the model command', async () => {
    await writeFile(queue, JSON.stringify('the queued answer') + '\n')
    const outcome = await within(execute(open(fake), 'ask', 'a plain system text'), START_MS)
    expect(outcome).toEqual({ result: { system: `the queued answer|${String(TOKENS)}|${criteriaMarkOf(CRITERIA)}` } })
    expect(await fakeLines()).toEqual([
      {
        model: 'fake-model',
        images: 1,
        system: createHash('sha256').update('a plain system text').digest('hex'),
      },
    ])
  })

  it('puts the criteria in a fixed text only in the command, and no result holds them', async () => {
    const outcome = await within(execute(open(fake), 'ask', FIXED), START_MS)
    const [line] = await fakeLines()
    expect(line.system).toBe(createHash('sha256').update(FIXED.replace('{{criteria}}', CRITERIA)).digest('hex'))
    expect(JSON.stringify(outcome)).not.toContain(CRITERIA)
    expect(await readFile(modelLog, 'utf8').catch(() => '')).not.toContain(CRITERIA)
  })

  it('fails an ask with the marker outside a fixed text and runs no command', async () => {
    const outcome = await within(execute(open(fake), 'fail', 'a text with {{criteria}} in it'), START_MS)
    expect(outcome).toEqual({ result: { system: 'Error: The criteria marker is not in a fixed text.' } })
    expect(await fakeLines()).toEqual([])
    expect(await readFile(modelLog, 'utf8')).toContain('criteria-refused')
  })

  it('fails an ask of a host with no model service', async () => {
    const outcome = await within(execute(open(fake, {}, false), 'fail', 'a plain system text'), START_MS)
    expect(outcome).toEqual({ result: { system: 'Error: This host has no model service.' } })
    expect(await fakeLines()).toEqual([])
  })

  it('gives a script with no model field no model', async () => {
    const outcome = await within(execute(open(fake), 'ask', 'x', 'NoModel'), START_MS)
    expect(outcome).toEqual({ result: { system: 'no model' } })
    expect(await fakeLines()).toEqual([])
  })

  it('gives a failure of the command as a ModelCommandError and a refusal as an Error', async () => {
    await writeFile(
      queue,
      [
        { exit: 1, stderr: 'login needed' },
        { exit: 3, stderr: 'The time of the run ended.' },
      ]
        .map((entry) => JSON.stringify(entry))
        .join('\n') + '\n',
    )
    const taskProcess = open(fake)
    const failed = await within(execute(taskProcess, 'fail', 'a plain system text'), START_MS)
    expect(failed).toEqual({ result: { system: 'ModelCommandError: The model command failed: login needed' } })
    const refused = await within(execute(taskProcess, 'fail', 'a plain system text'), RUN_MS)
    expect(refused).toEqual({ result: { system: 'Error: The time of the run ended.' } })
  })

  it('kills the process group of the command when the task stops', async () => {
    const controller = new AbortController()
    const running = execute(open(hang), 'ask', 'a plain system text', SCRIPT, controller.signal)
    let hold: { pid: number; child: number } | undefined
    await vi.waitFor(
      async () => {
        hold = JSON.parse(await readFile(holdFile, 'utf8')) as { pid: number; child: number }
      },
      { timeout: START_MS, interval: 50 },
    )
    const { pid, child } = hold as { pid: number; child: number }
    pids.push(pid, child)
    controller.abort()
    const outcome = await within(running, RUN_MS)
    expect(outcome).toEqual({ error: 'The task was stopped.' })
    await vi.waitFor(
      () => {
        if (alive(pid) || alive(child)) {
          throw new Error('not gone')
        }
      },
      { timeout: HOLD_MS, interval: 50 },
    )
    const left = (await readdir(tmpdir())).filter((name) => name.startsWith('wishem-model-'))
    expect(left.filter((name) => !tmpBefore.includes(name))).toEqual([])
  })
})
