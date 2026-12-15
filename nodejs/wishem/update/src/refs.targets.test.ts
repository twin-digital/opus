import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdateSubsystem, createWritesStore } from './update.js'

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

describe('a target in a different store', () => {
  it('gives the props of the component of the target to ref', async () => {
    const { input, prompt } = open()
    await input.submit(storeInputs('product').setField({ component: C_SPRITE, field: IMAGE, value: H2 }))
    await input.submit({ type: 'update/start' })
    expect(prompt()).toBe(H2)
  })

  it('sends the write through the reference to the store of the target', async () => {
    const { hub, input, image, part } = open()
    await input.submit({ type: 'update/start' })
    const store = hub.read().store
    await input.submit(timeInputs.advance(50))
    expect(image()).toBe(H1)
    expect(part().writes).toEqual([
      {
        type: 'set-field',
        payload: { component: C_SPRITE, field: IMAGE, value: H1 },
        script: 'Generator',
        store: 'product',
      },
    ])
    expect(hub.read().store).toEqual(store)
  })
})

describe('no target store', () => {
  it('gives ref no value, and a write through the reference is a fault', async () => {
    const { input, image, prompt, part } = open({ targets: false })
    await input.submit({ type: 'update/start' })
    expect(prompt()).toBe('none')
    await input.submit(timeInputs.advance(50))
    expect(part().fault).toMatchObject({
      reference: 'target',
      message: `The reference "target" is not valid: no component has the ID ${C_SPRITE}.`,
    })
    expect(image()).toBeUndefined()
  })
})

describe('the wrapped stores', () => {
  const write = (store: string | undefined, value: string): UpdatePart['writes'][number] => ({
    type: 'set-field',
    payload:
      store === 'product' ?
        { component: C_SPRITE, field: IMAGE, value }
      : { component: C_GENERATOR, field: PROMPT, value },
    script: 'Stand-in',
    ...(store === undefined ? {} : { store }),
  })

  const standIn = (writes: UpdatePart['writes']): ModelSubsystem => ({
    id: UPDATE_ID,
    inputs: ['stand-in/write'],
    initial: {},
    apply: () => ({ writes }),
  })

  it('does not apply a write into a different store in the wrapped store of the own store', async () => {
    const leak: UpdatePart['writes'][number] = {
      type: 'set-field',
      payload: { component: C_GENERATOR, field: PROMPT, value: 'leak' },
      script: 'Stand-in',
      store: 'product',
    }
    const hub = createHub({
      subsystems: [
        standIn([leak]),
        createWritesStore(createStore({ model: workbench }), { inputs: ['stand-in/write'] }),
      ],
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    const before = hub.read().store
    await input.submit({ type: 'stand-in/write' })
    expect(hub.read().store).toEqual(before)
  })

  it('gives the write of each store to its own wrapped store', async () => {
    const stub = standIn([write('product', H1), write(undefined, 'x')])
    const hub = createHub({
      subsystems: [
        stub,
        createWritesStore(createStore({ model: workbench }), { inputs: stub.inputs }),
        createWritesStore(createStore({ id: 'product', model: product }), { owner: 'store', inputs: stub.inputs }),
      ],
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: 'stand-in/write' })
    expect((hub.read().product as Model).entities[0]?.components[0]?.fields[IMAGE]).toBe(H1)
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields[PROMPT]).toBe('x')
  })

  it('declares the input types of the store and of the option inputs, each one time', () => {
    const { update, productStore } = open()
    const wrapped = createWritesStore(productStore, { owner: 'store', inputs: update.inputs })
    expect(new Set(wrapped.inputs).size).toBe(wrapped.inputs.length)
    for (const type of [...productStore.inputs, ...update.inputs]) {
      expect(wrapped.inputs).toContain(type)
    }
  })

  it('gives an input of the store that makes a write into the product to the wrapped store of the product', async () => {
    const { input, image, prompt } = open()
    await input.submit({ type: 'update/start' })
    await input.submit(storeInputs('store').setField({ component: C_GENERATOR, field: PROMPT, value: 'x' }))
    expect(prompt()).toBe('x')
    await input.submit(timeInputs.advance(50))
    expect(image()).toBe(H1)
  })
})

describe('a rewind that restores a write through a reference', () => {
  const run = async () => {
    const first = open()
    await first.input.submit({ type: 'update/start' })
    await first.input.submit(timeInputs.advance(50))
    await first.input.submit(timeInputs.advance(50))
    return first
  }

  it('gives H1 in the part product after a rewind to the state after the write of H1', async () => {
    const first = await run()
    expect(first.image()).toBe(H2)
    await first.input.submit(hubInputs.rewind(2))
    expect(first.image()).toBe(H1)
  })

  it('gives equal parts store, product, and update in a replay in a new hub', async () => {
    const first = await run()
    const second = open({ record: { start: first.hub.recordStart(), inputs: first.hub.record() } })
    expect(second.image()).toBe(H2)
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(second.hub.read().product).toEqual(first.hub.read().product)
    expect(second.hub.read()[UPDATE_ID]).toEqual(first.hub.read()[UPDATE_ID])
  })
})
