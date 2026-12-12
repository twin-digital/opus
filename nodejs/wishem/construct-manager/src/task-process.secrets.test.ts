import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SECRET_MISSING, type TaskOutcome } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { processesOf, untilNone } from './script-host/host-test-support.js'
import { scriptProcessOptions } from './script-process.js'
import { copyTaskScripts, requestOf, within } from './task-process-support.js'
import { startTaskProcess } from './task-process.js'
import type { SecretReader, TaskProcess } from './task-process.js'

const ENTRY = fileURLToPath(new URL('../dist/task-process-entry.js', import.meta.url))
const HOOK_MS = 30_000
/**
 * Above the sum of the waits of each test: at most 8 waits of 10 s, or 10 s and 20 s.
 */
const TEST_MS = 90_000
const WAIT_MS = 20_000

const SIDECAR = {
  componentType: 'ct_11111111-1111-4111-8111-111111111111',
  props: {},
  secrets: ['fake-image'],
}

const SCRIPT = `export default {
  read: (_props, { secrets }) => ({ names: Object.keys(secrets), value: secrets['fake-image'] }),
}
`

describe('the run message of a task process and the secrets', () => {
  const folders: string[] = []
  const children: ChildProcess[] = []

  afterEach(async () => {
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = new Promise<void>((resolve) => {
          child.once('close', () => {
            resolve()
          })
        })
        child.kill('SIGKILL')
        await within(closed)
      }
    }
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  /**
   * Sends a raw `run` message of the script `Keyed` to the child module, and gives its outcome.
   */
  const outcomeOf = async (extra: Record<string, unknown>): Promise<TaskOutcome> => {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-task-secrets-')))
    folders.push(folder)
    writeFileSync(join(folder, 'Keyed.ts'), SCRIPT)
    writeFileSync(join(folder, 'Keyed.script.json'), JSON.stringify(SIDECAR))
    const base = await within(requestOf(folder, 'read'))
    const request = { ...base, mark: { ...base.mark, script: 'Keyed' } }
    const flags = scriptProcessOptions(folder, { link: false, net: true })
    const child = fork(ENTRY, [folder], {
      execArgv: flags.execArgv,
      env: flags.env,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      serialization: 'json',
    })
    children.push(child)
    const done = new Promise<TaskOutcome>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no result in ${WAIT_MS} ms`))
      }, WAIT_MS)
      child.on('message', (message: { t: string; outcome?: TaskOutcome }) => {
        if (message.t === 'done' && message.outcome !== undefined) {
          clearTimeout(timer)
          resolve(message.outcome)
        }
      })
      child.once('close', () => {
        clearTimeout(timer)
        reject(new Error('The child ended before its result.'))
      })
    })
    child.send({ t: 'run', task: 1, request, ...extra })
    return done
  }

  it(
    'gives the declared value of secrets of the run message to context.secrets, and no other value',
    async () => {
      const outcome = await outcomeOf({ secrets: { 'fake-image': 'fake-key-5f2c', other: 'fake-key-9b03' } })
      expect(outcome).toEqual({ result: { names: ['fake-image'], value: 'fake-key-5f2c' } })
    },
    TEST_MS,
  )

  it(
    'gives no secret to a run message with no secrets, and the task that declares a secret fails',
    async () => {
      expect(await outcomeOf({})).toEqual({ error: SECRET_MISSING('fake-image') })
    },
    TEST_MS,
  )
})

const KEY = 'fake-key-5f2c'
const NEXT_KEY = 'fake-key-7a91'
const SLASH_KEY = 'fake-key/5f2c+9b='

const refusal = (name: string): string =>
  `The task result holds the value of the secret "${name}". The result is refused.`

/**
 * A store error: its text holds the path of the store file and no value.
 */
class SecretStoreError extends Error {}

describe('the secret guard of a task process', () => {
  const processes: TaskProcess[] = []
  const folders: string[] = []

  afterEach(async () => {
    try {
      await within(Promise.all(processes.splice(0).map((task) => task.close())))
      const left = await Promise.all(folders.map((folder) => untilNone(folder, 9000)))
      expect(left.flat()).toEqual([])
    } finally {
      for (const folder of folders.splice(0)) {
        for (const pid of processesOf(folder)) {
          try {
            process.kill(pid, 'SIGKILL')
          } catch {
            // The process is gone.
          }
        }
        rmSync(folder, { recursive: true, force: true })
      }
    }
  }, HOOK_MS)

  /**
   * A task process with a reader stub that counts its calls. The stub gives `current.value` for each name.
   */
  const setup = (read?: SecretReader) => {
    const folder = copyTaskScripts()
    folders.push(folder)
    const calls: (readonly string[])[] = []
    const lines: string[] = []
    const puts: Uint8Array[] = []
    let gets = 0
    const hold: { get: Promise<void> } = { get: Promise.resolve() }
    const current = { value: KEY }
    const waiters: (() => void)[] = []
    const task = startTaskProcess({
      folder,
      readSecrets: (names) => {
        calls.push(names)
        return read === undefined ?
            Promise.resolve(Object.fromEntries(names.map((name) => [name, current.value])))
          : read(names)
      },
      bytes: () =>
        Promise.resolve({
          put: (data) => {
            puts.push(data)
            return Promise.resolve('sha256-fake-put')
          },
          get: () => {
            gets += 1
            return hold.get.then(() => undefined)
          },
        }),
      onLine: (line) => {
        lines.push(line)
        for (const waiter of waiters) {
          waiter()
        }
      },
    })
    processes.push(task)
    /**
     * Resolves when a line that the process wrote has the text `text` (an event of `onLine`, no delay).
     */
    const lineOf = async (text: string): Promise<void> =>
      within(
        new Promise<void>((resolve) => {
          const check = (): void => {
            if (lines.includes(text)) {
              resolve()
            }
          }
          waiters.push(check)
          check()
        }),
      ).catch((error: unknown) => {
        throw new Error(`${String(error)}; lines: ${JSON.stringify(lines)}`)
      })
    /**
     * Resolves when a line that the process wrote holds the text `text`.
     */
    const lineWith = async (text: string): Promise<void> =>
      within(
        new Promise<void>((resolve) => {
          const check = (): void => {
            if (lines.some((line) => line.includes(text))) {
              resolve()
            }
          }
          waiters.push(check)
          check()
        }),
      ).catch((error: unknown) => {
        throw new Error(`${String(error)}; lines: ${JSON.stringify(lines.map((line) => line.slice(-120)))}`)
      })
    const run = async (
      type: string,
      script = 'Keyed',
      progress: (message: string) => void = () => undefined,
      signal: AbortSignal = new AbortController().signal,
      secrets: readonly string[] | undefined = script === 'Keyed' ? ['fake-image'] : undefined,
    ): Promise<TaskOutcome> =>
      within((async () => task.execute(await requestOf(folder, type, {}, 1, script, secrets), signal, progress))())
    return { folder, task, hold, calls, lines, lineOf, lineWith, puts, gets: () => gets, current, run }
  }

  describe('the result (R)', () => {
    it(
      'refuses a result with the value in a field, a longer text, a key, and a write through a reference',
      async () => {
        const { run, calls } = setup()
        for (const type of ['echo', 'in-text', 'in-key', 'in-through']) {
          expect(await run(type)).toEqual({ error: refusal('fake-image') })
        }
        expect(calls).toHaveLength(4)
      },
      TEST_MS,
    )

    it(
      'refuses a result with the URL-encoded copy of a value and gives a changed copy',
      async () => {
        const { run, current } = setup()
        current.value = SLASH_KEY
        expect(await run('encoded')).toEqual({ error: refusal('fake-image') })
        current.value = KEY
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
      },
      TEST_MS,
    )

    it(
      'gives the stack error of the task process for a result nested 100000 levels, and keeps the next task',
      async () => {
        const { run } = setup()
        expect(await run('deep')).toEqual({ error: 'Maximum call stack size exceeded' })
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
      },
      TEST_MS,
    )

    it(
      'refuses a forged done nested 100000 levels with the value at the leaf',
      async () => {
        const { run } = setup()
        expect(await run('forged-deep')).toEqual({ error: refusal('fake-image') })
      },
      TEST_MS,
    )
  })

  describe('the error and the progress (E, P)', () => {
    it(
      'masks the value in the error, also the URL-encoded copy',
      async () => {
        const { run, current } = setup()
        expect(await run('throws')).toEqual({ error: 'The service refused [secret fake-image].' })
        current.value = SLASH_KEY
        expect(await run('throws-encoded')).toEqual({ error: 'fetch failed: /v1?key=[secret fake-image]' })
      },
      TEST_MS,
    )

    it(
      'masks the value in a progress message, also a message that is an object',
      async () => {
        const messages: string[] = []
        await setup().run('progress', 'Keyed', (message) => messages.push(message))
        // The raw message of the script has the ID of the first task of a process.
        await setup().run('progress-object', 'Keyed', (message) => messages.push(message))
        expect(messages).toEqual(['Using [secret fake-image]', '[secret fake-image],tail'])
      },
      TEST_MS,
    )
  })

  describe('the bytes (B, G)', () => {
    it(
      'refuses a put whose data or media type holds the value, and calls no put',
      async () => {
        const { run, puts } = setup()
        const text = 'The put holds the value of the secret "fake-image". The put is refused.'
        expect(await run('put')).toEqual({ result: { caught: text } })
        expect(await run('put-type')).toEqual({ result: { caught: text } })
        expect(puts).toEqual([])
      },
      TEST_MS,
    )

    it(
      'refuses a get whose hash holds the value, and calls no get',
      async () => {
        const { run, gets } = setup()
        expect(await run('get')).toEqual({
          result: { caught: 'The get holds the value of the secret "fake-image". The get is refused.' },
        })
        expect(gets()).toBe(0)
      },
      TEST_MS,
    )
  })

  describe('the lines (L)', () => {
    it(
      'masks the value in each line, also the URL-encoded copy',
      async () => {
        const { run, lines, lineOf, current } = setup()
        current.value = SLASH_KEY
        await run('log')
        await lineOf('key [secret fake-image]')
        await lineOf('encoded [secret fake-image]')
        expect(lines.join('\n')).not.toContain(SLASH_KEY)
      },
      TEST_MS,
    )

    it(
      'masks the value in the stack of an asynchronous error of a script',
      async () => {
        const { run, lines, lineOf } = setup()
        expect(await run('late-error')).toEqual({ result: {} })
        await lineOf('the script Keyed has an asynchronous error: late [secret fake-image]')
        expect(lines.join('\n')).not.toContain(KEY)
      },
      TEST_MS,
    )
  })

  describe('a cut line (L)', () => {
    it(
      'masks a value before the cut of the line of an asynchronous error',
      async () => {
        const { run, lines, lineOf } = setup()
        expect(await run('late-error-long')).toEqual({ result: {} })
        await lineOf(`the script Keyed has an asynchronous error: ${'x'.repeat(492)}[secret ...`)
        expect(lines.join('\n')).not.toContain(KEY.slice(0, 2))
      },
      TEST_MS,
    )
  })

  describe('the inspect cut (L)', () => {
    it.each([
      ['masks a value in a logged object whose string crosses the inspect cut', 'inspect-long'],
      ['masks a value in a long property of a logged error', 'inspect-error'],
    ])(
      '%s',
      async (_title, type) => {
        const { run, lines, lineWith } = setup()
        await run(type)
        await lineWith('[secret fake-image]')
        const text = lines.join('\n')
        expect(text).not.toContain('x'.repeat(20) + KEY.slice(0, 2))
        expect(text).not.toContain(KEY)
      },
      TEST_MS,
    )
  })

  describe('a line in two writes (L)', () => {
    it(
      'masks a value that the process writes in two parts to the standard output and the standard error',
      async () => {
        const { run, hold, lines, lineOf } = setup()
        let release: () => void = () => undefined
        hold.get = new Promise<void>((resolve) => {
          release = resolve
        })
        const outcome = run('split')
        await lineOf('out marker')
        await lineOf('err marker')
        release()
        expect(await outcome).toEqual({ result: {} })
        await lineOf('out [secret fake-image]')
        await lineOf('err [secret fake-image]')
        expect(lines.join('\n')).not.toContain(KEY.slice(0, 6))
      },
      TEST_MS,
    )
  })

  describe('the values of the process (X)', () => {
    it(
      'refuses a value of an earlier task in a result of a task with no secret',
      async () => {
        const { run } = setup()
        await run('keep')
        expect(await run('recall', 'Plain')).toEqual({ error: refusal('fake-image') })
      },
      TEST_MS,
    )

    it(
      'reads the store at each run and keeps the old value in the guard',
      async () => {
        const { run, calls, current } = setup()
        await run('keep')
        current.value = NEXT_KEY
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-7A91' } })
        expect(calls).toEqual([['fake-image'], ['fake-image']])
        expect(await run('recall', 'Plain')).toEqual({ error: refusal('fake-image') })
      },
      TEST_MS,
    )

    it(
      'calls no reader for a task with no declared secret',
      async () => {
        const { run, calls } = setup()
        expect(await run('recall', 'Plain')).toEqual({ result: { note: null } })
        expect(calls).toEqual([])
      },
      TEST_MS,
    )
  })

  describe('a message that is not valid (U)', () => {
    it(
      'ends the task for a done with an outcome that is null, and runs the next task',
      async () => {
        const { run } = setup()
        expect(await run('forged-done')).toEqual({ error: 'The task process sent an outcome that is not valid.' })
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
      },
      TEST_MS,
    )
  })

  describe('hostile messages (U)', () => {
    it(
      'drops each hostile message, gives the result of the task, and runs the next task',
      async () => {
        const { run, puts, gets } = setup()
        await run('upper')
        const messages: string[] = []
        expect(await run('hostile', 'Keyed', (message) => messages.push(message))).toEqual({ result: { sent: 16 } })
        expect(messages).toEqual(['undefined'])
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
        expect(puts).toEqual([])
        expect(gets()).toBe(0)
      },
      TEST_MS,
    )

    it(
      'ends the task for a done with no outcome, and runs the next task',
      async () => {
        const { run } = setup()
        expect(await run('done-no-outcome')).toEqual({ error: 'The task process sent an outcome that is not valid.' })
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
      },
      TEST_MS,
    )

    it(
      'refuses a put and a get with a field that is not a string, and calls no bytes service',
      async () => {
        const { run, puts, gets } = setup()
        const put = 'The put message is not valid. The put is refused.'
        const get = 'The get message is not valid. The get is refused.'
        expect(await run('forged-bytes')).toEqual({ result: { answers: [put, put, put, put, put, get, get] } })
        expect(puts).toEqual([])
        expect(gets()).toBe(0)
      },
      TEST_MS,
    )
  })

  describe('a message that the guard cannot check', () => {
    it(
      'refuses a done whose error has no text',
      async () => {
        const { run } = setup()
        expect(await run('forged-error')).toEqual({
          error: 'The guard cannot check the task result. The result is refused.',
        })
      },
      TEST_MS,
    )

    it(
      'replaces a progress message that has no text',
      async () => {
        const { run } = setup()
        const messages: unknown[] = []
        await run('forged-progress', 'Keyed', (message) => messages.push(message))
        expect(messages).toEqual(['[the guard failed]'])
      },
      TEST_MS,
    )

    it(
      'does not throw out of the listener when the progress callback throws',
      async () => {
        const { run } = setup()
        const progress = (): void => {
          throw new Error('The callback failed.')
        }
        expect(await run('progress', 'Keyed', progress)).toEqual({ result: {} })
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-5F2C' } })
      },
      TEST_MS,
    )
  })

  describe('the read of the store', () => {
    it(
      'fails a task that declares constructor when the reader result does not hold it',
      async () => {
        const { run, folder } = setup(() => Promise.resolve({}))
        expect(await run('echo', 'Keyed', undefined, undefined, ['constructor'])).toEqual({
          error: 'The secret "constructor" is not in the secret store.',
        })
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )

    it(
      'fails a task with a missing name, and starts no process',
      async () => {
        const { run, folder, puts } = setup(() => Promise.resolve({}))
        expect(await run('echo')).toEqual({ error: 'The secret "fake-image" is not in the secret store.' })
        expect(processesOf(folder)).toEqual([])
        expect(puts).toEqual([])
      },
      TEST_MS,
    )

    it(
      'fails a task with the text of a store error, which keeps the path of the store file',
      async () => {
        const text = 'The secret store /tmp/wishem/secrets.json is not correct: the text is not valid JSON.'
        const { run, folder } = setup(() => Promise.reject(new SecretStoreError(text)))
        expect(await run('echo')).toEqual({ error: text })
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )

    it(
      'fails a task with a value that is empty or shorter than 8 characters, and sends no run',
      async () => {
        for (const value of ['', 'short']) {
          const { run, folder } = setup(() => Promise.resolve({ 'fake-image': value }))
          expect(await run('echo')).toEqual({ error: 'The secret "fake-image" has no usable value.' })
          expect(processesOf(folder)).toEqual([])
        }
      },
      TEST_MS,
    )

    it(
      'fails a task with a value of 4097 characters, and sends no run',
      async () => {
        const { run, folder } = setup(() => Promise.resolve({ 'fake-image': 'a'.repeat(4097) }))
        expect(await run('echo')).toEqual({ error: 'The secret "fake-image" has no usable value.' })
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )

    it(
      'fails a task with a value of 7 characters or a value that is not a string, and takes 8 characters',
      async () => {
        for (const value of [KEY.slice(0, 7), 12345678]) {
          const { run, folder } = setup(() => Promise.resolve({ 'fake-image': value as string }))
          expect(await run('echo')).toEqual({ error: 'The secret "fake-image" has no usable value.' })
          expect(processesOf(folder)).toEqual([])
        }
        const { run } = setup(() => Promise.resolve({ 'fake-image': KEY.slice(0, 8) }))
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY' } })
      },
      TEST_MS,
    )

    it.each(['fake-key\u20285f2c', 'fake-key\u00855f2c', 'fake-key-5f2c\ud800'])(
      'fails a task with the value %j, sends no run, and keeps the value out of the guard',
      async (value) => {
        const { run, folder, current } = setup()
        const unusable = { error: 'The secret "fake-image" has no usable value.' }
        current.value = value
        expect(await run('echo')).toEqual(unusable)
        expect(processesOf(folder)).toEqual([])
        current.value = NEXT_KEY
        expect(await run('upper')).toEqual({ result: { note: 'FAKE-KEY-7A91' } })
        current.value = value
        expect(await run('echo')).toEqual(unusable)
        expect(await run('unusable-texts', 'Plain')).toEqual({
          result: { notes: ['fake-key\u20285f2c', 'fake-key\u00855f2c', 'fake-key-5f2c\ud800'] },
        })
      },
      TEST_MS,
    )

    it(
      'fails a task with a value that has a character at a limit of a refused range, and starts no process',
      async () => {
        for (const character of ['\u0000', '\u001f', '\u007f', '\u009f', '\u2029', '\udc00']) {
          const { run, folder } = setup(() => Promise.resolve({ 'fake-image': `fake-key${character}5f2c` }))
          expect(await run('echo'), JSON.stringify(character)).toEqual({
            error: 'The secret "fake-image" has no usable value.',
          })
          expect(processesOf(folder)).toEqual([])
        }
      },
      TEST_MS,
    )

    it(
      'runs a task with a usual non-ASCII value and with a character next to a refused range',
      async () => {
        const { run, current } = setup()
        const characters = [' ', '~', '\u00a0', '\u2027', '\u202a', '\u{1f511}']
        for (const value of ['fake-kéy-9b03', ...characters.map((character) => `fake-key${character}5f2c`)]) {
          current.value = value
          expect(await run('keep'), JSON.stringify(value)).toEqual({ result: {} })
        }
      },
      TEST_MS,
    )

    it(
      'names the first name in the order of the mark for a missing value and for an unusable value',
      async () => {
        const names = ['fake-zeta', 'fake-image']
        const none = setup(() => Promise.resolve({}))
        expect(await none.run('echo', 'Keyed', undefined, undefined, names)).toEqual({
          error: 'The secret "fake-zeta" is not in the secret store.',
        })
        const short = setup(() => Promise.resolve({ 'fake-image': 'short', 'fake-zeta': 'short' }))
        expect(await short.run('echo', 'Keyed', undefined, undefined, names)).toEqual({
          error: 'The secret "fake-zeta" has no usable value.',
        })
      },
      TEST_MS,
    )

    it(
      'gives the run message and the guard only the declared names',
      async () => {
        const { run } = setup(() => Promise.resolve({ 'fake-image': KEY, other: NEXT_KEY }))
        await run('spy')
        expect(await run('spied')).toEqual({ result: { names: ['fake-image'] } })
        expect(await run('literal')).toEqual({ result: { note: NEXT_KEY } })
      },
      TEST_MS,
    )

    it(
      'starts no process when the task process closes during the read',
      async () => {
        let release: (values: Record<string, string>) => void = () => undefined
        const held = new Promise<Record<string, string>>((resolve) => {
          release = resolve
        })
        let entered: () => void = () => undefined
        const reading = new Promise<void>((resolve) => {
          entered = resolve
        })
        const { run, task, folder } = setup(() => {
          entered()
          return held
        })
        const outcome = run('echo')
        await within(reading)
        await within(task.close())
        release({ 'fake-image': KEY })
        expect(await outcome).toEqual({ error: 'The task process is closed.' })
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )

    it(
      'ends a task that stops while the reader has not settled',
      async () => {
        let entered: () => void = () => undefined
        const reading = new Promise<void>((resolve) => {
          entered = resolve
        })
        const { run, folder } = setup(() => {
          entered()
          return new Promise(() => undefined)
        })
        const controller = new AbortController()
        const outcome = run('echo', 'Keyed', undefined, controller.signal)
        await within(reading)
        controller.abort()
        expect(await outcome).toEqual({ error: 'The task was stopped.' })
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )

    it(
      'ends a task that stops during the read with the stop error and sends no run',
      async () => {
        let release: (values: Record<string, string>) => void = () => undefined
        const held = new Promise<Record<string, string>>((resolve) => {
          release = resolve
        })
        let entered: () => void = () => undefined
        const reading = new Promise<void>((resolve) => {
          entered = resolve
        })
        const { run, folder, calls } = setup(() => {
          entered()
          return held
        })
        const controller = new AbortController()
        const outcome = run('echo', 'Keyed', undefined, controller.signal)
        await within(reading)
        controller.abort()
        release({ 'fake-image': KEY })
        expect(await outcome).toEqual({ error: 'The task was stopped.' })
        expect(calls).toHaveLength(1)
        expect(processesOf(folder)).toEqual([])
      },
      TEST_MS,
    )
  })
})
