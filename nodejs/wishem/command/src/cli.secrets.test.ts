// Runs a task with a secret in a product construct of `wishem start`, with the command as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { reapWhenParentDies } from '../test-support/reap.ts'
import { groupAlive } from './test/bytes-guide.js'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const fixture = path.join(import.meta.dirname, 'test', 'fixtures', 'task-secrets')

const KEY = 'fake-key-9b03'
// The value of 'fake-image' at the start of the command, before a change of the store.
const EARLY = 'fake-key-7a91'
// The value of 'fake-image' after the first task.
const LATER = 'fake-key-5f2c'
const COMPONENT = 'c_11111111-1111-4111-8111-111111111111'
const NOTE = 'fld_55555555-5555-4555-8555-555555555555'

// Limits: start 30 s (expected 8 s), 2 task waits of 10 s (expected 2 s), stop 20 s (expected 3 s).
// The sum is 70 s. The test timeout is 100 s.
const START_MS = 30_000
const TASK_MS = 10_000
const STOP_MS = 20_000
const TEST_MS = 100_000

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

/** Rejects with `what` and the output when `promise` does not end before `signal` aborts. */
const before = <T>(promise: Promise<T>, signal: AbortSignal, what: () => string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new Error(`timeout: ${what()}`))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    void promise.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort)
    })
  })

const writeStore = (file: string, value: string): void => {
  writeFileSync(file, JSON.stringify({ version: 1, secrets: { 'fake-image': value } }))
}

/** Waits for the end of each process of the group. The test gets no exit event of a grandchild, so the wait polls. */
const groupGone = async (group: number, signal: AbortSignal): Promise<void> => {
  while (groupAlive(group)) {
    signal.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

/** Resolves with the first match of `pattern` in the output. It rejects when the command ends first. */
const line = (run: Run, pattern: RegExp): Promise<RegExpExecArray> =>
  new Promise((resolve, reject) => {
    const check = () => {
      const match = pattern.exec(run.output())
      if (match !== null) {
        run.child.stdout?.off('data', check)
        resolve(match)
      }
    }
    run.child.stdout?.on('data', check)
    void run.exit.then(() => {
      reject(new Error(`the command ended: ${run.output()}`))
    })
    check()
  })

/** Resolves at the first state of the port that passes `check`. */
const state = (port: Port, check: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    if (check()) {
      resolve()
      return
    }
    const off = port.subscribe(() => {
      if (check()) {
        off()
        resolve()
      }
    })
  })

describe('wishem start with a secret store', () => {
  let folder = ''
  let run: Run | undefined
  const closers: (() => void)[] = []

  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    const group = run?.child.pid ?? 0
    try {
      if (run !== undefined) {
        const stopped = AbortSignal.timeout(STOP_MS)
        run.child.kill('SIGTERM')
        await before(run.exit, stopped, run.output)
        await groupGone(group, stopped)
      }
    } finally {
      if (group > 1 && groupAlive(group)) {
        process.kill(-group, 'SIGKILL')
      }
      run = undefined
      rmSync(folder, { recursive: true, force: true })
    }
  }, TEST_MS)

  const connect = async (address: string) => {
    const socket = new WebSocket(address)
    const link = await openLink(await webSocketChannel(socket), [
      { id: 'secrets-input', kind: 'input' },
      { id: 'secrets-reader', kind: 'output' },
    ])
    closers.push(() => {
      link.close()
    })
    return { input: link.ports['secrets-input'], reader: link.ports['secrets-reader'] }
  }

  /** Starts the command and a product construct. `variable` gets the store file and gives `WISHEM_SECRETS_FILE`. */
  const start = async (variable: (file: string) => string, value = KEY) => {
    folder = mkdtempSync(path.join(tmpdir(), 'wishem-command-secrets-'))
    const model = path.join(folder, 'model')
    const product = path.join(folder, 'product')
    const scripts = path.join(folder, 'scripts')
    const secrets = path.join(folder, 'secrets.json')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(path.join(fixture, 'product'), product, { recursive: true })
    cpSync(path.join(fixture, 'scripts'), scripts, { recursive: true })
    writeStore(secrets, value)

    const started = AbortSignal.timeout(START_MS)
    const child = spawn(
      process.execPath,
      [cli, 'start', model, '--product', product, '--product-scripts', scripts, '--port', '0'],
      {
        cwd: folder,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, WISHEM_SECRETS_FILE: variable(secrets) },
      },
    )
    reapWhenParentDies(child.pid ?? 0)
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const command: Run = {
      child,
      output: () => text,
      exit: new Promise((resolve) => child.once('close', resolve)),
    }
    run = command

    const [, address] = await before(
      line(command, /wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)/),
      started,
      command.output,
    )
    const workbench = await before(connect(address), started, command.output)
    const play = (): ConstructEntry | undefined => (workbench.reader.read().constructs as ConstructList).constructs.play
    expect(await workbench.input.submit(constructInputs.start('play', { running: false }))).toMatchObject({
      ok: true,
    })
    await before(
      state(workbench.reader, () => play()?.status === 'running' && play()?.link !== undefined),
      started,
      command.output,
    )
    const construct = await before(connect(play()?.link ?? ''), started, command.output)
    return { command, construct, secrets }
  }

  /** Sends `shout`, waits for its result, and gives the state of the product construct. */
  const shout = async ({ command, construct }: Awaited<ReturnType<typeof start>>) => {
    const result = new Promise<void>((resolve) => {
      const off = construct.reader.subscribe((event) => {
        if (event.type === 'applied' && event.input.type === 'tasks/result') {
          off()
          resolve()
        }
      })
    })
    const send = { type: 'update/send', payload: { component: COMPONENT, name: 'shout' } }
    expect(await construct.input.submit(send)).toMatchObject({ ok: true })
    await before(result, AbortSignal.timeout(TASK_MS), command.output)
    return construct.reader.read()
  }

  it(
    'gives the value of WISHEM_SECRETS_FILE to a task of a product construct',
    async () => {
      const started = await start((file) => file, EARLY)
      // A change after the start: the first task must get the new value.
      writeStore(started.secrets, KEY)
      const read = await shout(started)
      const { command } = started
      expect((read.tasks as Record<string, unknown>)[COMPONENT]).toMatchObject({ status: 'idle', error: null })
      expect(JSON.stringify(read.store)).toContain(`"${NOTE}":"${KEY.toUpperCase()}"`)
      expect(JSON.stringify([read, command.output()]).includes(KEY)).toBe(false)
      expect(JSON.stringify([read, command.output()]).includes(EARLY)).toBe(false)

      // A change after a task: the next task must get the new value.
      writeStore(started.secrets, LATER)
      const next = await shout(started)
      expect((next.tasks as Record<string, unknown>)[COMPONENT]).toMatchObject({ status: 'idle', error: null })
      expect(JSON.stringify(next.store)).toContain(`"${NOTE}":"${LATER.toUpperCase()}"`)
      expect(JSON.stringify([next, command.output()]).includes(LATER)).toBe(false)
    },
    TEST_MS,
  )

  it(
    'starts with a relative WISHEM_SECRETS_FILE, and fails a task that declares a secret with the text',
    async () => {
      // The command runs in the folder of the store file, so only the rule of an absolute path fails the task.
      const started = await start((file) => path.basename(file))
      expect(started.command.output()).not.toContain('WISHEM_SECRETS_FILE')

      const read = await shout(started)
      expect((read.tasks as Record<string, unknown>)[COMPONENT]).toMatchObject({
        status: 'failed',
        error: 'WISHEM_SECRETS_FILE must be an absolute path.',
      })
      expect(JSON.stringify(read.store)).toContain(`"${NOTE}":"none"`)
      expect(JSON.stringify([read, started.command.output()]).includes(KEY)).toBe(false)
    },
    TEST_MS,
  )
})
