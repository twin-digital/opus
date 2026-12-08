// @vitest-environment node
/**
 * Runs steps 4 to 8 of the test guide of the change 951-task-status at the data level: real processes, through the link.
 * The clicks of the guide are link inputs. Each stop is a SIGTERM to the process group of the workbench.
 * Limits: 3 starts of 30 s (expected 8 s), 3 task waits of 10 s (2 s), 2 file waits of 10 s (1 s), the client check
 * 10 s (1 s), 2 stops of 15 s (3 s), 10 inputs of 5 s (under 1 s), and the start of the fake service 5 s (under 1 s).
 * The sum is 235 s; the test timeout is 240 s.
 * The check call: the calls 30 s (expected 8 s) and the stop 15 s (3 s). The sum is 45 s; the test timeout is 60 s.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { storeInputs } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { connectLink, hubInputs, LinkRefusedError, openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { HubEvent, Input, Port } from '@thrashplay/wishem-hub'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'tasks-status')
const start = join(import.meta.dirname, '..', 'scripts', 'start.ts')
const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')

const C = 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const F_SERVICE = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const F_PROMPT = 'fld_4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a'

const FILE_LINE = 'tasks.json'
const INVALID = 'wishem: .wishem/tasks.json is not valid, so it is ignored'

const START_MS = 30_000
const TASK_MS = 10_000
const FILE_MS = 10_000
const CLIENT_MS = 10_000
const STOP_MS = 15_000
const INPUT_MS = 5000
const SERVICE_MS = 5000
const TEST_MS = 240_000
const CALLS_MS = 30_000
const CHECK_TEST_MS = 60_000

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
const stateWhen = (port: Port, check: () => boolean, what: string, ms: number) => {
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
    ms,
  ).finally(() => {
    off()
  })
}

const taskOf = (port: Port) => (port.read().tasks as Partial<TasksPart>)[C]
const submit = (port: Port, input: Input) => within(port.submit(input), `the input ${input.type}`, INPUT_MS)
const setField = (port: Port, field: string, value: string) =>
  submit(port, storeInputs().setField({ component: C, field, value }))
const generate = (port: Port) => submit(port, { type: 'update/send', payload: { component: C, name: 'generate' } })

interface Run {
  child: ChildProcess
  /**
   * The lines of the output until now.
   */
  lines: () => string[]
  exit: Promise<number | null>
  hub: Port
  linkUrl: string
}

describe('the test guide: the status of a task after a restart of the workbench', () => {
  let folder = ''
  let service: FakeImageService | undefined
  const children: ChildProcess[] = []
  const closers: (() => void)[] = []

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-tasks-status-'))
    cpSync(fixture, folder, { recursive: true })
    mkdirSync(join(folder, 'views'))
  })

  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    try {
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
    } finally {
      service = undefined
      children.splice(0).forEach((child) => {
        try {
          if (child.pid !== undefined) {
            process.kill(-child.pid, 'SIGKILL')
          }
        } catch {
          // The group is gone.
        }
      })
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }, 30_000)

  const launch = async (): Promise<Run> => {
    const child = spawn(
      'node',
      [
        start,
        '--model',
        join(folder, 'workbench', 'model'),
        '--scripts',
        join(folder, 'workbench', 'scripts'),
        '--views',
        join(folder, 'views'),
        '--product',
        join(folder, 'product', 'model'),
        '--product-scripts',
        join(folder, 'product', 'scripts'),
        '--no-view-types',
        '--port',
        '0',
        '--hub-port',
        '0',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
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
        subsystems: [{ prefix: 'guide-page', kind: 'input' }],
        onLink: ([port]) => {
          resolve(port)
        },
      })
      closers.push(() => {
        client.close()
      })
    })
    return { child, lines: () => text.split('\n'), exit, hub, linkUrl }
  }

  const launchWithin = () => within(launch(), 'the start of the workbench', START_MS)

  const stop = async (run: Run) => {
    closers.splice(0).forEach((close) => {
      close()
    })
    process.kill(-(run.child.pid as number), 'SIGTERM')
    expect(await within(run.exit, 'the stop of the workbench', STOP_MS)).toBe(0)
  }

  const factsFile = () => join(folder, 'workbench', 'model', '.wishem', 'tasks.json')

  /**
   * The facts of the file, or `undefined` for no file or a text that is not JSON.
   */
  const factsOf = (): unknown => {
    try {
      return (JSON.parse(readFileSync(factsFile(), 'utf8')) as { facts: unknown }).facts
    } catch {
      return undefined
    }
  }

  /**
   * Resolves when the file holds a fact for the component: now, and after each change in its folder.
   */
  const factWritten = () => {
    let close: () => void = () => undefined
    return within(
      new Promise<void>((resolve) => {
        const check = () => {
          if ((factsOf() as Record<string, unknown> | undefined)?.[C] !== undefined) {
            resolve()
          }
        }
        const watcher = watch(join(folder, 'workbench', 'model', '.wishem'), check)
        close = () => {
          watcher.close()
        }
        check()
      }),
      'the fact in the file',
      FILE_MS,
    ).finally(() => {
      close()
    })
  }

  /**
   * The reason of the refusal of a client that selects the ID `task-storage`, and of the restore of a second client.
   */
  const restoreOfClients = async (linkUrl: string, hub: Port) => {
    const socket = new WebSocket(linkUrl)
    closers.push(() => {
      socket.close()
    })
    const taken = await openLink(await webSocketChannel(socket), [{ id: 'task-storage', kind: 'input' }]).then(
      () => 'opened',
      (error: unknown) => (error instanceof LinkRefusedError ? error.reason : String(error)),
    )
    const sent = await hub.submit({ type: 'tasks/restore', payload: { facts: {} } })
    return { taken, sent }
  }

  it(
    'passes the code check of the view of Generator, which imports TaskStatus',
    { timeout: CHECK_TEST_MS },
    async () => {
      const workbenchFolder = join(folder, 'workbench')
      const calls = join(workbenchFolder, '..', 'calls', 'check-generator.json')
      const [call] = JSON.parse(readFileSync(calls, 'utf8')) as { arguments: { code: string } }[]
      expect(call.arguments.code).toBe(readFileSync(join(workbenchFolder, 'views', 'Generator.tsx'), 'utf8'))
      const child = spawn(
        'node',
        [
          callTools,
          '--calls',
          calls,
          '--model',
          join(workbenchFolder, 'model'),
          '--no-scripts',
          '--views',
          join(workbenchFolder, 'views'),
          '--no-view-types',
          '--port',
          '0',
          '--hub-port',
          '0',
        ],
        { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
      )
      children.push(child)
      let text = ''
      const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
      const done = new Promise<void>((resolve, reject) => {
        const onData = (chunk: Buffer) => {
          text += chunk.toString()
          if (text.includes('wishem: the calls are done\n')) {
            resolve()
          }
        }
        child.stdout.on('data', onData)
        child.stderr.on('data', onData)
        void exit.then(() => {
          reject(new Error(`the workbench ended:\n${text}`))
        })
      })
      await within(done, 'the check call', CALLS_MS)
      expect(text.split('\n').find((line) => line.startsWith('wishem: call 1 '))).toContain(
        'wishem: call 1 checkView: ok {"passes":true,"problems":[]',
      )
      process.kill(-(child.pid as number), 'SIGTERM')
      expect(await within(exit, 'the stop of the workbench', STOP_MS)).toBe(0)
    },
  )

  it(
    'keeps the facts in the file, restores them, and ignores a file that is not valid',
    { timeout: TEST_MS },
    async () => {
      service = await within(startFakeImageService({ key: 'test-key' }), 'the start of the service', SERVICE_MS)
      const url = `${service.url}${FAKE_IMAGE_PATH}`

      // Step 4: a successful result. The file holds one fact for the component.
      const first = await launchWithin()
      expect(first.lines().filter((line) => line.includes(FILE_LINE))).toEqual([])
      expect((await setField(first.hub, F_SERVICE, url)).ok).toBe(true)
      expect((await generate(first.hub)).ok).toBe(true)
      await stateWhen(first.hub, () => taskOf(first.hub)?.made != null, 'the first result', TASK_MS)
      const made = taskOf(first.hub)?.made
      await factWritten()
      expect(factsOf()).toEqual({ [C]: made })

      // Step 5: the change of the prompt, the old value again, and the change again.
      expect((await setField(first.hub, F_PROMPT, 'a frog')).ok).toBe(true)
      expect(taskOf(first.hub)).toMatchObject({ status: 'idle', outOfDate: true })
      expect((await setField(first.hub, F_PROMPT, 'a slime')).ok).toBe(true)
      expect(taskOf(first.hub)?.outOfDate).toBe(false)
      expect((await setField(first.hub, F_PROMPT, 'a frog')).ok).toBe(true)
      expect(taskOf(first.hub)?.outOfDate).toBe(true)

      // Step 6: the restart. The first input of the record is the restore, and `update/start` comes after it.
      await stop(first)
      const second = await launchWithin()
      expect(second.lines().filter((line) => line.includes(FILE_LINE))).toEqual([])
      expect(taskOf(second.hub)).toMatchObject({ status: 'idle', outOfDate: true, event: null, seq: 1, made })
      const clients = await within(restoreOfClients(second.linkUrl, second.hub), 'the clients', CLIENT_MS)
      // The storage holds the ID, so no client can take it, and the link refuses the restore of each client.
      expect(clients).toEqual({
        taken: 'id-in-use',
        sent: {
          ok: false,
          reason: 'not-permitted',
          problems: [{ message: 'The link does not permit the input tasks/restore.' }],
        },
      })
      let afterFirstInput: unknown
      const off = second.hub.subscribe((event: HubEvent) => {
        if (event.type === 'applied' && event.input.type === 'hub/rewind') {
          const { begun } = second.hub.read().update as UpdatePart
          afterFirstInput = { begun, made: taskOf(second.hub)?.made }
        }
      })
      expect((await submit(second.hub, hubInputs.rewind(1))).ok).toBe(true)
      off()
      expect(afterFirstInput).toEqual({ begun: false, made })

      // Step 7: a failed run keeps the fact and the mark `outOfDate`.
      expect((await setField(second.hub, F_SERVICE, `${service.url}/missing`)).ok).toBe(true)
      expect((await generate(second.hub)).ok).toBe(true)
      await stateWhen(second.hub, () => taskOf(second.hub)?.status === 'failed', 'the failed run', TASK_MS)
      expect(taskOf(second.hub)).toMatchObject({ error: 'The service answered 404.', outOfDate: true, made })
      expect(factsOf()).toEqual({ [C]: made })

      // Step 8: a file that is not valid gives its line and no fact. The next result writes a valid file.
      await stop(second)
      writeFileSync(factsFile(), '{')
      const third = await launchWithin()
      expect(third.lines()).toContain(INVALID)
      expect(taskOf(third.hub)).toBeUndefined()
      expect((await setField(third.hub, F_SERVICE, url)).ok).toBe(true)
      expect((await generate(third.hub)).ok).toBe(true)
      await stateWhen(third.hub, () => taskOf(third.hub)?.made != null, 'the third result', TASK_MS)
      await factWritten()
      expect(factsOf()).toEqual({ [C]: taskOf(third.hub)?.made })
    },
  )
})
