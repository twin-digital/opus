// @vitest-environment node
// Runs steps 2 to 10 of the test guide of the change 1272-task-secrets with real processes and the in-process fake
// service. The clicks are link inputs, and the changes of the keys are requests of the routes `/@wishem/secrets`.
// Limits: the start 30 s (expected 8 s), play 20 s (5 s), 13 task waits of 10 s (2 s), the step back 10 s (1 s), the
// replay 10 s (1 s), the stop 20 s (3 s). The sum of the limits is 220 s, and the test timeout is 300 s.
import { execFile } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { constructInputs, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { connectLink, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, HubRecord, Port, RecordedInput } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const hostModule = vi.hoisted(() => ({ hubs: [] as unknown[] }))

vi.mock('@thrashplay/wishem-host-nodejs', async (importActual) => {
  const actual = await importActual<typeof import('@thrashplay/wishem-host-nodejs')>()
  return {
    ...actual,
    startConstruct: async (...args: Parameters<typeof actual.startConstruct>) => {
      const construct = await actual.startConstruct(...args)
      hostModule.hubs.push(construct.hub)
      return construct
    },
  }
})

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'task-secrets')
const replayProgram = join(import.meta.dirname, 'test', 'replay-record.ts')

const KEY_A = 'fake-key-5f2c'
const KEY_B = 'fake-key-7a91'
// The value of a name that no script declares.
const KEY_OTHER = 'fake-key-9b03'

const C_KEYED = 'c_4d8a1f3b-2e70-4c96-8b45-9f1c7a0e6d52'
const C_PLAIN = 'c_b73e9c05-5a1d-4f82-a9c4-0e6b3d8f1a27'
const C_SHOT = 'c_e5192b7a-8c34-4d0e-b6f1-7a2d9c4e0b83'
const F_SERVICE = 'fld_3b7e2a91-6c54-4f08-9d1b-8e5a0c4f7d23'
const F_NOTE = 'fld_8d0c4f73-1a2e-4b96-8c57-2f9b6e3a1d45'
const F_IMAGE = 'fld_5a9e1d28-7b43-4c0f-a682-4d7c2b8f9e10'
const F_PLAIN_NOTE = 'fld_1f6b8e04-9c27-4a5d-b318-6a0d3f7c2e89'
const F_SHOT_NOTE = 'fld_7c2a5f90-4e18-4b73-9a06-3c8f1d5b7e42'

const MISSING = 'The secret "fake-image" is not in the secret store.'
const REFUSED_RESULT = 'The task result holds the value of the secret "fake-image". The result is refused.'
const REFUSED_PUT = 'The put holds the value of the secret "fake-image". The put is refused.'

// A task process on Node.js 24 has no `--allow-net`, and the tests of a fetch skip there.
const CAN_FETCH = Number(process.versions.node.split('.')[0]) >= 26

const START_MS = 30_000
const PLAY_MS = 20_000
const TASK_MS = 10_000
const STEP_BACK_MS = 10_000
const REPLAY_MS = 10_000
const STOP_MS = 20_000
const TEST_MS = 300_000

/** Rejects after `ms`. The limit of one wait. */
const within = <T>(promise: Promise<T>, what: string, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/** Resolves when `check` holds for the state of the port: now, and after each event. */
const stateWhen = (port: Port, check: () => boolean) =>
  new Promise<void>((resolve) => {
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

const tasksOf = (port: Port) => port.read().tasks as Partial<TasksPart>

const fieldOf = (port: Port, component: string, field: string): unknown => {
  const model = port.read().store as Model
  return model.entities.flatMap((entity) => entity.components).find((item) => item.id === component)?.fields[field]
}

/** Sends the event and gives the sequence number of its input, which the entry of the task holds. */
const send = async (port: Port, component: string, name: string): Promise<number> => {
  const sent = await port.submit({ type: 'update/send', payload: { component, name } })
  expect(sent).toMatchObject({ ok: true })
  return sent.ok ? sent.seq : -1
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

const blobsOf = (model: string): string[] => {
  const folder = join(model, '.wishem', 'blobs')
  return existsSync(folder) ? readdirSync(folder).sort() : []
}

/** Fails when the text holds a value of the store. The failure shows the place and no value. */
const noValue = (where: string, text: string) => {
  expect(text.includes('fake-key'), `${where} holds a value of the store`).toBe(false)
}

const readProc = (pid: number, file: string): string => {
  try {
    return readFileSync(`/proc/${String(pid)}/${file}`, 'utf8')
  } catch {
    return ''
  }
}

/** The pid of the parent. The name in the second item of `stat` can hold a space, so the read starts after it. */
const parentOf = (pid: number): number => {
  const stat = readProc(pid, 'stat')
  return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1])
}

/** The pids of the processes that this process started, and the processes whose command line holds `folder`. */
const processesOf = (folder: string): number[] => {
  const pids = readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
  const isOwn = (pid: number): boolean => {
    const parent = parentOf(pid)
    return parent === process.pid || (parent > 1 && isOwn(parent))
  }
  return pids.filter(
    (pid) =>
      pid !== process.pid &&
      (readProc(pid, 'cmdline').includes(folder) || (isOwn(pid) && readProc(pid, 'cmdline').includes('wishem'))),
  )
}

const isRunning = (pid: number) => !['', 'Z'].includes(readProc(pid, 'stat').split(') ')[1]?.[0] ?? '')

/** Resolves with the pids of `pids` that still run, at most after `ms`. */
const leftAfter = async (pids: readonly number[], ms: number) => {
  const deadline = Date.now() + ms
  let left = pids.filter(isRunning)
  while (left.length > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25))
    left = left.filter(isRunning)
  }
  return left
}

/**
 * The joined state of a new hub that replays the record in a child process, because `recordedLibrary` runs the code of
 * the designer in its own process.
 */
const replayOf = async (record: HubRecord, file: string): Promise<Record<string, unknown>> => {
  writeFileSync(file, JSON.stringify(record))
  const { stdout } = await promisify(execFile)('node', [replayProgram, file], {
    timeout: REPLAY_MS,
    killSignal: 'SIGKILL',
  })
  return JSON.parse(stdout) as Record<string, unknown>
}

describe('the test guide: the secrets of the tasks of the workbench and of a product construct', () => {
  let folder = ''
  let storeFile = ''
  let service: FakeImageService | undefined
  let workbench: Workbench | undefined
  let lines: string[] = []
  const waiting: (() => void)[] = []
  const closers: (() => void)[] = []

  const log = (line: string) => {
    lines.push(line)
    waiting.splice(0).forEach((notify) => {
      notify()
    })
  }

  const countOf = (text: string) => lines.filter((line) => line === text).length
  const startedCount = () => lines.filter((line) => line.endsWith(' started')).length

  /** Resolves when `count` lines are `text`: now, and after each new line. */
  const lineWhen = (text: string, count = 1) =>
    new Promise<void>((resolve) => {
      const check = () => {
        if (countOf(text) >= count) {
          resolve()
        } else {
          waiting.push(check)
        }
      }
      check()
    })

  /** The terminal line of a task. The component of `Shot` is in the product construct `play`. */
  const taskLine = (name: string, component: string, end: string) =>
    `wishem: ${component === C_SHOT ? 'construct play: ' : ''}the task ${name} of ${component} ${end}`
  const failed = (name: string, component: string, error: string) => taskLine(name, component, `failed: ${error}`)
  const ended = (name: string, component: string) => taskLine(name, component, 'ended')

  const open = (url: string): Promise<Port> => {
    let first: ((port: Port) => void) | undefined
    const opened = new Promise<Port>((resolve) => {
      first = resolve
    })
    const client = connectLink({
      url,
      createSocket: (address) => new WebSocket(address),
      subsystems: [{ prefix: 'guide-page', kind: 'input' }],
      firstDelayMs: 50,
      maxDelayMs: 200,
      onLink: ([port]) => {
        first?.(port)
        first = undefined
      },
    })
    closers.push(() => {
      client.close()
    })
    return opened
  }

  /** The request of `Save key` and of `Replace` of the page. */
  const setKey = async (name: string, value: string) => {
    const page = workbench?.pageUrl ?? ''
    const response = await fetch(new URL(`/@wishem/secrets/${name}`, page), {
      method: 'PUT',
      headers: { origin: page.replace(/\/$/, ''), 'content-type': 'application/json' },
      body: JSON.stringify({ value }),
      signal: AbortSignal.timeout(TASK_MS),
    })
    expect(response.status).toBe(200)
    noValue('the answer of the route', await response.text())
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-task-secrets-'))
    cpSync(fixture, join(folder, 'project'), { recursive: true })
    storeFile = join(folder, 'store', 'secrets.json')
    lines = []
  })

  // A close that fails or times out fails the hook. The folder removal and the kill of each process stay in `finally`.
  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    waiting.length = 0
    const processes = processesOf(folder)
    try {
      await within(workbench?.close() ?? Promise.resolve(), 'the stop of the workbench', STOP_MS)
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
      expect(await leftAfter(processes, 9000)).toEqual([])
    } finally {
      workbench = undefined
      service = undefined
      hostModule.hubs.length = 0
      processes.filter(isRunning).forEach((pid) => {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      })
      rmSync(folder, { recursive: true, force: true })
    }
  }, 60_000)

  it(
    'does steps 2 to 10: gives the key to a task, refuses and masks it, keeps it out of each place, and steps back',
    { timeout: TEST_MS },
    async () => {
      service = await startFakeImageService({ key: KEY_A })
      const url = `${service.url}${FAKE_IMAGE_PATH}`
      const project = join(folder, 'project')
      const model = join(project, 'workbench', 'model')
      const product = join(project, 'product', 'model')

      // Step 2: the start.
      const [started, hub] = await within(
        (async () => {
          workbench = await startWorkbench({
            model,
            scripts: join(project, 'workbench', 'scripts'),
            views: join(project, 'workbench', 'views'),
            product,
            productScripts: join(project, 'product', 'scripts'),
            productViews: join(project, 'product', 'views'),
            viewTypes: false,
            port: 0,
            hubPort: 0,
            secretsFile: storeFile,
            log,
          })
          return [workbench, await open(workbench.linkUrl)] as const
        })(),
        'the start of the workbench',
        START_MS,
      )
      expect(lines).toContain(`wishem: secret store at ${storeFile}`)
      const workbenchHub = hostModule.hubs[0] as Hub

      /**
       * One task under one limit: the change of a key before it, the send, the line of its end, and the state of the
       * port that holds its end.
       */
      const run = (
        target: Port,
        component: string,
        name: string,
        line: string,
        { count = 1, key }: { count?: number; key?: readonly [string, string] } = {},
      ) =>
        within(
          (async () => {
            if (key !== undefined) {
              await setKey(...key)
            }
            const seq = await send(target, component, name)
            await lineWhen(line, count)
            await stateWhen(target, () => {
              const entry = tasksOf(target)[component]
              return entry?.seq === seq && entry.status !== 'working'
            })
          })(),
          `the task ${name} of ${component}`,
          TASK_MS,
        )

      // Step 3: the store has no `fake-image`. It has one more name, which no script declares.
      await run(hub, C_KEYED, 'shout', failed('shout', C_KEYED, MISSING), { key: ['other', KEY_OTHER] })
      expect(tasksOf(hub)[C_KEYED]).toMatchObject({ status: 'failed', error: MISSING, secrets: ['fake-image'] })
      expect(fieldOf(hub, C_KEYED, F_NOTE)).toBe('none')

      // Step 4: save the key, then run the task again. The script host reads the store at this run.
      await run(hub, C_KEYED, 'shout', ended('shout', C_KEYED), { key: ['fake-image', KEY_A] })
      expect(countOf(taskLine('shout', C_KEYED, 'started'))).toBe(2)
      expect(fieldOf(hub, C_KEYED, F_NOTE)).toBe(KEY_A.toUpperCase())
      expect(tasksOf(hub)[C_KEYED]).toMatchObject({ status: 'idle', secrets: ['fake-image'] })
      if (CAN_FETCH) {
        expect(
          await hub.submit(storeInputs().setField({ component: C_KEYED, field: F_SERVICE, value: url })),
        ).toMatchObject({ ok: true })
        await run(hub, C_KEYED, 'generate', ended('generate', C_KEYED))
        expect(fieldOf(hub, C_KEYED, F_IMAGE)).toBe(FAKE_PNG_HASH)
        expect(service.requests().map((request) => request.status)).toEqual([200])
        expect(blobsOf(model)).toContain(FAKE_PNG_HASH)
      }

      // Step 5: a result that holds the value is refused.
      await run(hub, C_KEYED, 'leak', failed('leak', C_KEYED, REFUSED_RESULT))
      expect(tasksOf(hub)[C_KEYED]).toMatchObject({ status: 'failed', error: REFUSED_RESULT })
      expect(fieldOf(hub, C_KEYED, F_NOTE)).toBe(KEY_A.toUpperCase())
      const leakResult = workbenchHub.record().findLast((input) => input.type === 'tasks/result')

      // Step 6: the progress, the line, and the error are masked. The hold point is the input `tasks/progress`.
      const progress: unknown[] = []
      closers.push(
        hub.subscribe((event: HubEvent) => {
          if (event.type === 'applied' && event.input.type === 'tasks/progress') {
            progress.push(tasksOf(hub)[C_KEYED]?.progress)
          }
        }),
      )
      await run(hub, C_KEYED, 'noisy', failed('noisy', C_KEYED, 'The service refused [secret fake-image].'))
      expect(progress).toEqual(['Using [secret fake-image]'])
      expect(lines).toContain('wishem: scripts: key [secret fake-image]')

      // Step 7: a put of the value is refused, and no store gets a file.
      const blobs = [blobsOf(model), blobsOf(product)]
      const added = workbenchHub.record().filter((input) => input.type.endsWith('bytes/add')).length
      await run(hub, C_KEYED, 'put', failed('put', C_KEYED, REFUSED_PUT))
      expect([blobsOf(model), blobsOf(product)]).toEqual(blobs)
      expect(workbenchHub.record().filter((input) => input.type.endsWith('bytes/add'))).toHaveLength(added)

      // Step 8: a task of a script with no secret returns the value that an earlier task kept.
      await run(hub, C_KEYED, 'stash', ended('stash', C_KEYED))
      await run(hub, C_PLAIN, 'recall', failed('recall', C_PLAIN, REFUSED_RESULT))
      expect(fieldOf(hub, C_PLAIN, F_PLAIN_NOTE)).toBe('none')

      // Step 9: replace the key. The next task of the script host gets the new value.
      await run(hub, C_KEYED, 'shout', ended('shout', C_KEYED), { count: 2, key: ['fake-image', KEY_B] })
      expect(fieldOf(hub, C_KEYED, F_NOTE)).toBe(KEY_B.toUpperCase())

      // The product construct: the launcher reads the same store.
      const playInputs: RecordedInput[] = []
      const stage = await within(
        (async () => {
          expect(await hub.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
          await stateWhen(
            hub,
            () =>
              (hub.read().constructs as { constructs: Partial<ConstructList['constructs']> }).constructs.play
                ?.status === 'running',
          )
          const linked = await open(`${started.pageUrl.replace(/^http:/, 'ws:')}constructs/play/link`)
          closers.push(
            linked.subscribe((event: HubEvent) => {
              if (event.type === 'applied') {
                playInputs.push(event.input)
              }
            }),
          )
          return linked
        })(),
        'the start of play',
        PLAY_MS,
      )
      await run(stage, C_SHOT, 'shout', ended('shout', C_SHOT))
      expect(fieldOf(stage, C_SHOT, F_SHOT_NOTE)).toBe(KEY_B.toUpperCase())
      await run(stage, C_SHOT, 'leak', failed('leak', C_SHOT, REFUSED_RESULT))
      expect(fieldOf(stage, C_SHOT, F_SHOT_NOTE)).toBe(KEY_B.toUpperCase())
      // A second replace: a task of the launcher after its first read gets the new value too.
      await run(stage, C_SHOT, 'shout', ended('shout', C_SHOT), { count: 2, key: ['fake-image', KEY_A] })
      expect(fieldOf(stage, C_SHOT, F_SHOT_NOTE)).toBe(KEY_A.toUpperCase())

      // Step 10: no record, joined state, file of the project, or line holds a value.
      expect(playInputs.filter((input) => input.type === 'tasks/result')).toHaveLength(3)
      noValue('the record of play', JSON.stringify([playInputs, stage.read()]))
      const record: HubRecord = { start: workbenchHub.recordStart(), inputs: workbenchHub.record() }
      noValue('the record of the workbench', JSON.stringify(record))
      noValue('the joined state of the workbench', JSON.stringify(workbenchHub.read()))

      // The step back: to the input before the mark of the first `shout`.
      const firstShout = record.inputs.find(
        (input) => input.type === 'update/send' && (input.payload as { name?: string }).name === 'shout',
      )
      expect(firstShout).toBeDefined()
      expect(fieldOf(hub, C_KEYED, F_NOTE)).toBe(KEY_B.toUpperCase())
      const startedBefore = startedCount()
      await within(
        (async () => {
          expect(await hub.submit(hubInputs.rewind((firstShout?.seq ?? 0) - 1))).toMatchObject({ ok: true })
          await stateWhen(hub, () => fieldOf(hub, C_KEYED, F_NOTE) === 'none')
        })(),
        'the step back',
        STEP_BACK_MS,
      )

      // A new hub replays the record to the refusal of `leak`.
      expect(leakResult).toBeDefined()
      const replayed = await within(
        replayOf(
          { start: record.start, inputs: record.inputs.slice(0, (leakResult?.seq ?? 0) - record.start.seq) },
          join(folder, 'record.json'),
        ),
        'the replay',
        REPLAY_MS,
      )
      expect((replayed.tasks as TasksPart)[C_KEYED]).toMatchObject({ status: 'failed', error: REFUSED_RESULT })
      expect((replayed.store as Model).entities[0]?.components[0]?.fields[F_NOTE]).toBe(KEY_A.toUpperCase())

      // A probe task follows the step back. A task that the step back started would print its line before it.
      await run(hub, C_KEYED, 'stash', ended('stash', C_KEYED), { count: 2 })
      expect(startedCount()).toBe(startedBefore + 1)

      await within(started.close(), 'the stop of the workbench', STOP_MS)
      workbench = undefined
      for (const file of filesUnder(project)) {
        noValue(`the file ${file}`, readFileSync(file, 'utf8'))
      }
      noValue('the log', lines.join('\n'))
      expect(readFileSync(storeFile, 'utf8')).toContain(KEY_OTHER)
    },
  )
})
