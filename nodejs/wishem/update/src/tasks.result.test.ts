import { TIME_ID, createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { UpdatePart } from './part.js'
import { createTasks, type TasksPart } from './tasks.js'
import {
  UPDATE_ID,
  UPDATE_RELOAD,
  UPDATE_SEND,
  UPDATE_START,
  createUpdateSubsystem,
  createWritesStore,
} from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const MISSING = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN = 'ct_22222222-2222-4222-8222-222222222222'
const SPRITE = 'ct_33333333-3333-4333-8333-333333333333'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const TARGET = 'fld_33333333-3333-4333-8333-333333333333'
const TITLE = 'fld_44444444-4444-4444-8444-444444444444'
const SPRITE_IMAGE = 'fld_55555555-5555-4555-8555-555555555555'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C_SPRITE = 'c_33333333-3333-4333-8333-333333333333'

const IMAGE_ITEM = { name: 'image', type: 'bytes', accept: 'image/*' } as const

const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: PROMPT, label: 'prompt', type: 'string' },
        { id: TARGET, label: 'target', type: 'component', requires: [IMAGE_ITEM] },
      ],
    },
    { id: PLAIN, label: 'Plain', fields: [{ id: TITLE, label: 'title', type: 'string' }] },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'cat', [TARGET]: C_SPRITE } },
        { id: C2, type: PLAIN, enabled: true, fields: {} },
      ],
    },
  ],
}

const product: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
}

interface Options {
  invalidReference?: 'fault' | 'refuse'
  plain?: LoadedScript['handlers']
  generator?: LoadedScript['handlers']
  withTarget?: boolean
}

const scriptsOf = (
  options: Options,
  props: Record<string, string> = { image: IMAGE, prompt: PROMPT, target: TARGET },
) => [
  {
    name: 'Generator',
    code: '',
    componentType: GEN,
    props,
    handlers: options.generator ?? {
      generate: asTask(() => Promise.resolve(undefined)),
      changed: () => ({ prompt: 'changed' }),
    },
  },
  { name: 'Plain', code: '', componentType: PLAIN, props: { title: TITLE }, handlers: options.plain ?? {} },
]

const open = (options: Options = {}) => {
  const store = createStore({ model: workbench, byteIndex: 'bytes' })
  const productStore = createStore({ id: 'product', model: product, byteIndex: 'bytes' })
  const library = createScriptLibrary({ scripts: scriptsOf(options), digests: {}, digest: 'd1' })
  const update = createUpdateSubsystem({
    store,
    library,
    byteIndex: 'bytes',
    ...(options.withTarget === false ? {} : { targets: [productStore] }),
    ...(options.invalidReference === undefined ? {} : { invalidReference: options.invalidReference }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const own = (name: string) => (hub.read().store as Model).entities[0]?.components[0]?.fields[name]
  const sprite = () => (hub.read().product as Model).entities[0]?.components[0]?.fields[SPRITE_IMAGE]
  const begin = async () => {
    await input.submit({ type: UPDATE_START })
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    return sent.ok ? sent.seq : -1
  }
  const result = (seq: number, payload: Record<string, unknown>) =>
    input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, ...payload } })
  return { hub, input, part, tasks, own, sprite, begin, result, library }
}

describe('a task result', () => {
  it('writes the image, makes the entry idle, and sends no event to a handler', async () => {
    const o = open()
    const seq = await o.begin()
    const sent = await o.result(seq, { result: { image: H2 } })
    expect(sent.ok).toBe(true)
    expect(o.own(IMAGE)).toBe(H2)
    expect(o.part().writes).toEqual([
      { type: 'set-field', payload: { component: C1, field: IMAGE, value: H2 }, script: 'Generator' },
    ])
    expect(o.part().marks).toEqual([])
    expect(o.part().taskResult).toEqual({
      seq,
      component: C1,
      error: null,
      cycle: null,
      made: expect.objectContaining({ fields: [PROMPT, TARGET] }),
    })
    expect(o.tasks()[C1]).toMatchObject({ status: 'idle', error: null, seq })
    expect(o.own(PROMPT)).toBe('cat')
  })

  it('applies the writes as the writes of one input and clears them at the next input', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { image: H2, prompt: 'dog' } })
    expect(o.part().writes).toHaveLength(2)
    await o.input.submit(timeInputs.advance(50))
    expect(o.part().writes).toEqual([])
    expect(o.part().taskResult).toBeNull()
  })

  it('writes through a reference into a target store', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { result: { through: { target: { image: H2 } } } })).ok).toBe(true)
    expect(o.sprite()).toBe(H2)
    expect(o.part().writes).toEqual([
      {
        type: 'set-field',
        payload: { component: C_SPRITE, field: SPRITE_IMAGE, value: H2 },
        script: 'Generator',
        store: 'product',
      },
    ])
    expect(o.tasks()[C1].status).toBe('idle')
  })

  it('makes an idle entry with no write for a result with no value', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, {})).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'idle', error: null })
    expect(o.part().writes).toEqual([])
  })
})

describe('a task result that clears a field', () => {
  it('clears an own prop of null, with one clear-field and an idle entry', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { result: { image: null } })).ok).toBe(true)
    expect(o.own(IMAGE)).toBeUndefined()
    expect(o.part().writes).toEqual([
      { type: 'clear-field', payload: { component: C1, field: IMAGE }, script: 'Generator' },
    ])
    expect(o.tasks()[C1]).toMatchObject({ status: 'idle', error: null })
  })

  it('clears a field of a target through a reference, and keeps the other field', async () => {
    const o = open()
    const seq = await o.begin()
    const set = await o.result(seq, { result: { through: { target: { image: H2 } } } })
    expect(set.ok).toBe(true)
    expect(o.sprite()).toBe(H2)
    const again = await o.begin()
    expect((await o.result(again, { result: { through: { target: { image: null } } } })).ok).toBe(true)
    expect(o.sprite()).toBeUndefined()
    expect(o.part().writes).toEqual([
      {
        type: 'clear-field',
        payload: { component: C_SPRITE, field: SPRITE_IMAGE },
        script: 'Generator',
        store: 'product',
      },
    ])
  })

  it('writes nothing for a clear of a field with no value', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { result: { image: null } })).ok).toBe(true)
    const again = await o.begin()
    expect((await o.result(again, { result: { image: null } })).ok).toBe(true)
    expect(o.part().writes).toEqual([])
    expect(o.tasks()[C1]).toMatchObject({ status: 'idle', error: null })
  })

  it('keeps the cleared prop out of made, as for a prop that the result sets', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { image: null } })
    expect(o.part().taskResult).toMatchObject({ made: expect.objectContaining({ fields: [PROMPT, TARGET] }) })
  })

  it('still refuses null of a pure handler as a value that is not a prop value', async () => {
    const o = open({
      generator: { generate: asTask(() => Promise.resolve(undefined)), changed: (() => ({ image: null })) as never },
    })
    await o.input.submit({ type: UPDATE_START })
    await o.input.submit(storeInputs().setField({ component: C1, field: PROMPT, value: 'dog' }))
    expect(o.own(IMAGE)).toBe(H1)
    expect(o.part().writes.filter((write) => write.type === 'clear-field')).toEqual([])
    expect(JSON.stringify(o.part().fault)).toContain('The value of the prop \\"image\\" is not a prop value.')
  })
})

describe('a write problem of a task result', () => {
  it('fails the task for a hash that the byte index does not hold, with no fault and no pause', async () => {
    const o = open()
    const seq = await o.begin()
    const running = (o.hub.read()[TIME_ID] as { running: boolean }).running
    expect((await o.result(seq, { result: { image: MISSING } })).ok).toBe(true)
    expect(o.own(IMAGE)).toBe(H1)
    const entry = o.tasks()[C1]
    expect(entry.status).toBe('failed')
    expect(entry.error).toContain(MISSING)
    expect(o.part().fault).toBeNull()
    expect(o.part().writes).toEqual([])
    expect((o.hub.read()[TIME_ID] as { running: boolean }).running).toBe(running)
  })

  it('applies none of the writes when a later write fails', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { prompt: 'dog', image: MISSING } })
    expect(o.own(PROMPT)).toBe('cat')
    expect(o.tasks()[C1].status).toBe('failed')
  })

  it('fails the task for a prop that is not in the prop map', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { result: { colour: 'red' } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The prop "colour" is not in the prop map.' })
  })

  it('fails the task for a value that is not a prop value', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { prompt: { a: 1 } } })
    expect(o.tasks()[C1]).toMatchObject({
      status: 'failed',
      error: 'The value of the prop "prompt" is not a prop value.',
    })
  })

  it('uses the prop map of the version that the part update holds, after a reload removed a prop', async () => {
    const o = open()
    const seq = await o.begin()
    const next = scriptsOf({}, { image: IMAGE, target: TARGET })
    const version = o.library.add({ scripts: next, digests: {}, digest: 'd2' })
    expect((await o.input.submit({ type: UPDATE_RELOAD, payload: { version, digest: 'd2' } })).ok).toBe(true)
    expect(o.tasks()[C1].version).toBe(1)
    await o.result(seq, { result: { prompt: 'dog' } })
    expect(o.own(PROMPT)).toBe('cat')
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The prop "prompt" is not in the prop map.' })
  })

  it('fails the task for a result of a component that the model no longer holds', async () => {
    const o = open()
    const seq = await o.begin()
    const entity = workbench.entities[0]
    const removed: Model = {
      ...workbench,
      entities: [{ ...entity, components: entity.components.filter((c) => c.id !== C1) }],
    }
    expect((await o.input.submit(storeInputs().replaceModel(removed))).ok).toBe(true)
    expect((await o.result(seq, { result: { prompt: 'dog' } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: `The component ${C1} is not in the model.` })
    expect(o.part().fault).toBeNull()
  })

  it('fails the task for a result of a component whose type has no script', async () => {
    const o = open()
    const seq = await o.begin()
    const version = o.library.add({ scripts: scriptsOf({}).slice(1), digests: {}, digest: 'd2' })
    expect((await o.input.submit({ type: UPDATE_RELOAD, payload: { version, digest: 'd2' } })).ok).toBe(true)
    expect((await o.result(seq, { result: { prompt: 'dog' } })).ok).toBe(true)
    expect(o.own(PROMPT)).toBe('cat')
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: `The component type ${GEN} has no script.` })
  })

  it('fails the task for a write through a reference that is not valid, also with invalidReference refuse', async () => {
    const o = open({ invalidReference: 'refuse', withTarget: false })
    const seq = await o.begin()
    expect((await o.result(seq, { result: { through: { target: { image: H2 } } } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed' })
    expect(o.tasks()[C1].error).toContain('The reference "target" is not valid')
    expect(o.part().fault).toBeNull()
  })

  it('refuses a result that is not an object and keeps the entry working', async () => {
    const o = open()
    const seq = await o.begin()
    expect(await o.result(seq, { result: [1] })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(o.tasks()[C1].status).toBe('working')
  })
})

describe('a task result with an error, and a held fault', () => {
  it('makes the entry failed with the error and writes nothing', async () => {
    const o = open()
    const seq = await o.begin()
    expect((await o.result(seq, { error: 'The service answered 500.', result: { image: H2 } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The service answered 500.' })
    expect(o.own(IMAGE)).toBe(H1)
    expect(o.part().writes).toEqual([])
  })

  it('applies no write while a fault of a different script is held, and keeps the fault', async () => {
    const o = open({
      generator: { generate: asTask(() => Promise.resolve(undefined)) },
      plain: {
        changed: (props) => {
          if (props.title === 'boom') {
            throw new Error('boom')
          }
          return undefined
        },
      },
    })
    const seq = await o.begin()
    await o.input.submit(storeInputs().setField({ component: C2, field: TITLE, value: 'boom' }))
    const fault = o.part().fault
    expect(fault?.script).toBe('Plain')
    expect((await o.result(seq, { result: { image: H2 } })).ok).toBe(true)
    expect(o.own(IMAGE)).toBe(H1)
    expect(o.tasks()[C1]).toMatchObject({
      status: 'failed',
      error: 'A fault of the script Plain holds the construct.',
    })
    expect(o.part().fault).toBe(fault)
  })
})

describe('a result of a task that is not working', () => {
  it('refuses a result with a different seq', async () => {
    const o = open()
    const seq = await o.begin()
    const length = o.hub.record().length
    expect(await o.result(seq + 1, { result: { image: H2 } })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(o.hub.record()).toHaveLength(length)
  })

  it('refuses a result after a stop and writes nothing', async () => {
    const o = open()
    const seq = await o.begin()
    await o.input.submit({ type: 'tasks/stop', payload: { component: C1 } })
    expect(await o.result(seq, { result: { image: H2 } })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(o.own(IMAGE)).toBe(H1)
  })

  it('refuses a result after the result', async () => {
    const o = open()
    const seq = await o.begin()
    await o.result(seq, { result: { image: H2 } })
    expect(await o.result(seq, { result: { image: H1 } })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(o.own(IMAGE)).toBe(H2)
  })

  it('refuses a payload that is not correct', async () => {
    const o = open()
    await o.begin()
    expect(await o.input.submit({ type: TASKS_RESULT, payload: { component: C1 } })).toMatchObject({ ok: false })
    expect(await o.input.submit({ type: TASKS_RESULT, payload: 5 })).toMatchObject({ ok: false })
  })
})
