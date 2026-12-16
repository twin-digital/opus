// @vitest-environment node
/**
 * Runs steps 1 to 9 of the test guide of the change 1268-task-cycle-views at the data level: real processes, through
 * the link. The clicks of the guide are link inputs. The restart is a SIGTERM to the process group of the workbench.
 * Limits: 2 starts of 30 s (expected 8 s), the service start 5 s (under 1 s), 9 task waits of 10 s (2 s), 15 inputs of
 * 3 s (under 1 s), the write of the key 3 s (under 1 s), the held request 10 s (1 s), 1 stop 15 s (3 s), the client run
 * 30 s (5 s), the warning line 10 s (1 s), and the file wait 10 s (1 s). The sum is 278 s; the test timeout is 300 s.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, watch } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASH, FAKE_PNG, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { createSecretStore } from '@thrashplay/wishem-host-nodejs/secret-store'
import { connectLink, REWIND_INPUT_TYPE } from '@thrashplay/wishem-hub'
import type { Input, Port } from '@thrashplay/wishem-hub'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const fixtures = join(import.meta.dirname, '..', 'tests', 'fixtures')
const start = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const linkRewind = join(import.meta.dirname, '..', 'scripts', 'link-rewind.ts')

const KEY = 'fake-key-5f2c'
const G = 'c_2a7f4c19-8e53-4b06-9d12-c5e0a8f3b764'
const T = 'c_e8b35d02-4a91-4f7c-a6e8-0d1c9b52f3a7'
const G_SERVICE = 'fld_5c0e7a12-3b84-4d6f-9a21-0f8c4e6b1d37'
const G_PROMPT = 'fld_81f3b9d4-6a25-4c70-b8e9-2d5a1f7c0e43'
const G_IMAGE = 'fld_2e9a5c71-0d46-4b38-a1f5-7c3e9b0d6a82'
const G_ROUND = 'fld_c47d1e96-8f02-4a5b-93c8-5b1a7e2f4d09'
const G_NOTE = 'fld_6b2f8a05-9e13-47cd-8d74-e0a5c3f19b26'
const T_IMAGE = 'fld_14d8c2f7-5b90-4a63-9e1d-a6f0b3c72e58'
const T_ROUND = 'fld_a3e07b4c-d219-4f85-8b6a-9c4d1e50f73b'
const T_SIZE = 'fld_7f5b19e3-2c68-4d04-a597-3e8a0b6d4c21'
const T_SEEN = 'fld_d062a8f5-7e4b-4c19-b32e-1a9f5d7c8e04'
const T_NEXT = 'fld_48c9e1a0-b3f7-4256-8f0c-6d2e7a4b9c83'

const MISSING = 'The secret "fake-image" is not in the secret store.'
const REFUSED = 'The task result holds the value of the secret "fake-image". The result is refused.'
const CYCLE = [G, T, G]
const CYCLE_ERROR = `The write through the reference "next" enters a cycle: ${G} -> ${T} -> ${G}.`

const START_MS = 30_000
const SERVICE_MS = 5000
const TASK_MS = 10_000
const INPUT_MS = 3000
const REQUEST_MS = 10_000
const STOP_MS = 15_000
const CLIENT_MS = 30_000
const LINE_MS = 10_000
const FILE_MS = 10_000
const TEST_MS = 300_000

const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * Resolves when `check` holds for the state of the port: now, and after each event.
 */
const stateWhen = (port: Port, check: () => boolean, what: string) => {
  let off: () => void = () => undefined
  return within(
    new Promise<void>((resolve) => {
      if (check()) {
        resolve()
        return
      }
      off = port.subscribe(() => {
        if (check()) {
          resolve()
        }
      })
    }),
    what,
    TASK_MS,
  ).finally(() => {
    off()
  })
}

const entryOf = (port: Port, component: string) => (port.read().tasks as Partial<TasksPart>)[component]
const fieldsOf = (port: Port, component: string) =>
  (port.read().store as Model).entities.flatMap((entity) => entity.components).find((item) => item.id === component)
    ?.fields ?? {}
const faultOf = (port: Port) => (port.read().update as UpdatePart).fault

const submit = async (port: Port, input: Input) => {
  const result = await within(port.submit(input), `the input ${input.type}`, INPUT_MS)
  expect(result).toMatchObject({ ok: true })
}
const setField = (port: Port, component: string, field: string, value: string) =>
  submit(port, storeInputs().setField({ component, field, value }))
const send = (port: Port, name: string) => submit(port, { type: 'update/send', payload: { component: G, name } })

interface Run {
  child: ChildProcess
  /**
   * The text of the output until now.
   */
  output: () => string
  exit: Promise<number | null>
  hub: Port
  linkUrl: string
}

describe('the test guide: the milestone of the tasks', () => {
  let folder = ''
  let service: FakeImageService | undefined
  const children: ChildProcess[] = []
  const closers: (() => void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-tasks-milestone-'))
    cpSync(join(fixtures, 'tasks-milestone', 'workbench'), folder, { recursive: true })
    cpSync(join(fixtures, 'tasks-status', 'product'), join(folder, 'product'), { recursive: true })
  })

  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    children.splice(0).forEach((child) => {
      try {
        process.kill(-(child.pid as number), 'SIGKILL')
      } catch {
        // The group is gone.
      }
    })
    try {
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
    } finally {
      service = undefined
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }, 30_000)

  const secretsFile = () => join(folder, 'store', 'secrets.json')

  const launch = async (): Promise<Run> => {
    const child = spawn(
      'node',
      [
        start,
        ...['--model', join(folder, 'model'), '--scripts', join(folder, 'scripts'), '--views', join(folder, 'views')],
        ...['--product', join(folder, 'product', 'model')],
        ...['--product-scripts', join(folder, 'product', 'scripts')],
        ...['--product-views', join(folder, 'product', 'views')],
        ...['--no-view-types', '--port', '0', '--hub-port', '0'],
      ],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, WISHEM_SECRETS_FILE: secretsFile() },
      },
    )
    children.push(child)
    let text = ''
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    const linkUrl = await new Promise<string>((resolve, reject) => {
      const onData = (chunk: Buffer) => {
        text += chunk.toString()
        const link = /^wishem: link at (\S+)$/m.exec(text)
        if (link !== null && /^wishem: workbench at \S+$/m.test(text)) {
          resolve(link[1])
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      void exit.then(() => {
        reject(new Error(`the workbench ended:\n${text}`))
      })
    })
    const hub = await new Promise<Port>((resolve) => {
      const client = connectLink({
        url: linkUrl,
        createSocket: (address) => new WebSocket(address),
        // The ID form of the page: a person, so the send starts a task of a script with a secret.
        subsystems: [{ prefix: 'page', suffix: '-input', kind: 'input' }],
        onLink: ([port]) => {
          resolve(port)
        },
      })
      closers.push(() => {
        client.close()
      })
    })
    return { child, output: () => text, exit, hub, linkUrl }
  }

  const launchWithin = () => within(launch(), 'the start of the workbench', START_MS)

  const stop = async (run: Run) => {
    closers.splice(0).forEach((close) => {
      close()
    })
    process.kill(-(run.child.pid as number), 'SIGTERM')
    expect(await within(run.exit, 'the stop of the workbench', STOP_MS)).toBe(0)
  }

  /**
   * Resolves when the facts file holds the facts: now, and after each change in its folder.
   */
  const factsWritten = (facts: object) => {
    const stored = join(folder, 'model', '.wishem')
    let close: () => void = () => undefined
    return within(
      new Promise<void>((resolve) => {
        const check = () => {
          try {
            const file = JSON.parse(readFileSync(join(stored, 'tasks.json'), 'utf8')) as { facts: unknown }
            if (isDeepStrictEqual(file.facts, facts)) {
              resolve()
            }
          } catch {
            // No file, or a text that is not complete.
          }
        }
        const watcher = watch(stored, check)
        close = () => {
          watcher.close()
        }
        check()
      }),
      'the facts in the file',
      FILE_MS,
    ).finally(() => {
      close()
    })
  }

  /**
   * Runs the link client for `Generator` and gives its exit code and its lines.
   */
  const rewindClient = (linkUrl: string) => {
    const child = spawn('node', [linkRewind, '--url', linkUrl, '--component', G], {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    children.push(child)
    let text = ''
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const done = new Promise<{ code: number | null; lines: string[] }>((resolve) => {
      child.once('close', (code) => {
        resolve({ code, lines: text.split('\n').filter((line) => line !== '') })
      })
    })
    return within(done, 'the link client', CLIENT_MS)
  }

  const warningLine = (run: Run) => {
    const found = () =>
      run
        .output()
        .split('\n')
        .some((line) => line.startsWith('wishem: warning in state.json:') && line.includes('make a cycle'))
    let off: () => void = () => undefined
    return within(
      new Promise<void>((resolve) => {
        const check = () => {
          if (found()) {
            resolve()
          }
        }
        run.child.stdout?.on('data', check)
        run.child.stderr?.on('data', check)
        off = () => {
          run.child.stdout?.off('data', check)
          run.child.stderr?.off('data', check)
        }
        check()
      }),
      'the warning line of the cycle',
      LINE_MS,
    ).finally(() => {
      off()
    })
  }

  it('does each step with its result', { timeout: TEST_MS }, async () => {
    const fake = await within(startFakeImageService({ key: KEY }), 'the start of the service', SERVICE_MS)
    service = fake
    const url = `${fake.url}${FAKE_IMAGE_PATH}`

    // Step 1: a run with no key fails. The key goes into the store.
    const first = await launchWithin()
    expect(first.output()).not.toContain('wishem: warning')
    await send(first.hub, 'generate')
    await stateWhen(first.hub, () => entryOf(first.hub, G)?.status === 'failed', 'the run with no key')
    expect(entryOf(first.hub, G)?.error).toBe(MISSING)
    await within(createSecretStore({ file: secretsFile() }).set('fake-image', KEY), 'the write of the key', INPUT_MS)

    // Step 2: the chain of two tasks.
    await setField(first.hub, G, G_SERVICE, url)
    const progress = new Set<string | null | undefined>()
    const offProgress = first.hub.subscribe(() => {
      progress.add(entryOf(first.hub, G)?.progress)
    })
    await send(first.hub, 'generate')
    await stateWhen(first.hub, () => fieldsOf(first.hub, T)[T_SEEN] === 1, 'the chain of the first round')
    offProgress()
    expect(progress).toContain('Asking the service')
    expect(entryOf(first.hub, G)).toMatchObject({ status: 'idle', outOfDate: false })
    expect(fieldsOf(first.hub, G)).toMatchObject({ [G_IMAGE]: FAKE_PNG_HASH, [G_ROUND]: 1 })
    expect(fieldsOf(first.hub, T)).toMatchObject({
      [T_IMAGE]: FAKE_PNG_HASH,
      [T_ROUND]: 1,
      [T_SIZE]: FAKE_PNG.length,
      [T_SEEN]: 1,
    })
    expect(fake.requests().map((request) => request.auth)).toEqual(['ok'])

    // Step 3: a stop while the service holds the request.
    fake.hold()
    const held = fake.nextRequest()
    await setField(first.hub, G, G_SERVICE, `${url}?held`)
    await send(first.hub, 'generate')
    await within(held, 'the held request', REQUEST_MS)
    await submit(first.hub, { type: 'tasks/stop', payload: { component: G } })
    expect(entryOf(first.hub, G)).toMatchObject({ status: 'failed', error: 'The task was stopped.', outOfDate: true })
    expect(fieldsOf(first.hub, G)[G_ROUND]).toBe(1)
    fake.release()

    // Step 4: a refused request. No fault pauses the run.
    await setField(first.hub, G, G_SERVICE, `${fake.url}/missing`)
    await send(first.hub, 'generate')
    await stateWhen(first.hub, () => entryOf(first.hub, G)?.status === 'failed', 'the run with the status 404')
    expect(entryOf(first.hub, G)).toMatchObject({ error: 'The service answered 404.', outOfDate: true })
    expect(faultOf(first.hub)).toBeNull()

    // Step 5: a changed prompt and a restart keep `outOfDate` and the key.
    await setField(first.hub, G, G_SERVICE, url)
    await setField(first.hub, G, G_PROMPT, 'a slime, blue')
    expect(entryOf(first.hub, G)?.outOfDate).toBe(true)
    await factsWritten({ [G]: entryOf(first.hub, G)?.made, [T]: entryOf(first.hub, T)?.made })
    await stop(first)
    const second = await launchWithin()
    expect(entryOf(second.hub, G)).toMatchObject({ status: 'idle', outOfDate: true })

    // Step 6: a new result, then a rewind and a replay with no request at the service.
    await send(second.hub, 'generate')
    await stateWhen(second.hub, () => fieldsOf(second.hub, T)[T_SEEN] === 2, 'the chain of the second round')
    expect(entryOf(second.hub, G)).toMatchObject({ status: 'idle', outOfDate: false })
    expect(fieldsOf(second.hub, G)[G_ROUND]).toBe(2)
    const requests = fake.requests().length
    expect(fake.requests().at(-1)).toMatchObject({ auth: 'ok', status: 200 })
    const tasks = second.hub.read().tasks
    let rewinds = 0
    const offRewinds = second.hub.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === REWIND_INPUT_TYPE) {
        rewinds += 1
      }
    })
    const client = await rewindClient(second.linkUrl)
    expect(client.code).toBe(0)
    expect(client.lines).toEqual([
      expect.stringMatching(/^rewound to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${G_ROUND}":1`),
      'task: {"status":"idle","error":null,"outOfDate":true}',
      expect.stringMatching(/^replayed to \d+ \(input \d+\)$/),
      expect.stringContaining(`"${G_ROUND}":2`),
      'task: {"status":"idle","error":null,"outOfDate":false}',
    ])
    await stateWhen(second.hub, () => rewinds === 2, 'the two rewinds at the page')
    offRewinds()
    expect(second.hub.read().tasks).toEqual(tasks)
    expect(fieldsOf(second.hub, G)[G_ROUND]).toBe(2)
    expect(fake.requests()).toHaveLength(requests)

    // Step 7: the secret guard refuses the result.
    await send(second.hub, 'leak')
    await stateWhen(second.hub, () => entryOf(second.hub, G)?.status === 'failed', 'the refused result')
    expect(entryOf(second.hub, G)?.error).toBe(REFUSED)
    expect(fieldsOf(second.hub, G)[G_NOTE]).toBe('none')
    expect(JSON.stringify(second.hub.read())).not.toContain(KEY)
    expect(fake.requests()).toHaveLength(requests)

    // Step 8: the chain again.
    await send(second.hub, 'generate')
    await stateWhen(second.hub, () => fieldsOf(second.hub, T)[T_SEEN] === 3, 'the chain of the third round')
    expect(fieldsOf(second.hub, T)).toMatchObject({ [T_ROUND]: 3, [T_SIZE]: FAKE_PNG.length })
    expect(entryOf(second.hub, T)).toMatchObject({ status: 'idle', cycle: null })

    // Step 9: the reference back to `Generator` makes a cycle.
    await setField(second.hub, T, T_NEXT, G)
    await send(second.hub, 'generate')
    await stateWhen(second.hub, () => entryOf(second.hub, T)?.status === 'failed', 'the refused write')
    expect(entryOf(second.hub, T)).toMatchObject({ error: CYCLE_ERROR, outOfDate: true, cycle: CYCLE })
    expect(entryOf(second.hub, G)).toMatchObject({ status: 'idle', error: null, cycle: CYCLE })
    expect(fieldsOf(second.hub, G)[G_ROUND]).toBe(4)
    expect(faultOf(second.hub)).toBeNull()
    await warningLine(second)
    expect(`${first.output()}${second.output()}`).not.toContain(KEY)
  })
})
