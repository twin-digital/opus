import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { StoreWrite, UpdatePart } from './part.js'
import { UPDATE_ID, createUpdateSubsystem, createWritesStore } from './update.js'
import { writeInput } from './write-store.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const C_GENERATOR = 'c_11111111-1111-4111-8111-111111111111'
const C_SPRITE = 'c_22222222-2222-4222-8222-222222222222'

const IMAGE_ITEM = { name: 'image', type: 'bytes', accept: 'image/*' } as const

const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        { id: TARGET, label: 'target', type: 'component', requires: [IMAGE_ITEM] },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C_GENERATOR, type: GENERATOR, enabled: true, fields: { [TARGET]: C_SPRITE } }],
    },
  ],
}

const product: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: {} }],
    },
  ],
}

/**
 * The first tick writes `H1` through the reference, and each later tick writes `H2`.
 */
const generator: LoadedScript = {
  name: 'Generator',
  code: '',
  componentType: GENERATOR,
  props: { target: TARGET, prompt: PROMPT },
  handlers: {
    'time/advance': (_props, { event }) => ({
      through: { target: { image: event.type === 'time/advance' && event.ticks === 1 ? H1 : H2 } },
    }),
    start: (_props, { ref }) => ({ prompt: ref('target')?.image ?? 'none' }),
  },
}

interface Options {
  record?: HubRecord
  targets?: boolean
}

const open = (options: Options = {}) => {
  const bytes = createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } })
  const store = createStore({ model: workbench, byteIndex: 'bytes' })
  const productStore = createStore({ id: 'product', model: product, byteIndex: 'bytes' })
  const update = createUpdateSubsystem({
    store,
    scripts: [generator],
    byteIndex: 'bytes',
    ...(options.targets === false ? {} : { targets: [productStore] }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    bytes,
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(options.record ? { record: options.record } : {}) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const image = () =>
    (hub.read().product as Model).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === C_SPRITE)?.fields[IMAGE]
  const prompt = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[PROMPT]
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  return { hub, input, image, prompt, part, update, productStore }
}

describe('writeInput', () => {
  const recorded: RecordedInput = { seq: 7, source: 'controls', type: 'time/advance', payload: { ms: 50 } }

  it('keeps the source and the seq of the input and gives the type of the store input', () => {
    const store = createStore({ id: 'product', model: product })
    const payload = { component: C_SPRITE, field: IMAGE, value: H1 }
    const made = writeInput(store, recorded, { type: 'set-field', payload, script: 'Generator' })
    expect(made).toEqual({ seq: 7, source: 'controls', ...storeInputs('product').setField(payload) })
  })
})

describe('writeInput for a new asset', () => {
  it('gives the add-asset input of the store', () => {
    const store = createStore({ id: 'product', model: product })
    const recorded: RecordedInput = { type: 'tasks/result', payload: {}, source: 'task-runner', seq: 7 }
    const asset = { id: 'a_11111111-1111-4111-8111-111111111111', components: [] }
    expect(writeInput(store, recorded, { type: 'add-asset', payload: { asset }, script: 'Generator' })).toEqual({
      ...recorded,
      type: 'product/add-asset',
      payload: { asset },
    })
  })
})

describe('review: an input of the target store that update does not handle', () => {
  it('does not apply the writes of an earlier input again', async () => {
    const { hub, input, image } = open()
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    expect(image()).toBe(H1)
    const result = await input.submit(storeInputs('product').removeComponent({ component: C_SPRITE }))
    expect(result.ok).toBe(true)
    expect((hub.read().product as Model).entities[0]?.components).toEqual([])
  })

  it('keeps the behavior of the store with no inputs option', async () => {
    const { hub, input, prompt } = open({ targets: false })
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    const id = (hub.read().store as Model).entities[0]?.components[0]?.id ?? ''
    const result = await input.submit(storeInputs('store').setField({ component: id, field: PROMPT, value: 'edited' }))
    expect(result.ok).toBe(true)
    expect(prompt()).toBe('edited')
  })
})

describe('createWritesStore', () => {
  const wrapped = () => {
    const store = createStore({ model: product, id: 'product' })
    return { store, writes: createWritesStore(store, { owner: 'store', inputs: ['time/advance'] }) }
  }
  const input = { seq: 1, type: 'time/advance', payload: { ms: 1 }, source: 'input' } as unknown as Parameters<
    ModelSubsystem<Model>['apply']
  >[1]

  it.each([
    ['no part update', {}],
    ['a part update that is null', { update: null }],
    ['a part update with no writes', { update: {} }],
  ])('gives the same part for %s', (_name, joined) => {
    const { writes } = wrapped()
    expect(writes.apply(product, input, { read: () => joined })).toBe(product)
  })
})

describe('a write through a reference that two components make in one input', () => {
  const C_SECOND = 'c_33333333-3333-4333-8333-333333333333'
  const reader: LoadedScript = {
    ...generator,
    handlers: {
      start: (_props, { ref }) => ({
        prompt: ref('target')?.image ?? 'none',
        through: { target: { image: H1 } },
      }),
    },
  }

  it('gives the second handler the value that the first handler wrote', async () => {
    const two: Model = {
      ...workbench,
      entities: [
        ...workbench.entities,
        {
          id: 'e_33333333-3333-4333-8333-333333333333',
          enabled: true,
          components: [{ id: C_SECOND, type: GENERATOR, enabled: true, fields: { [TARGET]: C_SPRITE } }],
        },
      ],
    }
    const bytes = createByteIndex({ id: 'bytes', entries: { [H1]: PNG } })
    const store = createStore({ model: two, byteIndex: 'bytes' })
    const productStore = createStore({ id: 'product', model: product, byteIndex: 'bytes' })
    const update = createUpdateSubsystem({ store, scripts: [reader], byteIndex: 'bytes', targets: [productStore] })
    const hub = createHub({
      subsystems: [
        createTime(),
        bytes,
        update,
        createWritesStore(store),
        createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
      ],
      checkpointInterval: 1000,
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    const components = (hub.read().store as Model).entities.flatMap((entity) => entity.components)
    expect(components.map((component) => component.fields[PROMPT])).toEqual(['none', H1])
  })
})

describe('the writes of one input as one input', () => {
  const COUNTER = 'ct_44444444-4444-4444-8444-444444444444'
  const X = 'fld_44444444-4444-4444-8444-444444444441'
  const Y = 'fld_44444444-4444-4444-8444-444444444442'
  const Z = 'fld_44444444-4444-4444-8444-444444444443'
  const C_COUNTER = 'c_44444444-4444-4444-8444-444444444444'
  const counters: Model = {
    assets: [],
    definitions: [
      {
        id: COUNTER,
        label: 'Counter',
        fields: [
          { id: X, label: 'x', type: 'number' },
          { id: Y, label: 'y', type: 'number' },
          { id: Z, label: 'z', type: 'number' },
        ],
      },
    ],
    entities: [
      {
        id: 'e_44444444-4444-4444-8444-444444444444',
        enabled: true,
        components: [{ id: C_COUNTER, type: COUNTER, enabled: true, fields: {} }],
      },
    ],
  }

  const spyOn = (store: ModelSubsystem<Model>) => {
    const given: RecordedInput[] = []
    const spy: ModelSubsystem<Model> = {
      ...store,
      apply: (part, input, context) => {
        given.push(input)
        return store.apply(part, input, context)
      },
    }
    return { spy, given }
  }

  const tick = async (result: Record<string, number> | undefined) => {
    const store = createStore({ model: counters })
    const { spy, given } = spyOn(store)
    const counter: LoadedScript = {
      name: 'Counter',
      code: '',
      componentType: COUNTER,
      props: { x: X, y: Y, z: Z },
      handlers: { 'time/advance': () => result },
    }
    const update = createUpdateSubsystem({ store, scripts: [counter] })
    const hub = createHub({ subsystems: [createTime(), update, createWritesStore(spy)], checkpointInterval: 1000 })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'update/start' })
    await input.submit(timeInputs.advance(50))
    return given
  }

  /**
   * Applies one input to a wrapped store whose part `update` holds `writes`.
   */
  const applyWrites = (spy: ModelSubsystem<Model>, writes: readonly StoreWrite[]) =>
    createWritesStore(spy, { inputs: ['time/advance'] }).apply(
      counters,
      { seq: 3, source: 'input', type: 'time/advance', payload: { ms: 50 } },
      { read: () => ({ update: { writes } }) },
    )

  it('gives the store one write-fields input with the three writes of a tick', async () => {
    const given = await tick({ x: 1, y: 2, z: 3 })
    expect(given.map(({ type, payload }) => ({ type, payload }))).toStrictEqual([
      {
        type: 'store/write-fields',
        payload: {
          writes: [
            { type: 'set-field', payload: { component: C_COUNTER, field: X, value: 1 } },
            { type: 'set-field', payload: { component: C_COUNTER, field: Y, value: 2 } },
            { type: 'set-field', payload: { component: C_COUNTER, field: Z, value: 3 } },
          ],
        },
      },
    ])
  })

  it('gives the store no input for a tick with no write', async () => {
    expect(await tick(undefined)).toEqual([])
  })

  it('gives a store with no write-fields input one input for each write', () => {
    const store = createStore({ model: counters })
    const { spy, given } = spyOn({ ...store, inputs: store.inputs.filter((type) => type !== 'store/write-fields') })
    const set = { component: C_COUNTER, field: X, value: 1 }
    const clear = { component: C_COUNTER, field: X }
    applyWrites(spy, [
      { type: 'set-field', payload: set, script: 'Counter' },
      { type: 'clear-field', payload: clear, script: 'Counter' },
    ])
    expect(given).toStrictEqual([
      { seq: 3, source: 'input', ...storeInputs('store').setField(set) },
      { seq: 3, source: 'input', ...storeInputs('store').clearField(clear) },
    ])
  })

  it('keeps the order of an add-asset write between two field writes', () => {
    const { spy, given } = spyOn(createStore({ model: counters }))
    const asset = { id: 'a_44444444-4444-4444-8444-444444444444', components: [] }
    const before = { component: C_COUNTER, field: X, value: 1 }
    const after = { component: C_COUNTER, field: Y, value: 2 }
    applyWrites(spy, [
      { type: 'set-field', payload: before, script: 'Counter' },
      { type: 'add-asset', payload: { asset }, script: 'Counter' },
      { type: 'set-field', payload: after, script: 'Counter' },
    ])
    expect(given).toStrictEqual([
      {
        seq: 3,
        source: 'input',
        ...storeInputs('store').writeFields({ writes: [{ type: 'set-field', payload: before }] }),
      },
      { seq: 3, source: 'input', ...storeInputs('store').addAsset(asset) },
      {
        seq: 3,
        source: 'input',
        ...storeInputs('store').writeFields({ writes: [{ type: 'set-field', payload: after }] }),
      },
    ])
  })

  it('gives the write-fields input no script key and no store key', () => {
    const { spy, given } = spyOn(createStore({ model: counters }))
    const payload = { component: C_COUNTER, field: X, value: 1 }
    applyWrites(spy, [{ type: 'set-field', payload, script: 'Counter', store: 'store' }])
    expect(given).toStrictEqual([
      {
        seq: 3,
        source: 'input',
        ...storeInputs('store').writeFields({ writes: [{ type: 'set-field', payload }] }),
      },
    ])
  })

  it('An add-asset write before field writes', () => {
    const { spy, given } = spyOn(createStore({ model: counters }))
    const asset = {
      id: 'a_44444444-4444-4444-8444-444444444444',
      components: [{ id: 'c_55555555-5555-4555-8555-555555555555', type: COUNTER, enabled: true, fields: {} }],
    }
    const first = { component: 'c_55555555-5555-4555-8555-555555555555', field: X, value: 1 }
    const second = { component: 'c_55555555-5555-4555-8555-555555555555', field: Y, value: 2 }
    applyWrites(spy, [
      { type: 'add-asset', payload: { asset }, script: 'Counter' },
      { type: 'set-field', payload: first, script: 'Counter' },
      { type: 'set-field', payload: second, script: 'Counter' },
    ])
    expect(given).toStrictEqual([
      { seq: 3, source: 'input', ...storeInputs('store').addAsset(asset) },
      {
        seq: 3,
        source: 'input',
        ...storeInputs('store').writeFields({
          writes: [
            { type: 'set-field', payload: first },
            { type: 'set-field', payload: second },
          ],
        }),
      },
    ])
  })
})
