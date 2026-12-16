import type { ClockTimer } from '@thrashplay/wishem-clock'
import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import { FAKE_IMAGE_PATH, FAKE_PNG_HASH, startFakeImageService } from '@thrashplay/wishem-fake-image-service'
import type { FakeImageService } from '@thrashplay/wishem-fake-image-service'
import { describeBytes } from '@thrashplay/wishem-host-nodejs/describe-bytes'
import { hubInputs } from '@thrashplay/wishem-hub'
import { task } from '@thrashplay/wishem-scripts'
import type { Handler, LoadedScript, PropValue } from '@thrashplay/wishem-scripts'
import type { TaskExecutor, TasksPart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { CONSTRUCT_MANAGER_ID } from './ids.js'
import { createProductHub, startProductConstruct } from './product-construct.js'
import type { ProductConstruct } from './product-construct.js'
import { untilApplied } from './script-host/attach-test-support.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const KEY = 'fake-key-5f2c'
const WAIT_MS = 10_000
const TEST_MS = 45_000

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const OLD: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const IMAGE = 'ct_11111111-1111-4111-8111-111111111111'
const PICTURE = 'fld_11111111-1111-4111-8111-111111111111'
const WIDTH = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: IMAGE,
      label: 'Image',
      fields: [
        { id: PICTURE, label: 'picture', type: 'bytes', accept: ['image/*'] },
        { id: WIDTH, label: 'width', type: 'number' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: IMAGE, enabled: true, fields: { [PICTURE]: H1 } }],
    },
  ],
}

const scriptOf = (handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Image',
  code: '',
  componentType: IMAGE,
  props: { picture: PICTURE, width: WIDTH },
  handlers,
})

/**
 * A timer that the test calls.
 */
const makeClock = () => {
  let callback: (() => void) | undefined
  let time = 0
  const timer: ClockTimer = {
    start: (next) => {
      callback = next
      return () => undefined
    },
  }
  return {
    timer,
    now: () => time,
    fire: (ms: number) => {
      time += ms
      callback?.()
    },
  }
}

const fieldOf = (construct: ProductConstruct, field: string): unknown =>
  (construct.hub.read().store as Model).entities[0]?.components[0]?.fields[field]
const entryOf = (construct: ProductConstruct) => (construct.hub.read().tasks as TasksPart)[C1]
const typesOf = (construct: ProductConstruct) => construct.hub.record().map((input) => input.type)

describe('the part tasks of a product hub', () => {
  it('has the part tasks after the update subsystem', () => {
    const hub = createProductHub({ model, running: false })
    hub.start()
    try {
      expect(hub.read().tasks).toEqual({})
      expect(Object.keys(hub.read()).indexOf('tasks')).toBeGreaterThan(Object.keys(hub.read()).indexOf('update'))
    } finally {
      hub.stop()
    }
  })
})

describe('the tasks of a product construct', () => {
  const constructs: ProductConstruct[] = []
  let service: FakeImageService | undefined

  afterEach(async () => {
    service?.release()
    for (const construct of constructs.splice(0)) {
      await construct.close()
    }
    await service?.close()
    service = undefined
  })

  it(
    'runs a task on start one time, and its entry is idle after the result',
    async () => {
      const calls: string[] = []
      const clock = makeClock()
      const construct = await startProductConstruct({
        id: 'play',
        model,
        running: true,
        bytes: { [H1]: OLD },
        scripts: [scriptOf({ start: asTask(() => Promise.resolve(undefined)) })],
        execute: (request) => {
          calls.push(request.mark.event?.type ?? '')
          return Promise.resolve({ result: { width: 7 } })
        },
        timer: clock.timer,
        now: clock.now,
      })
      constructs.push(construct)
      await untilApplied(construct.hub, (input) => input.type === 'tasks/result', WAIT_MS)
      clock.fire(50)
      await untilApplied(construct.hub, (input) => input.type === 'time/advance', WAIT_MS)
      expect(calls).toEqual(['start'])
      expect(entryOf(construct)).toMatchObject({ status: 'idle', error: null })
      expect(fieldOf(construct, WIDTH)).toBe(7)
      expect(typesOf(construct).filter((type) => type === 'tasks/result')).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'attaches the runner to the raw hub, so the link subsystems stay empty',
    async () => {
      const reports: (readonly string[])[] = []
      const construct = await startProductConstruct({
        id: 'play',
        model,
        running: false,
        bytes: { [H1]: OLD },
        scripts: [scriptOf({})],
        execute: () => Promise.resolve({ result: {} }),
        onLinkSubsystems: (ids) => reports.push(ids),
      })
      constructs.push(construct)
      await untilApplied(construct.hub, (input) => input.type === 'update/start', WAIT_MS)
      expect(reports).toEqual([])
      expect(construct.tasks).toBeDefined()
    },
    TEST_MS,
  )

  /**
   * Starts a construct whose executor fetches from the service and adds the entry with `addBytes`.
   */
  const openImage = async () => {
    service = await startFakeImageService({ key: KEY })
    const { url } = service
    const clock = makeClock()
    const live: { construct?: ProductConstruct } = {}
    const execute: TaskExecutor = async (_request, signal) => {
      const response = await fetch(`${url}${FAKE_IMAGE_PATH}`, {
        method: 'POST',
        signal,
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ description: 'a slime', image_size: { width: 32, height: 32 } }),
      })
      const body = (await response.json()) as { image: { base64: string } }
      const data = new Uint8Array(Buffer.from(body.image.base64.split(',')[1] ?? '', 'base64'))
      await live.construct?.tasks?.addBytes({ hash: FAKE_PNG_HASH, ...describeBytes(data) })
      return { result: { picture: FAKE_PNG_HASH } }
    }
    const construct = await startProductConstruct({
      id: 'play',
      model,
      running: true,
      bytes: { [H1]: OLD },
      scripts: [scriptOf({ generate: asTask(() => Promise.resolve(undefined)) })],
      execute,
      timer: clock.timer,
      now: clock.now,
    })
    live.construct = construct
    constructs.push(construct)
    const client = construct.hub.attach({ id: 'client', kind: 'input' })
    const generate = () => client.submit({ type: 'update/send', payload: { component: C1, name: 'generate' } })
    return { construct, clock, generate }
  }

  it(
    'adds the byte entry with addBytes before the result of a task',
    async () => {
      const { construct, generate } = await openImage()
      expect((await generate()).ok).toBe(true)
      await untilApplied(construct.hub, (input) => input.type === 'tasks/result', WAIT_MS)
      const types = typesOf(construct)
      expect(types.indexOf('update/send')).toBeLessThan(types.indexOf('bytes/add'))
      expect(types.indexOf('bytes/add')).toBeLessThan(types.indexOf('tasks/result'))
      expect(construct.hub.record().find((input) => input.type === 'bytes/add')?.source).toBe('task-runner')
      expect((construct.hub.read().bytes as Record<string, ByteEntry>)[FAKE_PNG_HASH]).toMatchObject({
        mediaType: 'image/png',
        width: 32,
        height: 32,
      })
      expect(fieldOf(construct, PICTURE)).toBe(FAKE_PNG_HASH)
      expect(entryOf(construct)).toMatchObject({ status: 'idle', error: null })
    },
    TEST_MS,
  )

  it(
    'restores the old image, interrupts the entry, and sends no second request after a step back to the bytes/add input',
    async () => {
      const { construct, clock, generate } = await openImage()
      expect((await generate()).ok).toBe(true)
      await untilApplied(construct.hub, (input) => input.type === 'tasks/result', WAIT_MS)
      expect(fieldOf(construct, PICTURE)).toBe(FAKE_PNG_HASH)
      const added = construct.hub.record().find((input) => input.type === 'bytes/add')
      expect(added).toBeDefined()
      const manager = construct.hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
      expect((await manager.submit(hubInputs.rewind(added?.seq ?? 0))).ok).toBe(true)
      await untilApplied(construct.hub, (input) => input.type === 'tasks/interrupt', WAIT_MS)
      clock.fire(50)
      await untilApplied(construct.hub, (input) => input.type === 'time/advance', WAIT_MS)
      expect(fieldOf(construct, PICTURE)).toBe(H1)
      expect(entryOf(construct)).toMatchObject({ status: 'interrupted' })
      expect(typesOf(construct).filter((type) => type === 'tasks/interrupt')).toHaveLength(1)
      expect(service?.requests()).toHaveLength(1)
    },
    TEST_MS,
  )
})
