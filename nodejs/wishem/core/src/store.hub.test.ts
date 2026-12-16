import { createChannelPair, createHub, hubInputs, LINK_PROTOCOL_VERSION, serveLink } from '@thrashplay/wishem-hub'
import type { HubRecord } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import type { FieldValue, Model } from './model.js'
import { byteIndexInputs, createByteIndex } from './byte-index.js'
import { createStore, storeInputs } from './store.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const ENT2 = 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
const C2 = 'c_8b2f5c3e-0d4a-4f69-8c71-2e3d4f5a6b7c'

const model: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }],
  entities: [
    { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }] },
  ],
}

const start = (options: { id?: string } = {}) => {
  const hub = createHub({ subsystems: [createStore({ ...options, model })] })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  return { hub, form }
}

describe('a store in a hub', () => {
  it('puts the model of the store in the joined state under the key store', () => {
    const { hub } = start()
    const part = hub.read().store as Model
    expect(part.definitions[0]?.label).toBe('AppBar')
    expect(part.entities[0]?.id).toBe(ENT)
    expect(part.assets).toEqual([])
  })

  it('puts a store with a different ID under that ID and applies only its input types', async () => {
    const { hub, form } = start({ id: 'product' })
    const own = await form.submit(storeInputs('product').setField({ component: C1, field: FLD, value: 'Product' }))
    const other = await form.submit(storeInputs().setField({ component: C1, field: FLD, value: 'Other' }))
    expect(own).toEqual({ ok: true, seq: 1 })
    expect(other).toMatchObject({ ok: false, reason: 'unknown-type' })
    expect(hub.read()).toHaveProperty('product')
    expect(hub.read()).not.toHaveProperty('store')
  })

  it('refuses a payload with no entity and keeps the part and the record', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit({ type: 'store/add-entity', payload: {} })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.ok ? [] : result.problems.length).toBeGreaterThan(0)
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toEqual([])
  })

  it('refuses a model with two component types that have one ID and keeps the model', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const duplicate = { definitions: [...model.definitions, ...model.definitions], entities: [] }
    const result = await form.submit({ type: 'store/replace-model', payload: { model: duplicate } })
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : (result.problems[0]?.message ?? '')).toContain(CT)
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })

  it('keeps the same part object after a refused remove-entity', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit({ type: 'store/remove-entity', payload: { entity: 7 } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.read().store).toBe(before)
  })

  it('keeps the same part object after a refused set-field', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit({ type: 'store/set-field', payload: { component: C1 } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.read().store).toBe(before)
  })

  it('keeps the same part object after an input that changes nothing', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit(storeInputs().replaceModel(model))
    expect(result).toEqual({ ok: true, seq: 1 })
    expect(hub.read().store).toBe(before)
  })

  it('keeps the earlier part and the unchanged entity after a change', async () => {
    const second = { id: ENT2, enabled: true, components: [] }
    const hub = createHub({
      subsystems: [createStore({ model: { ...model, entities: [...model.entities, second] } })],
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    const before = hub.read().store as Model
    await form.submit(storeInputs().setField({ component: C1, field: FLD, value: 'New' }))
    const after = hub.read().store as Model
    expect(before.entities[0]?.components[0]?.fields[FLD]).toBe('Wishem')
    expect(after.entities[0]?.components[0]?.fields[FLD]).toBe('New')
    expect(after.entities[1]).toBe(before.entities[1])
  })
})

describe('a store with the five field types in a hub', () => {
  const F = ['string', 'number', 'boolean', 'reference', 'reference-list'].map((type, i) => ({
    id: `fld_0000000${i}-0000-4000-8000-000000000000`,
    label: type,
    type,
  }))
  const typed = {
    definitions: [{ id: CT, label: 'Item', fields: F }],
    entities: [
      {
        id: ENT,
        enabled: true,
        components: [
          {
            id: C1,
            type: CT,
            enabled: true,
            fields: { [F[0].id]: 'x', [F[1].id]: 3, [F[2].id]: false, [F[3].id]: ENT2, [F[4].id]: [ENT2] },
          },
        ],
      },
      { id: ENT2, enabled: true, components: [] },
    ],
  }
  const startTyped = () => {
    const hub = createHub({ subsystems: [createStore({ model: typed })] })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }

  it.each([
    ['string', 0, 'x'],
    ['number', 1, 3],
    ['boolean', 2, false],
    ['reference', 3, ENT2],
    ['reference-list', 4, [ENT2]],
  ])('accepts and records the same value of a %s field and keeps the part', async (_type, index, value) => {
    const { hub, form } = startTyped()
    const before = hub.read().store
    const result = await form.submit(storeInputs().setField({ component: C1, field: F[index].id, value }))
    expect(result).toEqual({ ok: true, seq: 1 })
    expect(hub.record()).toHaveLength(1)
    expect(hub.read().store).toBe(before)
  })

  it('keeps the same part object for an equal list in a new object', async () => {
    const { hub, form } = startTyped()
    const before = hub.read().store
    const result = await form.submit(storeInputs().setField({ component: C1, field: F[4].id, value: [...[ENT2]] }))
    expect(result.ok).toBe(true)
    expect(hub.read().store).toBe(before)
  })

  it('gives a new part for the same IDs in a new order', async () => {
    const hub = createHub({
      subsystems: [
        createStore({
          model: {
            ...typed,
            entities: [
              {
                id: ENT,
                enabled: true,
                components: [{ id: C1, type: CT, enabled: true, fields: { [F[4].id]: [ENT2, ENT] } }],
              },
              { id: ENT2, enabled: true, components: [] },
            ],
          },
        }),
      ],
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    const before = hub.read().store
    await form.submit(storeInputs().setField({ component: C1, field: F[4].id, value: [ENT, ENT2] }))
    expect(hub.read().store).not.toBe(before)
    expect(JSON.stringify(hub.read().store)).toContain(`"${F[4].id}":["${ENT}","${ENT2}"]`)
  })

  it('refuses the removal of an entity that another entity refers to and keeps the part', async () => {
    const { hub, form } = startTyped()
    const before = hub.read().store
    const result = await form.submit(storeInputs().removeEntity(ENT2))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })
})

describe('clear-field in a hub', () => {
  it('refuses an input with no field, keeps the part, and gives no record', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit({ type: 'store/clear-field', payload: { component: C1 } })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })

  it('records a clear, and a rewind restores the value', async () => {
    const { hub, form } = start()
    const result = await form.submit(storeInputs().clearField({ component: C1, field: FLD }))
    expect(result).toEqual({ ok: true, seq: 1 })
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields).toEqual({})
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields[FLD]).toBe('Wishem')
  })
})

describe('add-reference in a hub', () => {
  const listModel: Model = {
    assets: [],
    definitions: [{ id: CT, label: 'Deck', fields: [{ id: FLD, label: 'cards', type: 'reference-list' }] }],
    entities: [
      { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: {} }] },
      { id: ENT2, enabled: true, components: [] },
    ],
  }
  const startList = () => {
    const hub = createHub({ subsystems: [createStore({ model: listModel })] })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }

  it('records an accepted add-reference and no refused one', async () => {
    const { hub, form } = startList()
    const payload = { component: C1, field: FLD, reference: ENT2 }
    const accepted = await form.submit(storeInputs().addReference(payload))
    const refused = await form.submit(
      storeInputs().addReference({ ...payload, reference: 'e_00000000-0000-4000-8000-000000000000' }),
    )
    expect(accepted).toEqual({ ok: true, seq: 1 })
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toHaveLength(1)
    expect(hub.record()[0]?.type).toBe('store/add-reference')
    expect((hub.read().store as Model).entities[0]?.components[0]?.fields[FLD]).toEqual([ENT2])
  })
})

describe('add-entity with an index in a hub', () => {
  const ids = (hub: { read: () => Record<string, unknown> }) => (hub.read().store as Model).entities.map((e) => e.id)

  it('refuses a bad index with the reason invalid and keeps the record', async () => {
    const { hub, form } = start()
    const before = hub.read().store
    const result = await form.submit({
      type: 'store/add-entity',
      payload: { entity: { id: ENT2, components: [] }, index: 5 },
    })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toEqual([])
    expect(ids(hub)).toEqual([ENT])
  })

  it('removes an entity that was added at the index 0 with a rewind', async () => {
    const { hub, form } = start()
    expect(await form.submit(storeInputs().addEntity({ id: ENT2, components: [] }, 0))).toEqual({ ok: true, seq: 1 })
    expect(ids(hub)).toEqual([ENT2, ENT])
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect(ids(hub)).toEqual([ENT])
  })
})

describe('the record of a hub', () => {
  it('gives the same model in a second hub that gets the inputs in order', async () => {
    const first = start()
    const inputs = storeInputs()
    await first.form.submit(inputs.addEntity({ id: ENT2, components: [{ id: C2, type: CT, fields: {} }] }))
    await first.form.submit(inputs.setField({ component: C2, field: FLD, value: 'Second' }))
    await first.form.submit(inputs.removeEntity(ENT))
    await first.form.submit(inputs.removeEntity(ENT))

    const second = start()
    for (const recorded of first.hub.record()) {
      await second.form.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(first.hub.record()).toHaveLength(3)
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect((second.hub.read().store as Model).entities.map((entity) => entity.id)).toEqual([ENT2])
  })
})

describe('the example of the README', () => {
  it('sets a field and refuses the removal of an entity that does not exist', async () => {
    const hub = createHub({ subsystems: [createStore({ model })] })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()

    const result = await form.submit(
      storeInputs().setField({
        component: 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b',
        field: 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62',
        value: 'Wishem workbench',
      }),
    )
    // { ok: true, seq: 1 }

    const refused = await form.submit(storeInputs().removeEntity('e_00000000-0000-4000-8000-000000000000'))
    // { ok: false, reason: 'invalid', problems: [{ message: 'No entity has the ID "e_00000000-0000-4000-8000-000000000000"', path: ['payload', 'entity'] }] }

    expect(result).toEqual({ ok: true, seq: 1 })
    expect(refused).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [
        { message: 'No entity has the ID "e_00000000-0000-4000-8000-000000000000"', path: ['payload', 'entity'] },
      ],
    })
  })
})

describe('the flag inputs in a hub', () => {
  const twoModel: Model = {
    ...model,
    entities: [
      {
        id: ENT,
        enabled: true,
        components: [
          { id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } },
          { id: C2, type: CT, enabled: true, fields: { [FLD]: 'Second' } },
        ],
      },
    ],
  }
  const startTwo = () => {
    const hub = createHub({ subsystems: [createStore({ model: twoModel })] })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const entityOf = (hub: { read: () => Record<string, unknown> }) => (hub.read().store as Model).entities[0]

  it('restores the flag true of an entity with a rewind of set-entity-enabled false', async () => {
    const { hub, form } = startTwo()
    expect(await form.submit(storeInputs().setEntityEnabled({ entity: ENT, enabled: false }))).toEqual({
      ok: true,
      seq: 1,
    })
    expect(entityOf(hub).enabled).toBe(false)
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect(entityOf(hub).enabled).toBe(true)
  })

  it('restores the flag true of a component with a rewind of set-component-enabled false', async () => {
    const { hub, form } = startTwo()
    await form.submit(storeInputs().setComponentEnabled({ component: C2, enabled: false }))
    expect(entityOf(hub).components.map((component) => component.enabled)).toEqual([true, false])
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect(entityOf(hub).components.map((component) => component.enabled)).toEqual([true, true])
  })

  it('records a change of a flag with its source, and a replay of the record gives the same part', async () => {
    const first = startTwo()
    await first.form.submit(storeInputs().setComponentEnabled({ component: C1, enabled: false }))
    await first.form.submit(storeInputs().setEntityEnabled({ entity: ENT, enabled: false }))
    await first.form.submit(storeInputs().setField({ component: C2, field: FLD, value: 'Changed' }))
    const record = first.hub.record()
    expect(record.map((item) => [item.source, item.type])).toEqual([
      ['form', 'store/set-component-enabled'],
      ['form', 'store/set-entity-enabled'],
      ['form', 'store/set-field'],
    ])

    const second = startTwo()
    for (const recorded of record) {
      await second.form.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(second.hub.read().store).toEqual(first.hub.read().store)
  })

  it('refuses a field input of the earlier form and keeps the record', async () => {
    const { hub, form } = startTwo()
    const result = await form.submit({
      type: 'store/set-field',
      payload: { entity: ENT, componentType: CT, field: FLD, value: 'x' },
    })
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(result.ok ? [] : result.problems.map((problem) => problem.path)).toEqual([['payload', 'component']])
    expect(hub.record()).toHaveLength(0)
  })
})

describe('the inputs of the assets in a hub', () => {
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const RING = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const GEM = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const MAP = 'a_7b2a3f4e-5d6c-4e7f-8a0b-1c2d3e4f5a6b'
  const CRING = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CGEM = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CMAP = 'c_1f0e9d8c-7b6a-4f5e-8d4c-3b2a1f0e9d8c'

  const image = (id: string, hash: string) => ({ id, type: IMG, enabled: true, fields: { [BYTES]: hash } })
  const asset = (id: string, component: string, hash: string) => ({
    id,
    enabled: true,
    components: [image(component, hash)],
  })
  const assetModel: Model = {
    definitions: [
      ...model.definitions,
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: model.entities,
    assets: [asset(RING, CRING, H1), asset(GEM, CGEM, H1)],
  }

  /**
   * A checkpoint interval that is larger than the number of inputs. The tests rewind to seq 1, which is not a checkpoint.
   */
  const startAssets = () => {
    const hub = createHub({
      subsystems: [createStore({ model: assetModel })],
      checkpointInterval: 50,
      recordLimit: 100,
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model
  /**
   * One input before the tested input, so that the rewind target (seq 1) is not a checkpoint.
   */
  const fill = (form: ReturnType<typeof startAssets>['form']) =>
    form.submit(storeInputs().setField({ component: CGEM, field: BYTES, value: H2 }))

  it('restores a hash with a rewind of set-field from H1 to H2', async () => {
    const { hub, form } = startAssets()
    await fill(form)
    await form.submit(storeInputs().setField({ component: CRING, field: BYTES, value: H2 }))
    expect(partOf(hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H1)
    expect(partOf(hub).assets[1]?.components[0]?.fields[BYTES]).toBe(H2)
  })

  it('restores a removed asset at its position with its components', async () => {
    const { hub, form } = startAssets()
    await fill(form)
    const before = partOf(hub)
    expect(await form.submit(storeInputs().removeAsset(RING))).toEqual({ ok: true, seq: 2 })
    expect(partOf(hub).assets.map((item) => item.id)).toEqual([GEM])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).assets.map((item) => item.id)).toEqual([RING, GEM])
    expect(partOf(hub).assets[0]).toEqual(before.assets[0])
  })

  it('restores the flag true of an asset with a rewind of set-asset-enabled false', async () => {
    const { hub, form } = startAssets()
    await fill(form)
    await form.submit(storeInputs().setAssetEnabled({ asset: RING, enabled: false }))
    expect(partOf(hub).assets[0]?.enabled).toBe(false)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).assets[0]?.enabled).toBe(true)
  })

  it('restores an added asset to no asset with a rewind of add-asset', async () => {
    const { hub, form } = startAssets()
    await fill(form)
    await form.submit(storeInputs().addAsset({ id: MAP, components: [image(CMAP, H2)] }, 0))
    expect(partOf(hub).assets.map((item) => item.id)).toEqual([MAP, RING, GEM])
    await form.submit(hubInputs.rewind(1))
    expect(partOf(hub).assets.map((item) => item.id)).toEqual([RING, GEM])
  })

  it('gives the same part in a new hub that replays the record', async () => {
    const first = startAssets()
    const inputs = storeInputs()
    await first.form.submit(inputs.addAsset({ id: MAP, components: [image(CMAP, H1)] }))
    await first.form.submit(inputs.setField({ component: CMAP, field: BYTES, value: H2 }))
    await first.form.submit(inputs.setAssetEnabled({ asset: MAP, enabled: false }))
    await first.form.submit(inputs.removeAsset(GEM))
    const record = first.hub.record()
    expect(record.map((item) => item.type)).toEqual([
      'store/add-asset',
      'store/set-field',
      'store/set-asset-enabled',
      'store/remove-asset',
    ])

    const second = startAssets()
    for (const recorded of record) {
      await second.form.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(partOf(second.hub).assets.map((item) => item.id)).toEqual([RING, MAP])
  })

  it('records no refused input of an asset', async () => {
    const { hub, form } = startAssets()
    const result = await form.submit(storeInputs().removeAsset(MAP))
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(hub.record()).toHaveLength(0)
  })
})

describe('a link that carries the assets of a store', () => {
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const RING = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const GEM = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CRING = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CGEM = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const ring = {
    id: RING,
    enabled: true,
    components: [{ id: CRING, type: IMG, enabled: true, fields: { [BYTES]: H1 } }],
  }
  const linkModel: Model = {
    definitions: [
      ...model.definitions,
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: model.entities,
    assets: [ring],
  }

  const settle = async () => {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve()
    }
  }

  const connect = async () => {
    const hub = createHub({ subsystems: [createStore({ model: linkModel })] })
    hub.start()
    const [client, server] = createChannelPair()
    serveLink(hub, server)
    const received: Record<string, unknown>[] = []
    client.onMessage((text) => received.push(JSON.parse(text) as Record<string, unknown>))
    client.send(
      JSON.stringify({
        t: 'hello',
        protocol: LINK_PROTOCOL_VERSION,
        subsystems: [{ id: 'page-controls', kind: 'input' }],
      }),
    )
    await settle()
    return { client, received }
  }

  it('gives the asset in the part store of the welcome message', async () => {
    const { received } = await connect()
    const welcome = received.find((message) => message.t === 'welcome') as { state: { store: Model } }
    expect(welcome.state.store.assets).toEqual([ring])
  })

  it('accepts add-asset from a client and sends a patch of the part store with the new asset', async () => {
    const { client, received } = await connect()
    const gem = { id: GEM, components: [{ id: CGEM, type: IMG, fields: { [BYTES]: H1 } }] }
    client.send(
      JSON.stringify({
        t: 'submit',
        request: 1,
        subsystem: 'page-controls',
        input: storeInputs().addAsset(gem),
      }),
    )
    await settle()
    expect(received.find((message) => message.t === 'result')).toMatchObject({ request: 1, result: { ok: true } })
    const applied = received.find((message) => message.t === 'applied')
    expect(applied?.parts).toEqual({})
    expect(applied?.patches).toEqual({
      store: { p: { assets: { n: 2, s: { '1': expect.objectContaining({ id: GEM, enabled: true }) as unknown } } } },
    })
  })

  it('accepts a change and a removal of an asset from a client', async () => {
    const { client, received } = await connect()
    const send = (request: number, input: unknown) => {
      client.send(JSON.stringify({ t: 'submit', request, subsystem: 'page-controls', input }))
    }
    send(1, storeInputs().setAssetEnabled({ asset: RING, enabled: false }))
    send(2, storeInputs().removeAsset(RING))
    await settle()
    const results = received.filter((message) => message.t === 'result')
    expect(results.map((message) => (message.result as { ok: boolean }).ok)).toEqual([true, true])
    const applied = received.filter((message) => message.t === 'applied')
    expect(applied.map((message) => message.patches)).toEqual([
      { store: { p: { assets: { p: { '0': { s: { enabled: false } } } } } } },
      { store: { p: { assets: { n: 0 } } } },
    ])
  })
})

describe('the inputs of the component types, fields, and components in a hub', () => {
  const COLOR = 'ct_10000000-0000-4000-8000-000000000001'
  const COUNTER = 'ct_10000000-0000-4000-8000-000000000002'
  const FLICKER = 'ct_10000000-0000-4000-8000-000000000003'
  const F_COLOR = 'fld_10000000-0000-4000-8000-000000000001'
  const F_COUNT = 'fld_10000000-0000-4000-8000-000000000002'
  const F_RATE = 'fld_10000000-0000-4000-8000-000000000003'
  const E1 = 'e_10000000-0000-4000-8000-000000000001'
  const K_COLOR = 'c_10000000-0000-4000-8000-000000000001'
  const K_COUNT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  const K_NEW = 'c_10000000-0000-4000-8000-000000000004'

  const sample: Model = {
    assets: [],
    definitions: [
      { id: COLOR, label: 'Color', fields: [{ id: F_COLOR, label: 'color', type: 'string' }] },
      { id: COUNTER, label: 'Counter', fields: [{ id: F_COUNT, label: 'count', type: 'number' }] },
    ],
    entities: [
      {
        id: E1,
        enabled: true,
        components: [
          { id: K_COLOR, type: COLOR, enabled: true, fields: { [F_COLOR]: '#1d4ed8' } },
          { id: K_COUNT, type: COUNTER, enabled: true, fields: { [F_COUNT]: 3 } },
        ],
      },
    ],
  }

  const startSample = () => {
    const hub = createHub({ subsystems: [createStore({ model: sample })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model

  it('restores the field and its value with a rewind of remove-field', async () => {
    const { hub, form } = startSample()
    await form.submit(storeInputs().setField({ component: K_COLOR, field: F_COLOR, value: '#b91c1c' }))
    expect(await form.submit(storeInputs().removeField({ componentType: COLOR, field: F_COLOR }))).toEqual({
      ok: true,
      seq: 2,
    })
    expect(partOf(hub).definitions[0]?.fields).toEqual([])
    expect(partOf(hub).entities[0]?.components[0]?.fields).toEqual({})
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions[0]?.fields.map((field) => field.id)).toEqual([F_COLOR])
    expect(partOf(hub).entities[0]?.components[0]?.fields).toEqual({ [F_COLOR]: '#b91c1c' })
  })

  it('restores the component at its position with a rewind of remove-component', async () => {
    const { hub, form } = startSample()
    await form.submit(storeInputs().setField({ component: K_COUNT, field: F_COUNT, value: 9 }))
    expect(await form.submit(storeInputs().removeComponent({ component: K_COUNT }))).toEqual({ ok: true, seq: 2 })
    expect(partOf(hub).entities[0]?.components.map((component) => component.id)).toEqual([K_COLOR])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).entities[0]?.components.map((component) => component.id)).toEqual([K_COLOR, K_COUNT])
    expect(partOf(hub).entities[0]?.components[1]?.fields).toEqual({ [F_COUNT]: 9 })
  })

  it('records one input of each of the six types with its source, and a replay gives an equal part', async () => {
    const { hub, form } = startSample()
    const inputs = storeInputs()
    const submitted = [
      inputs.addComponentType({
        componentType: { id: FLICKER, label: 'Flicker', fields: [{ id: F_RATE, label: 'rate', type: 'number' }] },
      }),
      inputs.addField({ componentType: COLOR, field: { id: F_RATE, label: 'alpha', type: 'number' } }),
      inputs.addComponent({ entity: E1, component: { id: K_NEW, type: FLICKER, fields: { [F_RATE]: 2 } } }),
      inputs.removeComponent({ component: K_NEW }),
      inputs.removeField({ componentType: COLOR, field: F_COLOR }),
      inputs.removeComponentType({ componentType: FLICKER }),
    ]
    for (const input of submitted) {
      expect(await form.submit(input)).toMatchObject({ ok: true })
    }
    const record = hub.record()
    expect(record.map((entry) => entry.type)).toEqual(submitted.map((input) => input.type))
    expect(record.every((entry) => entry.source === 'form')).toBe(true)

    const replay = createHub({
      subsystems: [createStore({ model: sample })],
      record: { start: { seq: 0, state: { store: sample } }, inputs: record },
    })
    expect(partOf(replay)).toEqual(partOf(hub))
  })

  it('a rewind restores the label of a field', async () => {
    const { hub, form } = startSample()
    expect(
      await form.submit(storeInputs().setFieldLabel({ componentType: COLOR, field: F_COLOR, label: 'tint' })),
    ).toEqual({ ok: true, seq: 1 })
    expect(partOf(hub).definitions[0]?.fields[0]?.label).toBe('tint')
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions[0]?.fields[0]?.label).toBe('color')
  })

  it('a rewind restores the label of a component type', async () => {
    const { hub, form } = startSample()
    await form.submit(storeInputs().setComponentTypeLabel({ componentType: COLOR, label: 'Tint' }))
    await form.submit(storeInputs().setComponentTypeLabel({ componentType: COLOR, label: 'Hue' }))
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions[0]?.label).toBe('Tint')
    expect(await form.submit(hubInputs.rewind(0))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions[0]?.label).toBe('Color')
  })

  it('a replay gives the same part for each label input', async () => {
    const { hub, form } = startSample()
    const inputs = storeInputs()
    const submitted = [
      inputs.setComponentTypeLabel({ componentType: COLOR, label: 'Tint' }),
      inputs.setFieldLabel({ componentType: COLOR, field: F_COLOR, label: 'tint' }),
    ]
    for (const input of submitted) {
      expect(await form.submit(input)).toMatchObject({ ok: true })
    }
    const record = hub.record()
    expect(record.map((entry) => entry.type)).toEqual(submitted.map((input) => input.type))
    expect(record.every((entry) => entry.source === 'form')).toBe(true)
    const replay = createHub({
      subsystems: [createStore({ model: sample })],
      record: { start: { seq: 0, state: { store: sample } }, inputs: record },
    })
    expect(partOf(replay)).toEqual(partOf(hub))
    expect(partOf(replay).definitions[0]).toMatchObject({ label: 'Tint', fields: [{ label: 'tint' }] })
  })

  describe('with an asset', () => {
    const IMAGE = 'ct_10000000-0000-4000-8000-000000000004'
    const F_BYTES = 'fld_10000000-0000-4000-8000-000000000006'
    const A1 = 'a_10000000-0000-4000-8000-000000000001'
    const K_IMAGE = 'c_10000000-0000-4000-8000-000000000005'
    const K_SECOND = 'c_10000000-0000-4000-8000-000000000006'
    const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
    const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
    const withAsset: Model = {
      definitions: [
        ...sample.definitions,
        { id: IMAGE, label: 'Image', fields: [{ id: F_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      entities: sample.entities,
      assets: [
        {
          id: A1,
          enabled: true,
          components: [
            { id: K_IMAGE, type: IMAGE, enabled: true, fields: { [F_BYTES]: H1 } },
            { id: K_SECOND, type: COUNTER, enabled: true, fields: { [F_COUNT]: 4 } },
          ],
        },
      ],
    }

    /**
     * The checkpoint interval is larger than the number of inputs, so the target of a rewind is not a checkpoint.
     */
    const startAsset = async () => {
      const hub = createHub({
        subsystems: [createStore({ model: withAsset })],
        checkpointInterval: 50,
        recordLimit: 100,
      })
      const form = hub.attach({ id: 'form', kind: 'input' })
      hub.start()
      expect(await form.submit(storeInputs().setField({ component: K_IMAGE, field: F_BYTES, value: H2 }))).toEqual({
        ok: true,
        seq: 1,
      })
      return { hub, form }
    }
    const assetOf = (hub: { read: () => Record<string, unknown> }) => partOf(hub).assets[0]

    it('restores the hash with a rewind of remove-field', async () => {
      const { hub, form } = await startAsset()
      expect(await form.submit(storeInputs().removeField({ componentType: IMAGE, field: F_BYTES }))).toEqual({
        ok: true,
        seq: 2,
      })
      expect(assetOf(hub).components[0]?.fields).toEqual({})
      expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
      expect(partOf(hub).definitions[2]?.fields.map((field) => field.id)).toEqual([F_BYTES])
      expect(assetOf(hub).components[0]?.fields).toEqual({ [F_BYTES]: H2 })
    })

    it('restores the component of an asset at its position with a rewind of remove-component', async () => {
      const { hub, form } = await startAsset()
      expect(await form.submit(storeInputs().removeComponent({ component: K_IMAGE }))).toEqual({ ok: true, seq: 2 })
      expect(assetOf(hub).components.map((component) => component.id)).toEqual([K_SECOND])
      expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
      expect(assetOf(hub).components.map((component) => component.id)).toEqual([K_IMAGE, K_SECOND])
      expect(assetOf(hub).components[0]?.fields).toEqual({ [F_BYTES]: H2 })
    })

    it('removes the added component of an asset with a rewind of add-component', async () => {
      const { hub, form } = await startAsset()
      const added = storeInputs().addComponent({
        asset: A1,
        component: { id: K_NEW, type: COUNTER, fields: { [F_COUNT]: 7 } },
      })
      expect(await form.submit(added)).toEqual({ ok: true, seq: 2 })
      expect(assetOf(hub).components.map((component) => component.id)).toEqual([K_IMAGE, K_SECOND, K_NEW])
      expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
      expect(assetOf(hub).components.map((component) => component.id)).toEqual([K_IMAGE, K_SECOND])
      expect(assetOf(hub).components[0]?.fields).toEqual({ [F_BYTES]: H2 })
    })

    it('gives an equal part with a replay of the inputs for the components of an asset', async () => {
      const { hub, form } = await startAsset()
      const inputs = storeInputs()
      const submitted = [
        inputs.addComponent({ asset: A1, component: { id: K_NEW, type: COUNTER, fields: { [F_COUNT]: 7 } } }),
        inputs.setField({ component: K_NEW, field: F_COUNT, value: 8 }),
        inputs.removeComponent({ component: K_SECOND }),
      ]
      for (const input of submitted) {
        expect(await form.submit(input)).toMatchObject({ ok: true })
      }
      const replay = createHub({
        subsystems: [createStore({ model: withAsset })],
        record: { start: { seq: 0, state: { store: withAsset } }, inputs: hub.record() },
      })
      expect(partOf(replay)).toEqual(partOf(hub))
      expect(assetOf(replay).components.map((component) => component.id)).toEqual([K_IMAGE, K_NEW])
    })
  })
})

describe('a store with component references in a hub', () => {
  const GEN = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
  const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
  const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const OTHER_ASSET = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const HOLDER = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CB = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const refModel: Model = {
    definitions: [
      {
        id: GEN,
        label: 'Generator',
        fields: [{ id: TARGET, label: 'target', type: 'component', requires: [{ name: 'image', type: 'bytes' }] }],
      },
      { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: [
      { id: ENT, enabled: true, components: [{ id: HOLDER, type: GEN, enabled: true, fields: { [TARGET]: C1 } }] },
    ],
    assets: [
      { id: ASSET, enabled: true, components: [{ id: CA, type: SPRITE, enabled: true, fields: {} }] },
      { id: OTHER_ASSET, enabled: true, components: [{ id: CB, type: SPRITE, enabled: true, fields: {} }] },
    ],
  }

  /**
   * A checkpoint interval that is larger than the number of inputs, so that no target of a rewind is a checkpoint.
   */
  const startRefs = () => {
    const hub = createHub({
      subsystems: [createStore({ model: refModel })],
      checkpointInterval: 50,
      recordLimit: 100,
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const target = (hub: { read: () => Record<string, unknown> }) =>
    (hub.read().store as Model).entities[0]?.components[0]?.fields[TARGET]
  const first = (form: ReturnType<typeof startRefs>['form'], value: string) =>
    form.submit(storeInputs().setField({ component: HOLDER, field: TARGET, value }))

  it('restores C1 with a rewind of a set-field to C2', async () => {
    const { hub, form } = startRefs()
    expect(await first(form, CA)).toEqual({ ok: true, seq: 1 })
    expect(await first(form, C2)).toEqual({ ok: true, seq: 2 })
    expect(target(hub)).toBe(C2)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(target(hub)).toBe(CA)
  })

  it('restores the asset and the valid reference with a rewind of remove-asset', async () => {
    const { hub, form } = startRefs()
    await first(form, CA)
    expect(await form.submit(storeInputs().removeAsset(ASSET))).toEqual({ ok: true, seq: 2 })
    expect((hub.read().store as Model).assets.map((item) => item.id)).toEqual([OTHER_ASSET])
    expect(target(hub)).toBe(CA)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    const part = hub.read().store as Model
    expect(part.assets.map((item) => item.id)).toEqual([ASSET, OTHER_ASSET])
    expect(part.assets[0]?.components[0]?.id).toBe(CA)
    expect(target(hub)).toBe(CA)
  })
})

describe('a store with a byte index in a hub', () => {
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const RING_ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const CRING = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const RING = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
  const RING2 = { mediaType: 'image/png', size: 70, width: 3, height: 1 }

  const first: Model = {
    definitions: [
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: [],
    assets: [
      {
        id: RING_ASSET,
        enabled: true,
        components: [{ id: CRING, type: IMG, enabled: true, fields: { [BYTES]: H1 } }],
      },
    ],
  }

  /**
   * The checkpoint interval is larger than the number of inputs, so no rewind target is a checkpoint.
   */
  const startBytes = (record?: HubRecord) => {
    const hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries: { [H1]: RING } }),
        createStore({ model: first, byteIndex: 'bytes' }),
      ],
      checkpointInterval: 50,
      recordLimit: 100,
      ...(record === undefined ? {} : { record }),
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const hashOf = (hub: { read: () => Record<string, unknown> }) =>
    (hub.read().store as Model).assets[0]?.components[0]?.fields[BYTES]

  it('keeps the store and the byte index together in a rewind to the add', async () => {
    const { hub, form } = startBytes()
    expect(await form.submit(byteIndexInputs('bytes').add({ hash: H2, ...RING2 }))).toEqual({ ok: true, seq: 1 })
    expect(await form.submit(storeInputs().setField({ component: CRING, field: BYTES, value: H2 }))).toEqual({
      ok: true,
      seq: 2,
    })
    expect(hashOf(hub)).toBe(H2)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(hashOf(hub)).toBe(H1)
    expect(Object.keys(hub.read().bytes as object)).toEqual([H1, H2])
  })

  it('gives equal parts in a second hub that replays the record', async () => {
    const one = startBytes()
    await one.form.submit(byteIndexInputs('bytes').add({ hash: H2, ...RING2 }))
    await one.form.submit(storeInputs().setField({ component: CRING, field: BYTES, value: H2 }))
    const record = { start: one.hub.recordStart(), inputs: one.hub.record() }
    expect(record.inputs).toHaveLength(2)
    const two = startBytes(record)
    expect(hashOf(two.hub)).toBe(H2)
    expect(two.hub.read().store).toEqual(one.hub.read().store)
    expect(two.hub.read().bytes).toEqual(one.hub.read().bytes)
  })
})

describe('replace-definitions in a hub', () => {
  const SPEED = 'ct_10000000-0000-4000-8000-0000000000aa'
  const F_COLOR = 'fld_10000000-0000-4000-8000-0000000000cc'
  const COLOR_TYPE = 'ct_10000000-0000-4000-8000-0000000000dd'
  const counter = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' as const }] }
  const colorDefinition = {
    id: COLOR_TYPE,
    label: 'Color',
    fields: [{ id: F_COLOR, label: 'color', type: 'string' as const }],
  }
  const colorModel: Model = {
    assets: [],
    definitions: [counter, colorDefinition],
    entities: [
      {
        id: ENT,
        enabled: true,
        components: [
          { id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } },
          { id: C2, type: COLOR_TYPE, enabled: true, fields: { [F_COLOR]: '#1d4ed8' } },
        ],
      },
    ],
  }
  const startColor = () => {
    const hub = createHub({
      subsystems: [createStore({ model: colorModel })],
      checkpointInterval: 50,
      recordLimit: 100,
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model

  it('restores the definitions with a rewind', async () => {
    const { hub, form } = startColor()
    await form.submit(storeInputs().setField({ component: C1, field: FLD, value: 'Live' }))
    const result = await form.submit(
      storeInputs().replaceDefinitions({
        definitions: [counter, colorDefinition, { id: SPEED, label: 'Speed', fields: [] }],
      }),
    )
    expect(result).toEqual({ ok: true, seq: 2 })
    expect(partOf(hub).definitions.map((definition) => definition.id)).toEqual([CT, COLOR_TYPE, SPEED])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions.map((definition) => definition.id)).toEqual([CT, COLOR_TYPE])
    expect(partOf(hub).entities[0]?.components[0]?.fields[FLD]).toBe('Live')
  })

  it('records the input and a replay gives the same part', async () => {
    const { hub, form } = startColor()
    await form.submit(storeInputs().setField({ component: C1, field: FLD, value: 'Live' }))
    await form.submit(storeInputs().replaceDefinitions({ definitions: [counter, { ...colorDefinition, fields: [] }] }))
    expect(hub.record().map((input) => input.type)).toEqual(['store/set-field', 'store/replace-definitions'])
    const replay = createHub({
      subsystems: [createStore({ model: colorModel })],
      record: { start: { seq: 0, state: { store: colorModel } }, inputs: hub.record() },
    })
    expect(partOf(replay)).toEqual(partOf(hub))
    expect(partOf(replay).entities[0]?.components[0]?.fields[FLD]).toBe('Live')
    expect(partOf(replay).entities[0]?.components[1]?.fields).toEqual({})
  })
})

describe('a list of assets in a hub', () => {
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const GEN = 'ct_99999999-aaaa-4bbb-8ccc-dddddddddddd'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const OUTPUTS = 'fld_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const FIRST = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SECOND = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CG = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const CI1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CI2 = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'

  const imageAsset = (id: string, component: string) => ({
    id,
    enabled: true,
    components: [{ id: component, type: IMG, enabled: true, fields: { [BYTES]: H1 } }],
  })
  const listModel: Model = {
    definitions: [
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      { id: GEN, label: 'Generator', fields: [{ id: OUTPUTS, label: 'outputs', type: 'asset-list' }] },
    ],
    entities: [
      { id: ENT, enabled: true, components: [{ id: CG, type: GEN, enabled: true, fields: { [OUTPUTS]: [FIRST] } }] },
    ],
    assets: [imageAsset(FIRST, CI1), imageAsset(SECOND, CI2)],
  }
  const startList = () => {
    const hub = createHub({ subsystems: [createStore({ model: listModel })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const outputsOf = (part: unknown) => (part as Model).entities[0]?.components[0]?.fields[OUTPUTS]
  const body = (reference: string) => ({ component: CG, field: OUTPUTS, reference })

  it('restores the list with a rewind to the sequence number before the removal', async () => {
    const { hub, form } = startList()
    expect(await form.submit(storeInputs().addReference(body(SECOND)))).toEqual({ ok: true, seq: 1 })
    expect(await form.submit(storeInputs().removeReference(body(FIRST)))).toEqual({ ok: true, seq: 2 })
    expect(outputsOf(hub.read().store)).toEqual([SECOND])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(outputsOf(hub.read().store)).toEqual([FIRST, SECOND])
  })

  it('gives an equal part with a replay of the record', async () => {
    const { hub, form } = startList()
    await form.submit(storeInputs().addReference(body(SECOND)))
    await form.submit(storeInputs().removeReference(body(FIRST)))
    expect(hub.record().map((input) => input.type)).toEqual(['store/add-reference', 'store/remove-reference'])
    const replay = createHub({
      subsystems: [createStore({ model: listModel })],
      record: { start: { seq: 0, state: { store: listModel } }, inputs: hub.record() },
    })
    expect(replay.read().store).toEqual(hub.read().store)
    expect(outputsOf(replay.read().store)).toEqual([SECOND])
  })
})

describe('a list of images in a hub', () => {
  const STEP = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const CS = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const A = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const B = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const C = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  const item = (image: string) => ({ image, notes: { n: 1 } })

  const stepModel: Model = {
    definitions: [{ id: STEP, label: 'Step', fields: [{ id: IMAGES, label: 'images', type: 'image-list' }] }],
    entities: [{ id: ENT, enabled: true, components: [{ id: CS, type: STEP, enabled: true, fields: {} }] }],
    assets: [],
  }
  const imagesOf = (part: unknown) => (part as Model).entities[0]?.components[0]?.fields[IMAGES]
  const set = (value: unknown) => storeInputs().setField({ component: CS, field: IMAGES, value: value as FieldValue })
  const startSteps = () => {
    const hub = createHub({ subsystems: [createStore({ model: stepModel })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }

  it('restores a list of images with a rewind to the sequence number before the replacement', async () => {
    const { hub, form } = startSteps()
    expect(await form.submit(set([item(A), item(B)]))).toEqual({ ok: true, seq: 1 })
    expect(await form.submit(set([item(C)]))).toEqual({ ok: true, seq: 2 })
    expect(imagesOf(hub.read().store)).toEqual([item(C)])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(imagesOf(hub.read().store)).toEqual([item(A), item(B)])
  })

  it('gives an equal part with a replay of the record', async () => {
    const { hub, form } = startSteps()
    await form.submit(set([item(A), item(B)]))
    await form.submit(set([item(C)]))
    await form.submit(storeInputs().clearField({ component: CS, field: IMAGES }))
    expect(hub.record().map((input) => input.type)).toEqual(['store/set-field', 'store/set-field', 'store/clear-field'])
    const replay = createHub({
      subsystems: [createStore({ model: stepModel })],
      record: { start: { seq: 0, state: { store: stepModel } }, inputs: hub.record() },
    })
    expect(replay.read().store).toEqual(hub.read().store)
    const second = createHub({
      subsystems: [createStore({ model: stepModel })],
      record: { start: { seq: 0, state: { store: stepModel } }, inputs: hub.record().slice(0, 2) },
    })
    expect(imagesOf(second.read().store)).toEqual([item(C)])
  })
})

describe('write-fields in a hub', () => {
  const CT_M = 'ct_20000000-0000-4000-8000-000000000001'
  const X = 'fld_20000000-0000-4000-8000-000000000001'
  const Y = 'fld_20000000-0000-4000-8000-000000000002'
  const HERO = 'c_20000000-0000-4000-8000-000000000001'
  const moverModel: Model = {
    assets: [],
    definitions: [
      {
        id: CT_M,
        label: 'Mover',
        fields: [
          { id: X, label: 'x', type: 'number' },
          { id: Y, label: 'y', type: 'number' },
        ],
      },
    ],
    entities: [
      { id: ENT, enabled: true, components: [{ id: HERO, type: CT_M, enabled: true, fields: { [X]: 101, [Y]: 33 } }] },
    ],
  }
  const set = (field: string, value: FieldValue) => ({
    type: 'set-field' as const,
    payload: { component: HERO, field, value },
  })

  /**
   * The checkpoint interval is larger than the number of inputs, so no rewind target is a checkpoint.
   */
  const startMover = () => {
    const hub = createHub({
      subsystems: [createStore({ model: moverModel })],
      checkpointInterval: 50,
      recordLimit: 100,
    })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const fieldsOf = (hub: { read: () => Record<string, unknown> }) =>
    (hub.read().store as Model).entities[0]?.components[0]?.fields

  it('applies two writes and records the input with its source', async () => {
    const { hub, form } = startMover()
    const result = await form.submit(storeInputs().writeFields({ writes: [set(X, 12), set(Y, 34)] }))
    expect(result).toEqual({ ok: true, seq: 1 })
    expect(fieldsOf(hub)).toEqual({ [X]: 12, [Y]: 34 })
    expect(hub.record().map((input) => [input.source, input.type])).toEqual([['form', 'store/write-fields']])
  })

  it('refuses a list with a refused write, keeps the part, and gives no record', async () => {
    const { hub, form } = startMover()
    const before = hub.read().store
    const result = await form.submit(storeInputs().writeFields({ writes: [set(X, 56), set(Y, 'far')] }))
    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [
        {
          message: `Entity ${ENT} has the value "far" for the field "y" of "Mover", but the type of the field is "number"`,
          path: ['entities', 0, 'components', 0, 'fields', Y],
        },
      ],
    })
    expect(hub.read().store).toBe(before)
    expect(hub.record()).toHaveLength(0)
  })

  it('gives an equal part in a new hub that replays the record', async () => {
    const { hub, form } = startMover()
    await form.submit(storeInputs().writeFields({ writes: [set(X, 12), set(Y, 34)] }))
    const replay = createHub({
      subsystems: [createStore({ model: moverModel })],
      record: { start: { seq: 0, state: { store: moverModel } }, inputs: hub.record() },
    })
    expect(replay.read().store).toEqual(hub.read().store)
    expect(fieldsOf(replay)).toEqual({ [X]: 12, [Y]: 34 })
  })

  it('restores each value with a rewind to the position before the input', async () => {
    const { hub, form } = startMover()
    await form.submit(storeInputs().setField({ component: HERO, field: X, value: 101 }))
    expect(await form.submit(storeInputs().writeFields({ writes: [set(X, 12), set(Y, 34)] }))).toEqual({
      ok: true,
      seq: 2,
    })
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(fieldsOf(hub)).toEqual({ [X]: 101, [Y]: 33 })
  })
})

describe('set-asset-name in a hub', () => {
  const IMG = 'ct_40000000-0000-4000-8000-0000000000a1'
  const BYTES = 'fld_40000000-0000-4000-8000-0000000000b1'
  const NAME_T = 'ct_40000000-0000-4000-8000-0000000000a2'
  const NAME_F = 'fld_40000000-0000-4000-8000-0000000000b2'
  const NAME_C = 'c_40000000-0000-4000-8000-0000000000d2'
  const RING = 'a_40000000-0000-4000-8000-0000000000c1'
  const CRING = 'c_40000000-0000-4000-8000-0000000000d1'
  const ids = { componentType: NAME_T, field: NAME_F, component: NAME_C }
  const ringModel: Model = {
    definitions: [{ id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'string' }] }],
    entities: [],
    assets: [
      { id: RING, enabled: true, components: [{ id: CRING, type: IMG, enabled: true, fields: { [BYTES]: 'x' } }] },
    ],
  }

  const startRing = () => {
    const hub = createHub({ subsystems: [createStore({ model: ringModel })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model
  const nameValue = (hub: { read: () => Record<string, unknown> }) =>
    partOf(hub).assets[0]?.components.find((component) => component.id === NAME_C)?.fields[NAME_F]

  it('restores the definitions and the components with a rewind of a new Name component for the asset name', async () => {
    const { hub, form } = startRing()
    await form.submit(storeInputs().setAssetEnabled({ asset: RING, enabled: false }))
    const before = partOf(hub)
    const result = await form.submit(storeInputs().setAssetName({ asset: RING, name: 'Gold ring', ids }))
    expect(result).toEqual({ ok: true, seq: 2 })
    expect(partOf(hub).definitions.map((type) => type.id)).toEqual([IMG, NAME_T])
    expect(partOf(hub).assets[0]?.components).toHaveLength(2)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions.map((type) => type.id)).toEqual([IMG])
    expect(partOf(hub).assets[0]?.components.map((component) => component.id)).toEqual([CRING])
    expect(partOf(hub)).toEqual(before)
  })

  it('restores the old name with a rewind of a second asset name', async () => {
    const { hub, form } = startRing()
    await form.submit(storeInputs().setAssetEnabled({ asset: RING, enabled: false }))
    await form.submit(storeInputs().setAssetName({ asset: RING, name: 'Gold ring', ids }))
    await form.submit(storeInputs().setAssetName({ asset: RING, name: 'Iron ring' }))
    expect(nameValue(hub)).toBe('Iron ring')
    expect(await form.submit(hubInputs.rewind(2))).toMatchObject({ ok: true })
    expect(nameValue(hub)).toBe('Gold ring')
  })

  it('gives the same part in a new hub that replays the record of the asset name', async () => {
    const first = startRing()
    await first.form.submit(storeInputs().setAssetName({ asset: RING, name: 'Gold ring', ids }))
    await first.form.submit(storeInputs().setAssetName({ asset: RING, name: 'Iron ring' }))
    const record = first.hub.record()
    expect(record.map((item) => item.type)).toEqual(['store/set-asset-name', 'store/set-asset-name'])
    expect(record.every((item) => item.source === 'form')).toBe(true)

    const second = startRing()
    for (const recorded of record) {
      await second.form.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(nameValue(second.hub)).toBe('Iron ring')
  })
})

describe('set-entity-name in a hub', () => {
  const IMG = 'ct_41000000-0000-4000-8000-0000000000a1'
  const BYTES = 'fld_41000000-0000-4000-8000-0000000000b1'
  const NAME_T = 'ct_41000000-0000-4000-8000-0000000000a2'
  const NAME_F = 'fld_41000000-0000-4000-8000-0000000000b2'
  const NAME_C = 'c_41000000-0000-4000-8000-0000000000d2'
  const COIN = 'e_41000000-0000-4000-8000-0000000000c1'
  const CCOIN = 'c_41000000-0000-4000-8000-0000000000d1'
  const ids = { componentType: NAME_T, field: NAME_F, component: NAME_C }
  const coinModel: Model = {
    definitions: [{ id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'string' }] }],
    entities: [
      { id: COIN, enabled: true, components: [{ id: CCOIN, type: IMG, enabled: true, fields: { [BYTES]: 'x' } }] },
    ],
    assets: [],
  }

  const startCoin = () => {
    const hub = createHub({ subsystems: [createStore({ model: coinModel })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model
  const nameValue = (hub: { read: () => Record<string, unknown> }) =>
    partOf(hub).entities[0]?.components.find((component) => component.id === NAME_C)?.fields[NAME_F]

  it('restores the definitions and the components with a rewind of a new entity name component', async () => {
    const { hub, form } = startCoin()
    await form.submit(storeInputs().setEntityEnabled({ entity: COIN, enabled: false }))
    const before = partOf(hub)
    expect(await form.submit(storeInputs().setEntityName({ entity: COIN, name: 'Gold coin', ids }))).toEqual({
      ok: true,
      seq: 2,
    })
    expect(partOf(hub).definitions.map((type) => type.id)).toEqual([IMG, NAME_T])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).definitions.map((type) => type.id)).toEqual([IMG])
    expect(partOf(hub).entities[0]?.components.map((component) => component.id)).toEqual([CCOIN])
    expect(partOf(hub)).toEqual(before)
  })

  it('restores the old name with a rewind of a second entity name', async () => {
    const { hub, form } = startCoin()
    await form.submit(storeInputs().setEntityName({ entity: COIN, name: 'Gold coin', ids }))
    await form.submit(storeInputs().setEntityName({ entity: COIN, name: 'Silver coin' }))
    expect(nameValue(hub)).toBe('Silver coin')
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(nameValue(hub)).toBe('Gold coin')
  })

  it('gives the same part in a new hub that replays the record of the entity name', async () => {
    const first = startCoin()
    await first.form.submit(storeInputs().setEntityName({ entity: COIN, name: 'Gold coin', ids }))
    await first.form.submit(storeInputs().setEntityName({ entity: COIN, name: 'Silver coin' }))
    const record = first.hub.record()
    expect(record.map((item) => item.type)).toEqual(['store/set-entity-name', 'store/set-entity-name'])
    expect(record.every((item) => item.source === 'form')).toBe(true)

    const second = startCoin()
    for (const recorded of record) {
      await second.form.submit({ type: recorded.type, payload: recorded.payload })
    }
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(nameValue(second.hub)).toBe('Silver coin')
  })
})

describe('remove-asset with clear in a hub', () => {
  const IMG = 'ct_50000000-0000-4000-8000-0000000000a1'
  const BYTES = 'fld_50000000-0000-4000-8000-0000000000b1'
  const USER = 'ct_50000000-0000-4000-8000-0000000000a2'
  const PICK = 'fld_50000000-0000-4000-8000-0000000000b2'
  const RING = 'a_50000000-0000-4000-8000-0000000000c1'
  const GEM = 'a_50000000-0000-4000-8000-0000000000c2'
  const CRING = 'c_50000000-0000-4000-8000-0000000000d1'
  const CGEM = 'c_50000000-0000-4000-8000-0000000000d2'
  const CHERO = 'c_50000000-0000-4000-8000-0000000000d3'
  const NAME_T = 'ct_50000000-0000-4000-8000-0000000000a3'
  const NAME_F = 'fld_50000000-0000-4000-8000-0000000000b3'
  const NAME_C = 'c_50000000-0000-4000-8000-0000000000d4'
  const HERO = 'e_50000000-0000-4000-8000-0000000000e1'
  const useModel: Model = {
    definitions: [
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'string' }] },
      { id: USER, label: 'User', fields: [{ id: PICK, label: 'pick', type: 'asset' }] },
    ],
    entities: [
      { id: HERO, enabled: true, components: [{ id: CHERO, type: USER, enabled: true, fields: { [PICK]: RING } }] },
    ],
    assets: [
      { id: RING, enabled: true, components: [{ id: CRING, type: IMG, enabled: true, fields: { [BYTES]: 'x' } }] },
      { id: GEM, enabled: true, components: [{ id: CGEM, type: IMG, enabled: true, fields: { [BYTES]: 'y' } }] },
    ],
  }
  const startUse = () => {
    const hub = createHub({ subsystems: [createStore({ model: useModel })], checkpointInterval: 50, recordLimit: 100 })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model
  const pickOf = (hub: { read: () => Record<string, unknown> }) => partOf(hub).entities[0]?.components[0]?.fields[PICK]

  it('restores the asset and the field with a rewind of a removal with clear', async () => {
    const { hub, form } = startUse()
    await form.submit(storeInputs().setAssetEnabled({ asset: GEM, enabled: false }))
    expect(await form.submit(storeInputs().removeAsset(RING, { clear: true }))).toEqual({ ok: true, seq: 2 })
    expect(pickOf(hub)).toBeUndefined()
    expect(partOf(hub).assets.map((asset) => asset.id)).toEqual([GEM])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(partOf(hub).assets.map((asset) => asset.id)).toEqual([RING, GEM])
    expect(pickOf(hub)).toBe(RING)
  })

  it('gives the same part in a new hub that replays a record with clear true', async () => {
    const first = startUse()
    await first.form.submit(storeInputs().removeAsset(RING, { clear: true }))
    const record = first.hub.record()
    expect(record.map((item) => item.type)).toEqual(['store/remove-asset'])
    expect(record[0]?.payload).toEqual({ asset: RING, clear: true })
    expect(record[0]?.source).toBe('form')
    const replay = createHub({
      subsystems: [createStore({ model: useModel })],
      record: { start: { seq: 0, state: { store: useModel } }, inputs: record },
    })
    expect(replay.read().store).toEqual(first.hub.read().store)
    expect(pickOf(replay)).toBeUndefined()
  })

  it('gives the same part in a new hub that replays a record with an asset name and clear', async () => {
    const first = startUse()
    const ids = { componentType: NAME_T, field: NAME_F, component: NAME_C }
    await first.form.submit(storeInputs().setAssetName({ asset: GEM, name: 'Gem', ids }))
    await first.form.submit(storeInputs().setAssetName({ asset: GEM, name: 'Blue gem' }))
    await first.form.submit(storeInputs().removeAsset(RING, { clear: true }))
    const record = first.hub.record()
    expect(record.map((item) => item.type)).toEqual([
      'store/set-asset-name',
      'store/set-asset-name',
      'store/remove-asset',
    ])
    const replay = createHub({
      subsystems: [createStore({ model: useModel })],
      record: { start: { seq: 0, state: { store: useModel } }, inputs: record },
    })
    expect(replay.read().store).toEqual(first.hub.read().store)
    const gem = partOf(replay).assets.find((asset) => asset.id === GEM)
    expect(gem?.components.find((component) => component.id === NAME_C)?.fields[NAME_F]).toBe('Blue gem')
    expect(pickOf(replay)).toBeUndefined()
  })
})
