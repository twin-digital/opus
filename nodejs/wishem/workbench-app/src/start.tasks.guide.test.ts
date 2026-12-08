// @vitest-environment node
// Runs steps 1 to 9 of the test guide of the change 949-task-runner with real processes and the in-process fake service.
// The clicks of steps 4 to 7 are link inputs, because the page views of #1275 are not on this branch.
// Limits: the start 30 s (expected 8 s), play 20 s (5 s), each of 7 task waits 10 s (2 s), the step back 10 s (1 s).
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { storeInputs } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { connectLink, hubInputs } from '@thrashplay/wishem-hub'
import type { HubEvent, Port, RecordedInput, SubmitResult } from '@thrashplay/wishem-hub'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'tasks')

const KEY = 'test-key'
const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
const H2 = FAKE_PNG_HASH

const C_GENERATOR = 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
const F_SERVICE = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const F_IMAGE = 'fld_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const F_STARTED_AT = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const C_SHOT = 'c_1d2e3f4a-5b6c-4d7e-9f8a-9b0c1d2e3f4a'
const F_SHOT_SERVICE = 'fld_8a9b0c1d-2e3f-4a4b-8c5d-6e7f8a9b0c1d'
const F_SHOT_IMAGE = 'fld_9b0c1d2e-3f4a-4b5c-9d6e-7f8a9b0c1d2e'

const START_MS = 30_000
const PLAY_MS = 20_000
const TASK_MS = 10_000
const STEP_BACK_MS = 10_000
const LINK_MS = 10_000
const STOP_MS = 20_000
const TEST_MS = 300_000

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
const stateWhen = (port: Port, check: (state: Record<string, unknown>) => boolean, what: string, ms: number) => {
  let off: () => void = () => undefined
  return within(
    new Promise<void>((resolve) => {
      if (check(port.read())) {
        resolve()
        return
      }
      off = port.subscribe(() => {
        if (check(port.read())) {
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

const tasksOf = (port: Port) => port.read().tasks as Partial<TasksPart>
const faultOf = (port: Port) => (port.read().update as UpdatePart).fault

const fieldOf = (port: Port, component: string, field: string): unknown => {
  const model = port.read().store as { entities: { components: { id: string; fields: Record<string, unknown> }[] }[] }
  return model.entities.flatMap((entity) => entity.components).find((item) => item.id === component)?.fields[field]
}

const problemsOf = (result: SubmitResult) => (result.ok ? [] : result.problems.map((problem) => problem.message))

/**
 * The pids of the processes whose command line holds `folder`.
 */
const processesOf = (folder: string) =>
  readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name) && Number(name) !== process.pid)
    .filter((name) => {
      try {
        return readFileSync(`/proc/${name}/cmdline`, 'utf8').includes(folder)
      } catch {
        return false
      }
    })
    .map(Number)

/**
 * Resolves with the pids that still run after the close, at most after `ms`.
 */
const leftAfter = async (folder: string, ms: number) => {
  let left = processesOf(folder)
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        left = processesOf(folder)
        if (left.length > 0) {
          throw new Error('not yet')
        }
      },
      { timeout: ms, interval: 25 },
    )
    .catch(() => undefined)
  return left
}

const send = (port: Port, component: string, name: string) =>
  port.submit({ type: 'update/send', payload: { component, name } })

describe('the test guide: the tasks of the workbench and of a product construct', () => {
  let folder = ''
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

  /**
   * Resolves when `count` lines hold `text`: now, and after each new line.
   */
  const lineWhen = (text: string, count: number, ms: number) =>
    within(
      new Promise<void>((resolve) => {
        const check = () => {
          if (lines.filter((line) => line === text).length >= count) {
            resolve()
          } else {
            waiting.push(check)
          }
        }
        check()
      }),
      `the line ${text} ${String(count)} times`,
      ms,
    )

  const countOf = (text: string) => lines.filter((line) => line === text).length

  const open = async (url: string): Promise<Port> => {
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
    return within(opened, `the link ${url}`, LINK_MS)
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-tasks-guide-'))
    cpSync(fixture, folder, { recursive: true })
    lines = []
  })

  // A close that fails or times out fails the hook. The folder removal and the kill of each process stay in `finally`.
  afterEach(async () => {
    closers.splice(0).forEach((close) => {
      close()
    })
    waiting.length = 0
    try {
      service?.release()
      await within(workbench?.close() ?? Promise.resolve(), 'the stop of the workbench', STOP_MS)
      await within(service?.close() ?? Promise.resolve(), 'the stop of the service', STOP_MS)
      expect(await leftAfter(folder, 9000)).toEqual([])
    } finally {
      workbench = undefined
      service = undefined
      processesOf(folder).forEach((pid) => {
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
    'does steps 1 to 9: start, generate, refuse, stop, fail, the product construct, and the step back',
    { timeout: TEST_MS },
    async () => {
      // Step 1: the fake service. The URL of its path is the field `service`.
      service = await startFakeImageService({ key: KEY })
      const url = `${service.url}${FAKE_IMAGE_PATH}`
      const model = join(folder, 'workbench', 'model')
      const product = join(folder, 'product', 'model')

      // Step 3: the start. Each of the `start` lines comes one time, and no line has a warning.
      workbench = await within(
        startWorkbench({
          model,
          scripts: join(folder, 'workbench', 'scripts'),
          views: join(folder, 'workbench', 'views'),
          product,
          productScripts: join(folder, 'product', 'scripts'),
          productViews: join(folder, 'product', 'views'),
          viewTypes: false,
          port: 0,
          hubPort: 0,
          log,
        }),
        'the start of the workbench',
        START_MS,
      )
      const started = (name: string, component: string) => `wishem: the task ${name} of ${component} started`
      const ended = (name: string, component: string) => `wishem: the task ${name} of ${component} ended`
      await lineWhen(started('start', C_GENERATOR), 1, TASK_MS)
      await lineWhen(ended('start', C_GENERATOR), 1, TASK_MS)
      const hub = await open(workbench.linkUrl)
      const hubInputsSeen: RecordedInput[] = []
      closers.push(
        hub.subscribe((event: HubEvent) => {
          if (event.type === 'applied') {
            hubInputsSeen.push(event.input)
          }
        }),
      )
      expect(countOf(started('start', C_GENERATOR))).toBe(1)
      expect(countOf(ended('start', C_GENERATOR))).toBe(1)
      expect(lines.filter((line) => line.includes('ExperimentalWarning'))).toEqual([])
      await stateWhen(hub, () => tasksOf(hub)[C_GENERATOR]?.status === 'idle', 'the start task is idle', TASK_MS)
      expect(typeof fieldOf(hub, C_GENERATOR, F_STARTED_AT)).toBe('number')
      const setField = (port: Port, component: string, field: string, value: string) =>
        port.submit(storeInputs().setField({ component, field, value }))
      expect((await setField(hub, C_GENERATOR, F_SERVICE, url)).ok).toBe(true)

      // Step 4: generate. One request with the status 200, the PNG `H2`, and its file in the hidden store.
      expect((await send(hub, C_GENERATOR, 'generate')).ok).toBe(true)
      await lineWhen(ended('generate', C_GENERATOR), 1, TASK_MS)
      await stateWhen(hub, () => fieldOf(hub, C_GENERATOR, F_IMAGE) === H2, 'the image is H2', TASK_MS)
      expect(countOf(started('generate', C_GENERATOR))).toBe(1)
      expect(service.requests().map((request) => request.status)).toEqual([200])
      // A put of a task of the workbench goes to each store of the construct: the workbench and the product.
      expect(existsSync(join(model, '.wishem', 'blobs', H2))).toBe(true)
      expect(existsSync(join(product, '.wishem', 'blobs', H2))).toBe(true)
      // A task reads the stored bytes with `bytes.get`: the field holds their length.
      expect((await send(hub, C_GENERATOR, 'read')).ok).toBe(true)
      await stateWhen(
        hub,
        () => fieldOf(hub, C_GENERATOR, F_STARTED_AT) === FAKE_PNG.length,
        'the task read the bytes',
        TASK_MS,
      )

      // Step 5: a second send of a working task is refused. The service is held, so the task still works.
      service.hold()
      const arrived = service.nextRequest()
      expect((await send(hub, C_GENERATOR, 'generate')).ok).toBe(true)
      await within(arrived, 'the request of the second task', TASK_MS)
      const refused = await send(hub, C_GENERATOR, 'generate')
      expect(refused.ok).toBe(false)
      expect(problemsOf(refused)).toContain(`The task of the component ${C_GENERATOR} is working.`)
      service.release()
      await lineWhen(ended('generate', C_GENERATOR), 2, TASK_MS)
      expect(countOf(started('generate', C_GENERATOR))).toBe(2)
      expect(service.requests()).toHaveLength(2)

      // Step 6: stop a task that waits for the service. The field `image` keeps its hash.
      service.hold()
      // A late write of the stopped task would show another hash.
      service.failNext(200, { image: { base64: `data:image/png;base64,${Buffer.from('other').toString('base64')}` } })
      const waited = service.nextRequest()
      expect((await send(hub, C_GENERATOR, 'generate')).ok).toBe(true)
      await within(waited, 'the request of the third task', TASK_MS)
      expect((await hub.submit({ type: 'tasks/stop', payload: { component: C_GENERATOR } })).ok).toBe(true)
      // The part `tasks` holds the stop. The runner prints no `failed` line for a stopped task.
      await stateWhen(hub, () => tasksOf(hub)[C_GENERATOR]?.status === 'failed', 'the task is stopped', TASK_MS)
      expect(tasksOf(hub)[C_GENERATOR]).toMatchObject({ status: 'failed', error: 'The task was stopped.' })
      expect(fieldOf(hub, C_GENERATOR, F_IMAGE)).toBe(H2)
      service.release()

      // Step 7: a status that is not 200 fails the task, and the hub holds no fault.
      expect((await setField(hub, C_GENERATOR, F_SERVICE, `${service.url}/missing`)).ok).toBe(true)
      expect((await send(hub, C_GENERATOR, 'generate')).ok).toBe(true)
      await lineWhen(`wishem: the task generate of ${C_GENERATOR} failed: The service answered 404.`, 1, TASK_MS)
      await stateWhen(
        hub,
        () => tasksOf(hub)[C_GENERATOR]?.error === 'The service answered 404.',
        'the entry holds the error of the status',
        TASK_MS,
      )
      expect(tasksOf(hub)[C_GENERATOR]).toMatchObject({ status: 'failed', error: 'The service answered 404.' })
      expect(faultOf(hub)).toBeNull()
      expect((await setField(hub, C_GENERATOR, F_SERVICE, url)).ok).toBe(true)
      expect(fieldOf(hub, C_GENERATOR, F_SERVICE)).toBe(url)
      // A task with a put follows the held answer of the stopped task, which did not write: the field keeps its hash.
      expect((await send(hub, C_GENERATOR, 'generate')).ok).toBe(true)
      await lineWhen(ended('generate', C_GENERATOR), 3, TASK_MS)
      expect(fieldOf(hub, C_GENERATOR, F_IMAGE)).toBe(H2)
      const hashesSeen = new Set(JSON.stringify(hubInputsSeen).match(/sha256-[0-9a-f]{64}/g))
      expect([...hashesSeen].filter((hash) => hash !== H1 && hash !== H2)).toEqual([])
      const logLength = service.requests().length

      // Step 8: the product construct. Its task puts `H2` in the hidden store of the product model folder.
      const play = await within(
        hub.submit(constructInputs.start('play', { running: false })),
        'the start of play',
        PLAY_MS,
      )
      expect(play.ok).toBe(true)
      await stateWhen(
        hub,
        () =>
          (hub.read().constructs as { constructs: Partial<ConstructList['constructs']> }).constructs.play?.status ===
          'running',
        'play runs',
        PLAY_MS,
      )
      const stage = await open(`${workbench.pageUrl.replace(/^http:/, 'ws:')}constructs/play/link`)
      const events: RecordedInput[] = []
      const off = stage.subscribe((event: HubEvent) => {
        if (event.type === 'applied') {
          events.push(event.input)
        }
      })
      closers.push(off)
      expect((await setField(stage, C_SHOT, F_SHOT_SERVICE, url)).ok).toBe(true)
      expect(fieldOf(stage, C_SHOT, F_SHOT_IMAGE)).toBe(H1)
      expect((await send(stage, C_SHOT, 'generate')).ok).toBe(true)
      await stateWhen(stage, () => fieldOf(stage, C_SHOT, F_SHOT_IMAGE) === H2, 'the image of Shot is H2', TASK_MS)
      expect(tasksOf(stage)[C_SHOT]?.status).toBe('idle')
      expect(existsSync(join(product, '.wishem', 'blobs', H2))).toBe(true)
      expect(service.requests()).toHaveLength(logLength + 1)
      // The task of the product construct reads the bytes with `bytes.get`: the field holds their length.
      expect((await send(stage, C_SHOT, 'read')).ok).toBe(true)
      await stateWhen(
        stage,
        () => fieldOf(stage, C_SHOT, F_SHOT_SERVICE) === `read ${String(FAKE_PNG.length)}`,
        'the task of Shot read the bytes',
        TASK_MS,
      )
      expect((await setField(stage, C_SHOT, F_SHOT_SERVICE, url)).ok).toBe(true)

      // Step 9: step back to the `bytes/add` input, which comes after the mark and before the result.
      const add = events.find((input) => input.type === 'bytes/add')
      const result = events.find((input) => input.type === 'tasks/result')
      expect(add).toBeDefined()
      expect((add?.seq ?? 0) < (result?.seq ?? 0)).toBe(true)
      const requests = service.requests().length
      const back = await within(
        hub.submit(constructInputs.send('play', hubInputs.rewind(add?.seq ?? 0))),
        'the step back',
        STEP_BACK_MS,
      )
      expect(back.ok).toBe(true)
      // The rewind alone interrupts the task, so the time stays paused.
      await stateWhen(
        stage,
        () => tasksOf(stage)[C_SHOT]?.status === 'interrupted',
        'Shot is interrupted',
        STEP_BACK_MS,
      )
      expect(fieldOf(stage, C_SHOT, F_SHOT_IMAGE)).toBe(H1)
      expect(events.some((input) => input.type === 'tasks/interrupt')).toBe(true)
      // A probe task follows. A second run of the stopped task would send its request before the probe request.
      service.hold()
      const probed = service.nextRequest()
      expect((await send(stage, C_SHOT, 'generate')).ok).toBe(true)
      await within(probed, 'the request of the probe task', TASK_MS)
      service.release()
      await stateWhen(stage, () => fieldOf(stage, C_SHOT, F_SHOT_IMAGE) === H2, 'the probe task ended', TASK_MS)
      expect(service.requests()).toHaveLength(requests + 1)
    },
  )
})
