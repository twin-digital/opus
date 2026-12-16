import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue, type TaskContext } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createImageCache, type ImageCache } from './each-image.js'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { UpdatePart } from './part.js'
import { runTask } from './run-task.js'
import { attachTaskRunner } from './task-runner.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'cat' } }],
    },
  ],
}

const open = (ran: string[], record?: HubRecord, give: Record<string, string | undefined> = { image: H2 }) => {
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { image: IMAGE, prompt: PROMPT },
      handlers: {
        generate: asTask(() => {
          ran.push('generate')
          return Promise.resolve(give)
        }),
      },
    },
  ]
  const store = createStore({ model, byteIndex: 'bytes' })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    wrapped,
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input }
}

const image = (hub: ReturnType<typeof open>['hub']) =>
  (hub.read().store as Model).entities[0]?.components[0]?.fields[IMAGE]

const recordOf = (hub: ReturnType<typeof open>['hub']): HubRecord => ({
  start: hub.recordStart(),
  inputs: hub.record(),
})

describe('the replay of a task', () => {
  it('gives an equal part tasks and equal fields in a new hub, and runs no handler', async () => {
    const ran: string[] = []
    const first = open(ran)
    await first.input.submit({ type: UPDATE_START })
    const sent = await first.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const seq = sent.ok ? sent.seq : -1
    await first.input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, result: { image: H2 } } })
    expect(image(first.hub)).toBe(H2)
    expect((first.hub.read()[TASKS_ID] as TasksPart)[C1].status).toBe('idle')

    const replayRan: string[] = []
    const replay = open(replayRan, recordOf(first.hub))
    expect(replay.hub.read()[TASKS_ID]).toEqual(first.hub.read()[TASKS_ID])
    expect(replay.hub.read()[UPDATE_ID]).toEqual(first.hub.read()[UPDATE_ID])
    expect(replay.hub.read().store).toEqual(first.hub.read().store)
    expect(image(replay.hub)).toBe(H2)
    expect(ran).toEqual([])
    expect(replayRan).toEqual([])
  })

  it('gives an equal part tasks after a rewind to a point between the mark and the result', async () => {
    const first = open([])
    await first.input.submit({ type: UPDATE_START })
    const sent = await first.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const seq = sent.ok ? sent.seq : -1
    await first.input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, result: { image: H2 } } })
    expect(image(first.hub)).toBe(H2)
    expect(await first.input.submit(hubInputs.rewind(seq))).toMatchObject({ ok: true })
    expect(image(first.hub)).toBe(H1)
    const after = first.hub.read()[TASKS_ID] as TasksPart
    expect(after[C1]).toMatchObject({ status: 'working', seq, error: null })

    const replayRan: string[] = []
    const replay = open(replayRan, recordOf(first.hub))
    expect(replay.hub.read()[TASKS_ID]).toEqual(after)
    expect(image(replay.hub)).toBe(H1)
    expect((replay.hub.read()[UPDATE_ID] as UpdatePart).marks).toEqual(
      (first.hub.read()[UPDATE_ID] as UpdatePart).marks,
    )
    expect(replayRan).toEqual([])
  })

  it('rewinds a clear to the value before it, and a replay gives no value, with no task run', async () => {
    const ran: string[] = []
    const first = open(ran)
    await first.input.submit({ type: UPDATE_START })
    const sent = await first.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const seq = sent.ok ? sent.seq : -1
    await first.input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, result: { image: null } } })
    expect(image(first.hub)).toBeUndefined()
    expect(await first.input.submit(hubInputs.rewind(seq))).toMatchObject({ ok: true })
    expect(image(first.hub)).toBe(H1)

    const done = await first.input.submit({
      type: TASKS_RESULT,
      payload: { component: C1, seq, result: { image: null } },
    })
    expect(done.ok).toBe(true)
    const replayRan: string[] = []
    const replay = open(replayRan, recordOf(first.hub))
    expect(image(replay.hub)).toBeUndefined()
    expect(replay.hub.read().store).toEqual(first.hub.read().store)
    expect(ran).toEqual([])
    expect(replayRan).toEqual([])
  })
})

describe('the replay of a task that called eachImage', () => {
  const SNAP = 'ct_44444444-4444-4444-8444-444444444444'
  const SINK = 'ct_55555555-5555-4555-8555-555555555555'
  const LIST = 'fld_66666666-6666-4666-8666-666666666666'
  const TARGET = 'fld_88888888-8888-4888-8888-888888888888'
  const SINK_LIST = 'fld_99999999-9999-4999-8999-999999999999'
  const C2 = 'c_22222222-2222-4222-8222-222222222222'

  const snapModel: Model = {
    assets: [],
    definitions: [
      {
        id: SNAP,
        label: 'Snap',
        fields: [
          { id: LIST, label: 'images', type: 'image-list' },
          { id: TARGET, label: 'target', type: 'component', requires: [{ name: 'images', type: 'image-list' }] },
        ],
      },
      { id: SINK, label: 'Sink', fields: [{ id: SINK_LIST, label: 'images', type: 'image-list' }] },
    ],
    entities: [
      {
        id: 'e_11111111-1111-4111-8111-111111111111',
        enabled: true,
        components: [
          { id: C1, type: SNAP, enabled: true, fields: { [LIST]: [{ image: H1, notes: {} }], [TARGET]: C2 } },
          { id: C2, type: SINK, enabled: true, fields: { [SINK_LIST]: [{ image: H2, notes: {} }] } },
        ],
      },
    ],
  }

  /**
   * A hub with a task runner. `calls` holds the calls of the executor, of the function of `eachImage`, and of the cache.
   */
  const openSnap = (record?: HubRecord) => {
    const calls: string[] = []
    const kept = createImageCache()
    const cache: ImageCache = {
      get: (key) => {
        calls.push('get')
        return kept.get(key)
      },
      set: (key, value) => {
        calls.push('set')
        kept.set(key, value)
      },
    }
    const script: LoadedScript = {
      name: 'Snap',
      code: '',
      componentType: SNAP,
      props: { images: LIST, target: TARGET },
      handlers: {
        generate: asTask(async (props, context) => {
          const { eachImage } = context as unknown as TaskContext
          const images = await eachImage((props as { images: [] }).images, () => {
            calls.push('fn')
            return { notes: { seen: true } }
          })
          return { through: { target: { images } } }
        }),
      },
    }
    const store = createStore({ model: snapModel, byteIndex: 'bytes' })
    const [update, wrapped] = createUpdate({
      store,
      library: createScriptLibrary({ scripts: [script], digests: {}, digest: 'd1' }),
      byteIndex: 'bytes',
    })
    const hub = createHub({
      subsystems: [
        createTime(),
        createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
        update,
        wrapped,
        createTasks({ inputs: update.inputs }),
      ],
      checkpointInterval: 1000,
      ...(record === undefined ? {} : { record }),
    })
    const lines: string[] = []
    let ended: () => void = () => undefined
    const done = new Promise<void>((resolve) => {
      ended = resolve
    })
    attachTaskRunner(hub, {
      execute: (request, signal, progress) => {
        calls.push('execute')
        return runTask(script, request, {
          bytes: { put: () => Promise.resolve(H1), get: () => Promise.resolve(new Uint8Array([1])) },
          fetch: () => Promise.reject(new Error('no network in this test')),
          signal,
          progress,
          images: { cache, version: 'd1' },
        })
      },
      onLine: (line) => {
        lines.push(line)
        if (!line.endsWith('started')) {
          ended()
        }
      },
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    const target = () => (hub.read().store as Model).entities[0]?.components[1]?.fields[SINK_LIST]
    return { hub, input, calls, lines, done, target }
  }

  it('starts no task and uses no cache in a rewind and a replay, and gives the recorded fields', async () => {
    const first = openSnap()
    await first.input.submit({ type: UPDATE_START })
    const sent = await first.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const mark = sent.ok ? sent.seq : -1
    await first.done
    expect(first.lines[1]).toBe(`the task generate of ${C1} ended (eachImage: 1 run, 0 from the cache)`)
    expect(first.calls).toEqual(['execute', 'get', 'fn', 'set'])
    const made = [{ image: H1, notes: { seen: true } }]
    expect(first.target()).toEqual(made)
    const after = await first.input.submit({ type: 'time/advance', payload: { ms: 16 } })

    expect(await first.input.submit(hubInputs.rewind(mark - 1))).toMatchObject({ ok: true })
    expect(first.target()).toEqual([{ image: H2, notes: {} }])
    expect(await first.input.submit(hubInputs.rewind(after.ok ? after.seq : -1))).toMatchObject({ ok: true })
    expect(first.target()).toEqual(made)
    expect(first.calls).toEqual(['execute', 'get', 'fn', 'set'])

    const replay = openSnap(recordOf(first.hub))
    expect(replay.target()).toEqual(made)
    expect(replay.calls).toEqual([])
  })
})
