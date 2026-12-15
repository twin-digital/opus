import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { UpdatePart } from './part.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdateSubsystem, createWritesStore } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PICTURE = 'ct_22222222-2222-4222-8222-222222222222'
const UNKNOWN = 'ct_99999999-9999-4999-8999-999999999999'
const OUTPUTS = 'fld_11111111-1111-4111-8111-111111111111'
const PICKED = 'fld_22222222-2222-4222-8222-222222222222'
const TARGET = 'fld_33333333-3333-4333-8333-333333333333'
const BYTES = 'fld_44444444-4444-4444-8444-444444444444'
const FRAMES = 'fld_55555555-5555-4555-8555-555555555555'

const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const OWN_ASSET = 'a_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OWN_ASSET_COMPONENT = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PRODUCT_ENTITY = 'e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const PRODUCT_COMPONENT = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const PRODUCT_ASSET = 'a_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const PRODUCT_ASSET_COMPONENT = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'

const A1 = 'a_00000000-0000-4000-8000-000000000001'
const A2 = 'a_00000000-0000-4000-8000-000000000002'
const K1 = 'c_00000000-0000-4000-8000-000000000001'
const K2 = 'c_00000000-0000-4000-8000-000000000002'

const pictureType = {
  id: PICTURE,
  label: 'Picture',
  fields: [
    { id: BYTES, label: 'bytes', type: 'bytes' as const, accept: ['image/*'] },
    { id: FRAMES, label: 'frames', type: 'image-list' as const },
  ],
}

const picture = (id: string) => ({ id, type: PICTURE, enabled: true, fields: {} })

const workbench: Model = {
  assets: [{ id: OWN_ASSET, enabled: true, components: [picture(OWN_ASSET_COMPONENT)] }],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: OUTPUTS, label: 'outputs', type: 'asset-list' },
        { id: PICKED, label: 'picked', type: 'asset' },
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'bytes', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
    pictureType,
  ],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: GEN, enabled: true, fields: {} }] }],
}

const product: Model = {
  assets: [{ id: PRODUCT_ASSET, enabled: true, components: [picture(PRODUCT_ASSET_COMPONENT)] }],
  definitions: [pictureType],
  entities: [{ id: PRODUCT_ENTITY, enabled: true, components: [picture(PRODUCT_COMPONENT)] }],
}

const item = (id: string, component: string, more: Record<string, unknown> = {}) => ({
  id,
  components: [{ id: component, type: PICTURE, fields: { [BYTES]: H } }],
  ...more,
})

const open = (options: { withTarget?: boolean } = {}) => {
  const ran: string[] = []
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { outputs: OUTPUTS, picked: PICKED, target: TARGET },
      handlers: { generate: asTask(() => Promise.resolve(undefined)) },
    },
    {
      name: 'Picture',
      code: '',
      componentType: PICTURE,
      props: { bytes: BYTES },
      handlers: {
        start: () => void ran.push('start'),
        changed: () => void ran.push('changed'),
        'time/advance': () => void ran.push('advance'),
      },
    },
  ]
  const store = createStore({ model: workbench, byteIndex: 'bytes' })
  const productStore = createStore({ id: 'product', model: product, byteIndex: 'bytes' })
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
    ...(options.withTarget === false ? {} : { targets: [productStore] }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H]: PNG } }),
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const entry = () => (hub.read()[TASKS_ID] as TasksPart)[C1]
  const own = () => hub.read().store as Model
  const target = () => hub.read().product as Model
  const finish = async (result: unknown) => {
    await input.submit({ type: UPDATE_START })
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const seq = sent.ok ? sent.seq : -1
    const done = await input.submit({ type: TASKS_RESULT, payload: { component: C1, seq, result } })
    expect(done).toMatchObject({ ok: true })
  }
  return { hub, input, part, entry, own, target, finish, ran }
}

const fieldsOf = (model: Model, component: string) =>
  [...model.entities, ...model.assets].flatMap((owner) => owner.components).find((c) => c.id === component)?.fields

const expectNoWrite = (o: ReturnType<typeof open>, error: string) => {
  expect(o.entry()).toMatchObject({ status: 'failed', error })
  expect(o.own()).toEqual(workbench)
  expect(o.target()).toEqual(product)
  expect(o.part().writes).toEqual([])
}

describe('the new assets of a task result', () => {
  it('applies the new assets first, so the own props and through can name them', async () => {
    const o = open()
    await o.finish({
      through: { target: { bytes: H } },
      target: K2,
      picked: A1,
      outputs: [A1],
      newAssets: [item(A1, K1), { id: A2, product: true, components: [{ id: K2, type: PICTURE, fields: {} }] }],
    })
    expect(o.entry()).toMatchObject({ status: 'idle', error: null })
    expect(o.own().assets.map((asset) => asset.id)).toEqual([OWN_ASSET, A1])
    expect(o.target().assets.map((asset) => asset.id)).toEqual([PRODUCT_ASSET, A2])
    expect(fieldsOf(o.own(), C1)).toEqual({ [OUTPUTS]: [A1], [PICKED]: A1, [TARGET]: K2 })
    expect(fieldsOf(o.target(), K2)).toEqual({ [BYTES]: H })
    expect(o.part().writes.map((write) => write.type)).toEqual([
      'add-asset',
      'add-asset',
      'set-field',
      'set-field',
      'set-field',
      'set-field',
    ])
  })

  it('puts a candidate into the own model, enabled, with an add-asset write', async () => {
    const o = open()
    await o.finish({ newAssets: [item(A1, K1)] })
    expect(o.own().assets.at(-1)).toEqual({
      id: A1,
      enabled: true,
      components: [{ id: K1, type: PICTURE, enabled: true, fields: { [BYTES]: H } }],
    })
    expect(o.target()).toEqual(product)
    expect(o.part().writes).toEqual([{ type: 'add-asset', payload: { asset: item(A1, K1) }, script: 'Generator' }])
  })

  it('puts an asset with product: true into the product, and the write has the store', async () => {
    const o = open()
    await o.finish({ newAssets: [item(A1, K1, { product: true, enabled: false })] })
    expect(o.own()).toEqual(workbench)
    expect(o.target().assets.at(-1)).toMatchObject({ id: A1, enabled: false })
    expect(o.part().writes).toEqual([
      {
        type: 'add-asset',
        payload: { asset: item(A1, K1, { enabled: false }) },
        script: 'Generator',
        store: 'product',
      },
    ])
  })

  it('copies a list value', async () => {
    const o = open()
    const frames = [{ image: H, notes: {} }]
    await o.finish({ newAssets: [{ id: A1, components: [{ id: K1, type: PICTURE, fields: { [FRAMES]: frames } }] }] })
    frames.push({ image: H, notes: {} })
    expect(fieldsOf(o.own(), K1)).toEqual({ [FRAMES]: [{ image: H, notes: {} }] })
    const [write] = o.part().writes
    expect(write.type === 'add-asset' && write.payload.asset.components[0].fields[FRAMES]).toEqual([
      { image: H, notes: {} },
    ])
  })

  it('sends no event for a new component', async () => {
    const o = open()
    await o.finish({ newAssets: [item(A1, K1), item(A2, K2, { product: true })] })
    expect(o.own().assets).toHaveLength(2)
    expect(o.target().assets).toHaveLength(2)
    expect(o.ran).toEqual([])
    await o.input.submit(timeInputs.advance(50))
    expect(o.ran).toEqual([])
  })
})

const NOT_ASSET = (index: number) =>
  `The item ${String(index)} of "newAssets" is not an asset: it needs a string "id" and a list "components".`
const NOT_COMPONENT = (index: number, asset: string) =>
  `The component ${String(index)} of the new asset ${asset} needs a string "id", a string "type", and an object "fields".`
const TAKEN = (id: string) => `The ID ${id} of a new asset or component is already in use.`
const NO_PRODUCT = (id: string) =>
  `The new asset ${id} cannot go into the product: only a task of a workbench with a product can do this.`

const component = { id: K1, type: PICTURE, fields: {} }

const taken: [string, string][] = [
  ['an entity of the own model', E1],
  ['a component of an entity of the own model', C1],
  ['an asset of the own model', OWN_ASSET],
  ['a component of an asset of the own model', OWN_ASSET_COMPONENT],
  ['an entity of the target', PRODUCT_ENTITY],
  ['a component of an entity of the target', PRODUCT_COMPONENT],
  ['an asset of the target', PRODUCT_ASSET],
  ['a component of an asset of the target', PRODUCT_ASSET_COMPONENT],
]

describe('the refusals of a new asset', () => {
  it.each([
    ['an object', {}],
    ['a string', 'x'],
    ['null', null],
  ])('refuses newAssets that is %s', async (_name, newAssets) => {
    const o = open()
    await o.finish({ newAssets })
    expectNoWrite(o, 'The value of "newAssets" is not a list.')
  })

  it.each([
    ['null', null],
    ['a list', []],
    ['an item with no components', { id: A2 }],
    ['an item with no string id', { id: 5, components: [] }],
    ['an item with a product that is not a boolean', { id: A2, product: 'yes', components: [] }],
    ['an item with an enabled that is not a boolean', { id: A2, enabled: 1, components: [] }],
  ])('refuses the item %s', async (_name, bad) => {
    const o = open()
    await o.finish({ newAssets: [item(A1, K1), bad] })
    expectNoWrite(o, NOT_ASSET(1))
  })

  it.each([
    ['null', null],
    ['with no id', { type: PICTURE, fields: {} }],
    ['with no type', { id: K1, fields: {} }],
    ['with no fields', { id: K1, type: PICTURE }],
    ['with a list as fields', { ...component, fields: [] }],
    ['with an enabled that is not a boolean', { ...component, enabled: 'no' }],
  ])('refuses the component %s', async (_name, bad) => {
    const o = open()
    await o.finish({ newAssets: [{ id: A1, components: [bad] }] })
    expectNoWrite(o, NOT_COMPONENT(0, A1))
  })

  it.each(taken)('refuses the ID of %s for a new asset', async (_name, id) => {
    const o = open()
    await o.finish({ newAssets: [item(id, K1)] })
    expectNoWrite(o, TAKEN(id))
  })

  it.each(taken)('refuses the ID of %s for a new component', async (_name, id) => {
    const o = open()
    await o.finish({ newAssets: [item(A1, id, { product: true })] })
    expectNoWrite(o, TAKEN(id))
  })

  it.each([
    ['the asset of an earlier item', [item(A1, K1), item(A1, K2)], A1],
    ['the component of an earlier item', [item(A1, K1), item(A2, K1, { product: true })], K1],
    ['the component of an earlier item as an asset ID', [item(A1, K1), item(K1, K2)], K1],
    ['an earlier component of the same item', [{ id: A1, components: [component, component] }], K1],
  ])('refuses the ID of %s', async (_name, newAssets, id) => {
    const o = open()
    await o.finish({ newAssets })
    expectNoWrite(o, TAKEN(id))
  })

  // A workbench with no product and a product construct have no target store.
  it('refuses product: true with no target store', async () => {
    const o = open({ withTarget: false })
    await o.finish({ newAssets: [item(A1, K1), item(A2, K2, { product: true })] })
    expect(o.entry()).toMatchObject({ status: 'failed', error: NO_PRODUCT(A2) })
    expect(o.own()).toEqual(workbench)
    expect(o.part().writes).toEqual([])
  })

  it('applies no write when the store refuses the second asset', async () => {
    const o = open()
    await o.finish({
      newAssets: [item(A1, K1), { id: A2, product: true, components: [{ id: K2, type: UNKNOWN, fields: {} }] }],
      outputs: [A1],
      through: { target: { bytes: H } },
    })
    expect(o.entry().error).toContain(UNKNOWN)
    expectNoWrite(o, o.entry().error ?? '')
  })
})
