import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { UpdatePart } from './part.js'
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

const open = (ran: string[], record?: HubRecord) => {
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      componentType: GEN,
      props: { image: IMAGE, prompt: PROMPT },
      handlers: {
        generate: asTask(() => {
          ran.push('generate')
          return Promise.resolve({ image: H2 })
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
})
