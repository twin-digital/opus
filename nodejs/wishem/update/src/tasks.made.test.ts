import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_RESULT, TASKS_STOP } from './names.js'
import type { UpdatePart } from './part.js'
import { propsHash } from './props-hash.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/** `LoadedScript.handlers` has no type for a task, so a test casts it. */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const MISSING = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const SERVICE = 'fld_33333333-3333-4333-8333-333333333333'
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
        { id: SERVICE, label: 'service', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'a red ring', [SERVICE]: 'svc' } },
      ],
    },
  ],
}

const FIELDS = [PROMPT, SERVICE]
const RED = propsHash(FIELDS, ['a red ring', 'svc'])

/** The part that the subsystem `tasks` reads in place of `store`: the same component with a different prompt. */
const mirrorModel: Model = {
  ...model,
  entities: [
    {
      ...model.entities[0],
      components: [{ ...model.entities[0].components[0], fields: { [PROMPT]: 'a green ring', [SERVICE]: 'svc' } }],
    },
  ],
}

const countingModel = (source: Model) => {
  let reads = 0
  const part = new Proxy(source, {
    get: (target, key, receiver) => {
      if (key === 'entities') {
        reads += 1
      }
      return Reflect.get(target, key, receiver) as unknown
    },
  })
  return { part, reads: () => reads }
}

const open = (options: { mirror?: boolean } = {}) => {
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      componentType: GEN,
      props: { image: IMAGE, prompt: PROMPT, service: SERVICE },
      handlers: {
        generate: asTask(() => Promise.resolve(undefined)),
        refine: asTask(() => Promise.resolve(undefined)),
      },
    },
  ]
  const store = createStore({ model, byteIndex: 'bytes' })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
  })
  const counting = countingModel(mirrorModel)
  const mirror: ModelSubsystem<Model> = { id: 'mirror', inputs: [], initial: counting.part, apply: (part) => part }
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    wrapped,
    ...(options.mirror === true ? [mirror] : []),
    createTasks({ inputs: update.inputs, ...(options.mirror === true ? { store: 'mirror' } : {}) }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const send = async (name = 'generate') => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component: C1, name } })
    return sent.ok ? sent.seq : -1
  }
  const result = (seq: number, payload: Record<string, unknown> = {}) =>
    input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, ...payload } })
  const set = (field: string, value: string) => input.submit(storeInputs().setField({ component: C1, field, value }))
  const begin = async () => {
    await input.submit({ type: UPDATE_START })
    return send()
  }
  return { hub, input, part, tasks, send, result, set, begin, reads: counting.reads }
}

describe('made of a successful result', () => {
  it('has made null and outOfDate false in a new entry', async () => {
    const o = open()
    await o.begin()
    expect(o.tasks()[C1]).toMatchObject({ status: 'working', made: null, outOfDate: false })
  })

  it('gives the sorted field IDs of the props and the hash of their values, without the written props', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { result: { image: H2 } })).ok).toBe(true)
    expect(o.part().taskResult).toEqual({ seq, component: C1, error: null, made: { fields: FIELDS, hash: RED } })
    expect(o.tasks()[C1]).toMatchObject({
      status: 'idle',
      made: { fields: FIELDS, hash: RED },
      outOfDate: false,
    })
  })

  it('leaves out a prop that the result writes, also when the value is the same', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { service: 'svc', image: H2 } })
    expect(o.tasks()[C1].made).toEqual({ fields: [PROMPT], hash: propsHash([PROMPT], ['a red ring']) })
  })

  it('gives made for a result with no value', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq)
    expect(o.tasks()[C1].made).toEqual({
      fields: [IMAGE, PROMPT, SERVICE],
      hash: propsHash([IMAGE, PROMPT, SERVICE], [H1, 'a red ring', 'svc']),
    })
  })

  it('replaces made with the made of the result of a second event', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(PROMPT, 'a blue ring')
    const seq = await o.send('refine')
    await o.result(seq, { result: { image: H1 } })
    const blue = propsHash(FIELDS, ['a blue ring', 'svc'])
    expect(o.tasks()[C1]).toMatchObject({ made: { fields: FIELDS, hash: blue }, outOfDate: false })
  })

  it('keeps made after an error', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    const before = o.tasks()[C1].made
    await o.result(await o.send('refine'), { error: 'The service answered 500.' })
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The service answered 500.', made: before })
  })

  it('keeps made after a stop', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    const before = o.tasks()[C1].made
    await o.send('refine')
    expect((await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The task was stopped.', made: before })
  })

  it('keeps made after an interrupt', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    const before = o.tasks()[C1].made
    const seq = await o.send('refine')
    await o.input.submit({ type: TASKS_INTERRUPT, payload: { component: C1, seq } })
    expect(o.tasks()[C1]).toMatchObject({ status: 'interrupted', made: before })
  })

  it('keeps made after a write problem', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    const before = o.tasks()[C1].made
    await o.result(await o.send('refine'), { result: { image: MISSING } })
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', made: before })
    expect(o.part().taskResult?.made).toBeNull()
  })

  it('gives no made for a first error', async () => {
    const o = open()
    await o.result(await o.begin(), { error: 'The service answered 500.' })
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', made: null, outOfDate: false })
  })
})

describe('outOfDate', () => {
  it('is true after a change of a field of made, and false with the old value again', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(PROMPT, 'a blue ring')
    expect(o.tasks()[C1].outOfDate).toBe(true)
    await o.set(PROMPT, 'a red ring')
    expect(o.tasks()[C1].outOfDate).toBe(false)
  })

  it('stays false after a change of a field that the result wrote', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(IMAGE, H1)
    expect(o.tasks()[C1].outOfDate).toBe(false)
  })

  it('keeps made and outOfDate in a working entry of a new mark', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(PROMPT, 'a blue ring')
    const seq = await o.send('refine')
    expect(o.tasks()[C1]).toMatchObject({
      status: 'working',
      seq,
      made: { fields: FIELDS, hash: RED },
      outOfDate: true,
    })
  })

  it('keeps outOfDate after a run that fails', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(PROMPT, 'a blue ring')
    await o.result(await o.send('refine'), { error: 'The service answered 500.' })
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', outOfDate: true })
  })

  it('gives the same part object after a tick', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    const before = o.tasks()
    await o.input.submit(timeInputs.advance(50))
    expect(o.tasks()).toBe(before)
  })

  it('reads no component of the store part for a tick', async () => {
    const o = open({ mirror: true })
    await o.result(await o.begin(), { result: { image: H2 } })
    const reads = o.reads()
    expect(reads).toBeGreaterThan(0)
    const before = o.tasks()
    for (let index = 0; index < 3; index += 1) {
      await o.input.submit(timeInputs.advance(50))
    }
    expect(o.reads()).toBe(reads)
    expect(o.tasks()).toBe(before)
  })

  it('reads the part of the option store', async () => {
    const o = open({ mirror: true })
    await o.result(await o.begin(), { result: { image: H2 } })
    expect(o.tasks()[C1]).toMatchObject({ outOfDate: true })
  })

  it('uses the new made for a new made with the same fields object', async () => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    expect(o.tasks()[C1].outOfDate).toBe(false)
    // The value of `service` is the same, so no write applies and the fields object stays.
    const seq = await o.send('refine')
    await o.result(seq, { result: { service: 'svc' } })
    expect(o.tasks()[C1].made).toEqual({
      fields: [IMAGE, PROMPT],
      hash: propsHash([IMAGE, PROMPT], [H2, 'a red ring']),
    })
    expect(o.tasks()[C1].outOfDate).toBe(false)
  })
})

describe('the order of #1264 (runs only when TaskEntry has pending)', () => {
  it('keeps made and outOfDate when a result promotes a pending mark', async (context) => {
    const o = open()
    await o.result(await o.begin(), { result: { image: H2 } })
    await o.set(PROMPT, 'a blue ring')
    const first = await o.send('refine')
    await o.send('generate')
    if (!('pending' in o.tasks()[C1])) {
      context.skip()
      return
    }
    await o.result(first, { result: { image: H1 } })
    const entry = o.tasks()[C1]
    expect(entry.status).toBe('working')
    expect(entry.made).toEqual({ fields: FIELDS, hash: propsHash(FIELDS, ['a blue ring', 'svc']) })
    expect(entry.outOfDate).toBe(false)
  })
})
