// @vitest-environment node
/**
 * Runs steps 3 to 8 of the test guide of the change 1557-task-adds-assets with real processes and the in-process fake
 * image service. The clicks and the link client of the rewind are link inputs. A new hub replays the record.
 * Limits: the start 24 s (expected 8 s), play 15 s (5 s), 3 task waits of 8 s (2 s), 2 rewinds of 5 s (1 s), the replay
 * 15 s (3 s), the stop 15 s (3 s). The sum of the limits is 103 s, and the test timeout is 130 s.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { constructInputs, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNGS, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { connectLink, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, HubRecord, Port } from '@thrashplay/wishem-hub'
import type { TasksPart } from '@thrashplay/wishem-update'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startWorkbench, type Workbench } from '../scripts/start.js'
import { alive, untilGone } from './test/process-gone.js'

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

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'task-assets')
const sampleModel = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const replayProgram = join(import.meta.dirname, 'test', 'replay-record.ts')

const KEY = 'fake-key-5f2c'
const G = 'c_4e9b2d71-a3f6-4c08-95b4-7d1e8a0c5f23'
const F_SERVICE = 'fld_93e1a6d4-2f08-4c7b-a5e9-4d8b1c6f0a32'
const F_TARGET = 'fld_5a4d8f13-b6c2-4e90-87af-1f3e9d2c7b64'
const F_OUTPUTS = 'fld_c82f1b9e-7d45-4036-9c1b-6a0e5f4d8a29'
const F_PICKED = 'fld_2e6a9c04-f1b8-4d57-b3e6-8c5a0d7f1e93'
const F_CANDIDATE_BYTES = 'fld_d5b2e8f1-3a67-4c09-8f2d-0e9a7c4b6150'
const F_PRODUCT_BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'

const START_MS = 24_000
const PLAY_MS = 15_000
const TASK_MS = 8000
const REWIND_MS = 5000
const REPLAY_MS = 15_000
const STOP_MS = 15_000
const TEST_MS = 130_000

const hashOf = (png: Uint8Array | undefined) =>
  `sha256-${createHash('sha256')
    .update(png ?? new Uint8Array())
    .digest('hex')}`
const H1 = hashOf(FAKE_PNGS[0])
const H2 = hashOf(FAKE_PNGS[1])

/**
 * Rejects after `ms`. The limit of one wait.
 */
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

const modelOf = (port: Port, part = 'store') => port.read()[part] as Model
const fieldsOf = (port: Port) =>
  modelOf(port)
    .entities.flatMap((entity) => entity.components)
    .find((component) => component.id === G)?.fields ?? {}
const assetIds = (model: Model) => model.assets.map((asset) => asset.id)
const assetOf = (model: Model, id: string) => model.assets.find((asset) => asset.id === id)
/**
 * The value of the field `bytes` of the new asset of the product.
 */
const productBytes = (model: Model, id: string) => assetOf(model, id)?.components[0]?.fields[F_PRODUCT_BYTES]

/**
 * The number of lines of the file that hold the quoted ID, as `grep -c` counts them.
 */
const linesWith = (file: string, id: string) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.includes(`"${id}"`)).length

/**
 * The parsed `state.json`, which holds the entities and the assets.
 */
const fileModel = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Model

const pickedIn = (file: string) =>
  fileModel(file)
    .entities.flatMap((entity) => entity.components)
    .find((component) => component.id === G)?.fields[F_PICKED]

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)],
  )

const readProc = (pid: number, file: string): string => {
  try {
    return readFileSync(`/proc/${String(pid)}/${file}`, 'utf8')
  } catch {
    return ''
  }
}

/**
 * The pid of the parent. The name in the second item of `stat` can hold a space, so the read starts after it.
 */
const parentOf = (pid: number): number => {
  const stat = readProc(pid, 'stat')
  return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1])
}

/**
 * The pids of the processes that this process started, and the processes whose command line holds `folder`.
 */
const processesOf = (folder: string): number[] => {
  const isOwn = (pid: number): boolean => {
    const parent = parentOf(pid)
    return parent === process.pid || (parent > 1 && isOwn(parent))
  }
  return readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .filter(
      (pid) =>
        pid !== process.pid &&
        alive(pid) &&
        (readProc(pid, 'cmdline').includes(folder) || (isOwn(pid) && readProc(pid, 'cmdline').includes('wishem'))),
    )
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

describe('the test guide: a workbench task adds assets to the workbench and to the product', () => {
  let folder = ''
  let service: FakeImageService | undefined
  let workbench: Workbench | undefined
  let lines: string[] = []
  const waiting: (() => void)[] = []
  const closers: (() => void)[] = []

  const notify = () => {
    waiting.splice(0).forEach((check) => {
      check()
    })
  }

  /**
   * Resolves when `check` holds: now, and after each new line and each write of a `state.json`.
   */
  const until = (check: () => boolean) =>
    new Promise<void>((resolve) => {
      const again = () => {
        if (check()) {
          resolve()
        } else {
          waiting.push(again)
        }
      }
      again()
    })

  const open = (url: string): Promise<Port> => {
    let first: ((port: Port) => void) | undefined
    const opened = new Promise<Port>((resolve) => {
      first = resolve
    })
    const client = connectLink({
      url,
      createSocket: (address) => new WebSocket(address),
      // The ID form of the page: a person, so the send starts a task of a script with a secret.
      subsystems: [{ prefix: 'page', suffix: '-input', kind: 'input' }],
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

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-task-assets-'))
    cpSync(fixture, join(folder, 'project'), { recursive: true })
    cpSync(sampleModel, join(folder, 'product'), { recursive: true })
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
      await Promise.all(processes.map((pid) => untilGone(pid, 9000)))
    } finally {
      workbench = undefined
      service = undefined
      hostModule.hubs.length = 0
      processes.filter(alive).forEach((pid) => {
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
    'does steps 3 to 8: adds the assets, rewinds, refuses a bad asset, replays, and keeps the key out of the files',
    { timeout: TEST_MS },
    async () => {
      const fake = await startFakeImageService({ key: KEY, images: 'sequence' })
      service = fake
      const project = join(folder, 'project')
      const model = join(project, 'workbench', 'model')
      const product = join(folder, 'product')
      const stateFile = join(model, 'state.json')
      const productFile = join(product, 'state.json')
      const storeFile = join(folder, 'secrets.json')
      writeFileSync(storeFile, JSON.stringify({ version: 1, secrets: { 'fake-image': KEY } }), { mode: 0o600 })
      // The service of the test has a free port in place of the port of the fixture.
      writeFileSync(
        stateFile,
        readFileSync(stateFile, 'utf8').replace(
          'http://127.0.0.1:5383/v2/create-image-pixen',
          `${fake.url}${FAKE_IMAGE_PATH}`,
        ),
      )
      expect(readFileSync(stateFile, 'utf8')).toContain(`"${F_SERVICE}": "${fake.url}`)

      // Step 3: the start, and the product construct `play`.
      const [started, hub] = await within(
        (async () => {
          workbench = await startWorkbench({
            model,
            scripts: join(project, 'workbench', 'scripts'),
            views: join(project, 'workbench', 'views'),
            product,
            viewTypes: false,
            port: 0,
            hubPort: 0,
            secretsFile: storeFile,
            onStorageIdle: notify,
            log: (line) => {
              lines.push(line)
              notify()
            },
          })
          return [workbench, await open(workbench.linkUrl)] as const
        })(),
        'the start of the workbench',
        START_MS,
      )
      const workbenchHub = hostModule.hubs[0] as Hub
      const play = await within(
        (async () => {
          expect(await hub.submit(constructInputs.start('play'))).toMatchObject({ ok: true })
          await stateWhen(
            hub,
            () =>
              (hub.read().constructs as { constructs: Partial<ConstructList['constructs']> }).constructs.play
                ?.status === 'running',
          )
          return open(`${started.pageUrl.replace(/^http:/, 'ws:')}constructs/play/link`)
        })(),
        'the start of play',
        PLAY_MS,
      )
      const productAssets = assetIds(modelOf(hub, 'product'))

      const added = () => lines.filter((line) => line.includes(' added the asset '))
      const taskLines = (end: string) => lines.filter((line) => line.endsWith(`of ${G} ${end}`)).length

      /**
       * Sends the event and gives the number of its input, which is the mark of the task.
       */
      const send = async (name: string): Promise<number> => {
        const sent = await hub.submit({ type: 'update/send', payload: { component: G, name } })
        expect(sent).toMatchObject({ ok: true })
        return sent.ok ? sent.seq : -1
      }
      const resultSeq = () => workbenchHub.record().findLast((input) => input.type === 'tasks/result')?.seq

      /**
       * Resolves when the link of the page has the end of the task of the mark. A line comes before the link has it.
       */
      const taskDone = (mark: number) =>
        stateWhen(hub, () => {
          const entry = (hub.read().tasks as Partial<TasksPart>)[G]
          return entry?.seq === mark && entry.status !== 'working'
        })

      // Step 4: the first `generate` adds a candidate and the product asset.
      const [A1, P] = await within(
        (async () => {
          await taskDone(await send('generate'))
          expect((hub.read().tasks as TasksPart)[G]).toMatchObject({ status: 'idle', error: null })
          await until(() => taskLines('ended') === 1)
          const [candidate = ''] = assetIds(modelOf(hub))
          const [made = ''] = assetIds(modelOf(hub, 'product')).filter((id) => !productAssets.includes(id))
          await until(() => linesWith(stateFile, candidate) > 0 && linesWith(productFile, made) > 0)
          await stateWhen(play, () => productBytes(modelOf(play), made) === H1)
          return [candidate, made] as const
        })(),
        'the first generate',
        TASK_MS,
      )
      const first = String(resultSeq())
      expect(lines.filter((line) => line.includes(' the task ') || line.includes(' added the asset '))).toEqual([
        `wishem: the task generate of ${G} started`,
        `wishem: the script Generator added the asset ${A1} (input ${first}, tasks/result)`,
        `wishem: the script Generator added the asset ${P} in the product (input ${first}, tasks/result)`,
        `wishem: the task generate of ${G} ended`,
      ])
      expect(fake.requests().map((request) => request.status)).toEqual([200])
      const part = assetOf(modelOf(hub, 'product'), P)?.components[0]?.id ?? ''
      expect(assetIds(modelOf(hub))).toEqual([A1])
      expect(assetIds(modelOf(hub, 'product'))).toEqual([...productAssets, P])
      expect(fieldsOf(hub)).toMatchObject({ [F_OUTPUTS]: [A1], [F_PICKED]: A1, [F_TARGET]: part })
      expect(productBytes(modelOf(hub, 'product'), P)).toBe(H1)

      // Step 5: the second `generate` adds a candidate and writes its image to the product asset.
      let mark = 0
      const A2 = await within(
        (async () => {
          mark = await send('generate')
          await taskDone(mark)
          expect((hub.read().tasks as TasksPart)[G]).toMatchObject({ status: 'idle', error: null })
          await until(() => taskLines('ended') === 2)
          const [, candidate = ''] = assetIds(modelOf(hub))
          await until(() => linesWith(stateFile, candidate) > 0)
          await stateWhen(play, () => productBytes(modelOf(play), P) === H2)
          return candidate
        })(),
        'the second generate',
        TASK_MS,
      )
      expect(added()).toHaveLength(3)
      expect(added()[2]).toBe(
        `wishem: the script Generator added the asset ${A2} (input ${String(resultSeq())}, tasks/result)`,
      )
      expect(fake.requests().map((request) => request.status)).toEqual([200, 200])
      expect(assetIds(modelOf(hub))).toEqual([A1, A2])
      expect(fieldsOf(hub)).toMatchObject({ [F_OUTPUTS]: [A1, A2], [F_PICKED]: A2, [F_TARGET]: part })
      expect(productBytes(modelOf(hub, 'product'), P)).toBe(H2)
      expect(assetOf(modelOf(hub), A2)?.components[1]?.fields[F_CANDIDATE_BYTES]).toBe(H2)
      expect(assetIds(modelOf(play))).toEqual([...productAssets, P])
      expect((hub.read().tasks as TasksPart)[G]).toMatchObject({ seq: mark })

      // Step 6: the rewind to the input before the mark of the second `generate`, and back.
      const last = workbenchHub.record().at(-1)?.seq ?? 0
      const startedBefore = taskLines('started')
      const addedBefore = added().length
      let rewound = 0
      await within(
        (async () => {
          const result = await hub.submit(hubInputs.rewind(mark - 1))
          expect(result).toMatchObject({ ok: true })
          rewound = result.ok ? result.seq : -1
          await stateWhen(hub, () => productBytes(modelOf(hub, 'product'), P) === H1)
          await stateWhen(play, () => productBytes(modelOf(play), P) === H1)
          await until(() => pickedIn(stateFile) === A1 && productBytes(fileModel(productFile), P) === H1)
        })(),
        'the rewind',
        REWIND_MS,
      )
      expect(assetIds(modelOf(hub))).toEqual([A1])
      expect(fieldsOf(hub)).toMatchObject({ [F_OUTPUTS]: [A1], [F_PICKED]: A1 })
      expect(last).toBeLessThan(rewound)
      await within(
        (async () => {
          expect(await hub.submit(hubInputs.rewind(rewound - 1))).toMatchObject({ ok: true })
          await stateWhen(hub, () => productBytes(modelOf(hub, 'product'), P) === H2)
          await stateWhen(play, () => productBytes(modelOf(play), P) === H2)
          await until(() => pickedIn(stateFile) === A2 && productBytes(fileModel(productFile), P) === H2)
        })(),
        'the rewind back',
        REWIND_MS,
      )
      expect(assetIds(modelOf(hub))).toEqual([A1, A2])
      expect(fieldsOf(hub)).toMatchObject({ [F_OUTPUTS]: [A1, A2], [F_PICKED]: A2 })
      expect(fake.requests()).toHaveLength(2)
      expect(added()).toHaveLength(addedBefore)

      // Step 7: the product does not define the type of the new asset, so the result changes nothing.
      const counts = [linesWith(stateFile, A1), linesWith(productFile, P)]
      const models = [modelOf(hub), modelOf(hub, 'product')]
      await within(
        (async () => {
          await taskDone(await send('broken'))
          await until(() => lines.some((line) => line.startsWith(`wishem: the task broken of ${G} failed: `)))
        })(),
        'the task broken',
        TASK_MS,
      )
      expect(lines.find((line) => line.startsWith(`wishem: the task broken of ${G} failed: `))).toContain(
        'which is not defined',
      )
      // A task that a rewind started would give one more line `started`.
      expect(taskLines('started')).toBe(startedBefore + 1)
      expect(added()).toHaveLength(addedBefore)
      expect([modelOf(hub), modelOf(hub, 'product')]).toEqual(models)
      expect([linesWith(stateFile, A1), linesWith(productFile, P)]).toEqual(counts)

      // The replay: a new hub gives the same models with the same IDs, and the service gets no request.
      const record: HubRecord = { start: workbenchHub.recordStart(), inputs: workbenchHub.record() }
      const live = workbenchHub.read()
      const replayed = await within(replayOf(record, join(folder, 'record.json')), 'the replay', REPLAY_MS)
      expect(replayed.store).toEqual(live.store)
      expect(replayed.product).toEqual(live.product)
      expect(assetIds(replayed.store as Model)).toEqual([A1, A2])
      expect(assetIds(replayed.product as Model)).toEqual([...productAssets, P])
      expect(fake.requests()).toHaveLength(2)

      // Step 8: the stop. No file of the project or of the product holds the key, and no process stays.
      const processes = processesOf(folder)
      closers.splice(0).forEach((close) => {
        close()
      })
      await within(
        (async () => {
          await started.close()
          workbench = undefined
          await fake.close()
          await Promise.all(processes.map((pid) => untilGone(pid, STOP_MS)))
        })(),
        'the stop',
        STOP_MS,
      )
      expect(processesOf(folder)).toEqual([])
      for (const file of [...filesUnder(project), ...filesUnder(product)]) {
        expect(readFileSync(file, 'utf8').includes(KEY), `${file} holds the key`).toBe(false)
      }
      expect(lines.join('\n')).not.toContain(KEY)
    },
  )
})
