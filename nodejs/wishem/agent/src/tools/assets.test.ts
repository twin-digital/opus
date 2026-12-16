import { createByteIndex, createStore } from '@thrashplay/wishem-core'
import type { ImageItem, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { startFixture, toolContext } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { addAsset, removeAsset, setAssetName } from './assets.js'
import { addComponent, clearField, removeComponent, setEnabled, setField } from './entities.js'
import { query } from './query.js'
import type { ToolContext, ToolResult } from './types.js'

const IMAGE = 'ct_aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const BYTES = 'fld_aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa'
const HOLDER = 'ct_bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb'
const SHEET = 'fld_bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'
const H1 = `sha256-${'a'.repeat(64)}`
const H2 = `sha256-${'b'.repeat(64)}`
const HOLDER_ENTITY = 'e_cccccccc-1111-4111-8111-cccccccccccc'
const HOLDER_COMPONENT = 'c_cccccccc-2222-4222-8222-cccccccccccc'
const USED = 'a_dddddddd-1111-4111-8111-dddddddddddd'
const USED_COMPONENT = 'c_dddddddd-2222-4222-8222-dddddddddddd'
const SPARE_COMPONENT = 'c_dddddddd-3333-4333-8333-dddddddddddd'
const WISH = 'wish-test'

const ID_RULE = (prefix: string) =>
  new RegExp(`^${prefix}_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

const model = (): Model => ({
  assets: [
    {
      id: USED,
      enabled: true,
      components: [
        { id: USED_COMPONENT, type: IMAGE, enabled: true, fields: { [BYTES]: H1 } },
        { id: SPARE_COMPONENT, type: IMAGE, enabled: true, fields: {} },
      ],
    },
  ],
  definitions: [
    { id: IMAGE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    { id: HOLDER, label: 'Holder', fields: [{ id: SHEET, label: 'sheet', type: 'asset', requires: IMAGE }] },
  ],
  entities: [
    {
      id: HOLDER_ENTITY,
      enabled: true,
      components: [{ id: HOLDER_COMPONENT, type: HOLDER, enabled: true, fields: { [SHEET]: USED } }],
    },
  ],
})

let fixture: Fixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

const start = async (product: Model = model()) => {
  fixture = await startFixture({ product })
  return fixture
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const productOf = (f: Fixture) => f.hub.read().product as Model

const wishContext = (f: Fixture): ToolContext => ({
  ...toolContext(f.hub),
  port: f.hub.attach({ id: WISH, kind: 'input' }),
  wish: WISH,
})

describe('addAsset', () => {
  it('sends one add-asset input with the IDs of the result, and the wish ID as source', async () => {
    const f = await start()
    const context = wishContext(f)
    const result = values(
      await addAsset(context, {
        target: 'product',
        components: [
          { type: IMAGE, fields: { [BYTES]: H2 } },
          { type: IMAGE, enabled: false },
        ],
      }),
    )
    const record = f.hub.record()
    expect(record.map((input) => input.type)).toEqual(['product/add-asset'])
    expect(record[0]?.source).toBe(WISH)
    expect(result.asset).toMatch(ID_RULE('a'))
    const ids = result.components as string[]
    expect(ids).toHaveLength(2)
    ids.forEach((id) => {
      expect(id).toMatch(ID_RULE('c'))
    })
    const added = productOf(f).assets.at(-1)
    expect(added?.id).toBe(result.asset)
    expect(added?.components.map((component) => component.id)).toEqual(ids)
    expect(added?.components.map((component) => component.enabled)).toEqual([true, false])
  })

  it('puts the asset at the index', async () => {
    const f = await start()
    const result = values(await addAsset(wishContext(f), { target: 'product', index: 0 }))
    expect(productOf(f).assets.map((asset) => asset.id)).toEqual([result.asset, USED])
    expect(result.components).toEqual([])
  })

  it('gives the problem of the store for a component type that does not exist', async () => {
    const f = await start()
    const result = await addAsset(wishContext(f), {
      target: 'product',
      components: [{ type: 'ct_00000000-0000-4000-8000-000000000000' }],
    })
    expect(result.ok).toBe(false)
    expect(f.hub.record()).toEqual([])
  })
})

describe('removeAsset', () => {
  it('removes an asset that nothing uses', async () => {
    const f = await start()
    const context = wishContext(f)
    const added = values(await addAsset(context, { target: 'product' }))
    values(await removeAsset(context, { target: 'product', asset: added.asset as string }))
    expect(productOf(f).assets.map((asset) => asset.id)).toEqual([USED])
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/add-asset', 'product/remove-asset'])
  })

  it('refuses an asset that an entity uses, names the entity, and sends no input', async () => {
    const f = await start()
    const result = await removeAsset(wishContext(f), { target: 'product', asset: USED })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(HOLDER_ENTITY)
    }
    expect(f.hub.record()).toEqual([])
    expect(productOf(f).assets).toHaveLength(1)
  })

  it('A removal with clear of a used asset', async () => {
    const f = await start()
    const result = await removeAsset(wishContext(f), { target: 'product', asset: USED, clear: true })
    expect(result.ok).toBe(true)
    const record = f.hub.record()
    expect(record.map((input) => input.type)).toEqual(['product/remove-asset'])
    expect(record[0]?.payload).toEqual({ asset: USED, clear: true })
    expect(record[0]?.source).toBe(WISH)
    expect(productOf(f).assets).toEqual([])
    expect(productOf(f).entities[0]?.components[0]?.fields[SHEET]).toBeUndefined()
  })

  it('A removal with no clear', async () => {
    const f = await start()
    const context = wishContext(f)
    const added = values(await addAsset(context, { target: 'product' }))
    values(await removeAsset(context, { target: 'product', asset: added.asset as string }))
    const payload = f.hub.record()[1]?.payload as Record<string, unknown>
    expect(payload).toEqual({ asset: added.asset })
    expect(Object.keys(payload)).not.toContain('clear')
  })

  it('A removal with clear false of a used asset', async () => {
    const f = await start()
    const result = await removeAsset(wishContext(f), { target: 'product', asset: USED, clear: false })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(HOLDER_ENTITY)
    }
    expect(f.hub.record()).toEqual([])
    expect(productOf(f).assets).toHaveLength(1)
  })

  it('A rewind restores the cleared uses', async () => {
    const f = await start()
    const removed = values(await removeAsset(wishContext(f), { target: 'product', asset: USED, clear: true }))
    const field = () => productOf(f).entities[0]?.components[0]?.fields[SHEET]
    expect(productOf(f).assets).toEqual([])
    expect(field()).toBeUndefined()
    const keyboard = f.hub.attach({ id: 'keyboard', kind: 'input' })
    const rewound = await keyboard.submit(hubInputs.rewind((removed.seq as number) - 1))
    expect(rewound.ok).toBe(true)
    expect(productOf(f).assets.map((asset) => asset.id)).toEqual([USED])
    expect(field()).toBe(USED)
  })

  it('gives The workbench has no product. when no product is mounted', async () => {
    fixture = await startFixture()
    expect(await removeAsset(toolContext(fixture.hub), { target: 'product', asset: USED })).toEqual({
      ok: false,
      text: 'The workbench has no product.',
    })
  })
})

describe('setAssetName', () => {
  const nameOf = async (f: Fixture): Promise<unknown> => {
    const result = values(await query(toolContext(f.hub), { target: 'product' }))
    const assets = result.assets as { id: string; name?: string }[]
    return assets.find((asset) => asset.id === USED)?.name
  }

  it('Name an asset with no Name field', async () => {
    const f = await start()
    const result = values(await setAssetName(wishContext(f), { target: 'product', asset: USED, name: ' Gold ring ' }))
    expect(result).toMatchObject({ asset: USED, name: 'Gold ring' })
    const record = f.hub.record()
    expect(record.map((input) => input.type)).toEqual(['product/set-asset-name'])
    expect(record[0]?.source).toBe(WISH)
    const payload = record[0]?.payload as { asset: string; name: string; ids: Record<string, string> }
    expect(payload.asset).toBe(USED)
    expect(payload.ids.componentType).toMatch(ID_RULE('ct'))
    expect(payload.ids.field).toMatch(ID_RULE('fld'))
    expect(payload.ids.component).toMatch(ID_RULE('c'))
    expect(await nameOf(f)).toBe('Gold ring')
  })

  it('A rename', async () => {
    const f = await start()
    const context = wishContext(f)
    values(await setAssetName(context, { target: 'product', asset: USED, name: 'Gold ring' }))
    values(await setAssetName(context, { target: 'product', asset: USED, name: 'Iron ring' }))
    expect(await nameOf(f)).toBe('Iron ring')
    const names = productOf(f).definitions.filter((definition) => definition.label === 'Name')
    expect(names).toHaveLength(1)
    const components = productOf(f).assets[0]?.components.filter((component) => component.type === names[0]?.id)
    expect(components).toHaveLength(1)
  })

  it('An empty name', async () => {
    const f = await start()
    const context = wishContext(f)
    values(await setAssetName(context, { target: 'product', asset: USED, name: 'Gold ring' }))
    values(await setAssetName(context, { target: 'product', asset: USED, name: '' }))
    expect(await nameOf(f)).toBeUndefined()
  })

  it('An asset that is not there', async () => {
    const f = await start()
    const result = await setAssetName(wishContext(f), {
      target: 'product',
      asset: 'a_00000000-0000-4000-8000-000000000000',
      name: 'Gold ring',
    })
    expect(result.ok).toBe(false)
    expect(f.hub.record()).toEqual([])
  })

  it('One undo removes the name', async () => {
    const f = await start()
    const named = values(await setAssetName(wishContext(f), { target: 'product', asset: USED, name: 'Gold ring' }))
    expect(productOf(f).definitions.some((definition) => definition.label === 'Name')).toBe(true)
    const keyboard = f.hub.attach({ id: 'keyboard', kind: 'input' })
    const rewound = await keyboard.submit(hubInputs.rewind((named.seq as number) - 1))
    expect(rewound.ok).toBe(true)
    expect(productOf(f).definitions.map((definition) => definition.id)).toEqual([IMAGE, HOLDER])
    expect(productOf(f).assets[0]?.components.map((component) => component.id)).toEqual([
      USED_COMPONENT,
      SPARE_COMPONENT,
    ])
    expect(await nameOf(f)).toBeUndefined()
  })
})

describe('the tools on a component of an asset', () => {
  it('addComponent adds a component at the end of the components of the asset', async () => {
    const f = await start()
    const context = wishContext(f)
    const result = values(await addComponent(context, { target: 'product', asset: USED, type: IMAGE }))
    expect(result.component).toMatch(ID_RULE('c'))
    expect(productOf(f).assets[0]?.components.at(-1)?.id).toBe(result.component)
    const record = f.hub.record()
    expect(record.map((input) => input.type)).toEqual(['product/add-component'])
    expect(record[0]?.source).toBe(WISH)
  })

  it('addComponent refuses both keys, names them, and sends no input', async () => {
    const f = await start()
    const result = await addComponent(wishContext(f), {
      target: 'product',
      entity: HOLDER_ENTITY,
      asset: USED,
      type: IMAGE,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain('"entity"')
      expect(result.text).toContain('"asset"')
    }
    expect(f.hub.record()).toEqual([])
  })

  it('addComponent refuses no key, names both, and sends no input', async () => {
    const f = await start()
    const result = await addComponent(wishContext(f), { target: 'product', type: IMAGE })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain('"entity"')
      expect(result.text).toContain('"asset"')
    }
    expect(f.hub.record()).toEqual([])
  })

  it('setField, clearField, and removeComponent change a component of an asset', async () => {
    const f = await start()
    const context = wishContext(f)
    values(await setField(context, { target: 'product', component: USED_COMPONENT, field: BYTES, value: H2 }))
    expect(productOf(f).assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
    values(await clearField(context, { target: 'product', component: USED_COMPONENT, field: BYTES }))
    expect(productOf(f).assets[0]?.components[0]?.fields).toEqual({})
    values(await removeComponent(context, { target: 'product', component: USED_COMPONENT }))
    expect(productOf(f).assets[0]?.components.map((component) => component.id)).toEqual([SPARE_COMPONENT])
    expect(f.hub.record().map((input) => input.type)).toEqual([
      'product/set-field',
      'product/clear-field',
      'product/remove-component',
    ])
    expect(new Set(f.hub.record().map((input) => input.source))).toEqual(new Set([WISH]))
  })

  it('setEnabled sends set-asset-enabled for an a_ ID', async () => {
    const f = await start()
    values(await setEnabled(wishContext(f), { target: 'product', id: USED, enabled: false }))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/set-asset-enabled'])
    expect(productOf(f).assets[0]?.enabled).toBe(false)
  })

  it.each([IMAGE, BYTES])('setEnabled refuses %s, names the argument id, and sends no input', async (id) => {
    const f = await start()
    const result = await setEnabled(wishContext(f), { target: 'product', id, enabled: true })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain('"id"')
    }
    expect(f.hub.record()).toEqual([])
  })
})

describe('the undo of an asset change', () => {
  it('a rewind to the seq before setField restores the earlier hash and keeps the asset', async () => {
    const f = await start()
    const context = wishContext(f)
    const added = values(
      await addAsset(context, { target: 'product', components: [{ type: IMAGE, fields: { [BYTES]: H1 } }] }),
    )
    const [component] = added.components as [string]
    const asset = added.asset as string
    const set = values(await setField(context, { target: 'product', component: component, field: BYTES, value: H2 }))
    const read = () => productOf(f).assets.find((candidate) => candidate.id === asset)
    expect(read()?.components[0]?.fields[BYTES]).toBe(H2)
    const keyboard = f.hub.attach({ id: 'keyboard', kind: 'input' })
    const rewound = await keyboard.submit(hubInputs.rewind((set.seq as number) - 1))
    expect(rewound.ok).toBe(true)
    expect(read()?.components[0]?.fields[BYTES]).toBe(H1)
    expect(read()?.components[0]?.fields[BYTES]).not.toBe(H2)
  })
})

describe('an asset-list field of the workbench', () => {
  const WB_IMAGE = 'ct_eeeeeeee-1111-4111-8111-eeeeeeeeeeee'
  const WB_BYTES = 'fld_eeeeeeee-2222-4222-8222-eeeeeeeeeeee'
  const WB_HOLDER = 'ct_ffffffff-1111-4111-8111-ffffffffffff'
  const OUTPUTS = 'fld_ffffffff-2222-4222-8222-ffffffffffff'
  const FIRST = 'a_eeeeeeee-3333-4333-8333-eeeeeeeeeeee'
  const SECOND = 'a_eeeeeeee-4444-4444-8444-eeeeeeeeeeee'
  const HOLDER_ID = 'e_ffffffff-3333-4333-8333-ffffffffffff'
  const HOLDER_COMP = 'c_ffffffff-4444-4444-8444-ffffffffffff'

  const asset = (id: string, component: string): Model['assets'][number] => ({
    id,
    enabled: true,
    components: [{ id: component, type: WB_IMAGE, enabled: true, fields: { [WB_BYTES]: H1 } }],
  })

  const workbench = (): Model => ({
    assets: [
      asset(FIRST, 'c_eeeeeeee-5555-4555-8555-eeeeeeeeeeee'),
      asset(SECOND, 'c_eeeeeeee-6666-4666-8666-eeeeeeeeeeee'),
    ],
    definitions: [
      { id: WB_IMAGE, label: 'Image', fields: [{ id: WB_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      {
        id: WB_HOLDER,
        label: 'Holder',
        fields: [{ id: OUTPUTS, label: 'outputs', type: 'asset-list', requires: WB_IMAGE }],
      },
    ],
    entities: [
      {
        id: HOLDER_ID,
        enabled: true,
        components: [{ id: HOLDER_COMP, type: WB_HOLDER, enabled: true, fields: {} }],
      },
    ],
  })

  const startWorkbench = async () => {
    fixture = await startFixture({ model: workbench(), product: model() })
    return fixture
  }

  const workbenchOf = (f: Fixture) => f.hub.read().store as Model

  it('setField gives the field the list of two asset IDs in order', async () => {
    const f = await startWorkbench()
    values(
      await setField(wishContext(f), {
        target: 'workbench',
        component: HOLDER_COMP,
        field: OUTPUTS,
        value: [SECOND, FIRST],
      }),
    )
    expect(workbenchOf(f).entities[0]?.components[0]?.fields[OUTPUTS]).toEqual([SECOND, FIRST])
    expect(f.hub.record().map((input) => input.type)).toEqual(['store/set-field'])
  })

  it('setField refuses an asset of the product with the problem of the store and sends no input', async () => {
    const f = await startWorkbench()
    const result = await setField(wishContext(f), {
      target: 'workbench',
      component: HOLDER_COMP,
      field: OUTPUTS,
      value: [USED],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(USED)
    }
    expect(f.hub.record()).toEqual([])
  })

  it('removeAsset refuses an asset in a list and names the entity and the field', async () => {
    const f = await startWorkbench()
    const context = wishContext(f)
    values(await setField(context, { target: 'workbench', component: HOLDER_COMP, field: OUTPUTS, value: [FIRST] }))
    const result = await removeAsset(context, { target: 'workbench', asset: FIRST })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(HOLDER_ID)
      expect(result.text).toContain(OUTPUTS)
    }
    expect(f.hub.record().map((input) => input.type)).toEqual(['store/set-field'])
  })
})

describe('an image-list field of the workbench', () => {
  const TYPE = 'ct_11111111-1111-4111-8111-111111111111'
  const IMAGES = 'fld_11111111-2222-4222-8222-111111111111'
  const CAND_TYPE = 'ct_11111111-3333-4333-8333-111111111111'
  const CANDIDATE = 'a_11111111-4444-4444-8444-111111111111'
  const OWNER = 'e_11111111-5555-4555-8555-111111111111'
  const COMPONENT = 'c_11111111-6666-4666-8666-111111111111'
  const HASH_ONE = `sha256-${'1'.repeat(64)}`
  const HASH_TWO = `sha256-${'2'.repeat(64)}`
  const HASH_NONE = `sha256-${'3'.repeat(64)}`
  const ENTRY = { mediaType: 'image/png', size: 10, width: 2, height: 2 }

  const workbench = (): Model => ({
    assets: [{ id: CANDIDATE, enabled: true, components: [] }],
    definitions: [
      { id: TYPE, label: 'Step', fields: [{ id: IMAGES, label: 'images', type: 'image-list' }] },
      { id: CAND_TYPE, label: 'Unused', fields: [] },
    ],
    entities: [{ id: OWNER, enabled: true, components: [{ id: COMPONENT, type: TYPE, enabled: true, fields: {} }] }],
  })

  const startImages = () => {
    const hub = createHub({
      subsystems: [
        createStore({ model: workbench(), byteIndex: 'bytes' }),
        createStore({ id: 'product', model: model() }),
        createByteIndex({ id: 'bytes', entries: { [HASH_ONE]: ENTRY, [HASH_TWO]: ENTRY } }),
        createByteIndex({ id: 'product-bytes' }),
      ],
    })
    hub.start()
    return hub
  }

  const wishOf = (hub: ReturnType<typeof startImages>): ToolContext => ({
    ...toolContext(hub),
    port: hub.attach({ id: WISH, kind: 'input' }),
    wish: WISH,
  })

  const ITEMS: ImageItem[] = [
    { image: HASH_ONE, candidate: CANDIDATE, notes: { changed: 12 } },
    { image: HASH_TWO, notes: {} },
  ]

  it('setField gives the field two items in order with one input', async () => {
    const hub = startImages()
    try {
      values(await setField(wishOf(hub), { target: 'workbench', component: COMPONENT, field: IMAGES, value: ITEMS }))
      const store = hub.read().store as Model
      expect(store.entities[0]?.components[0]?.fields[IMAGES]).toEqual(ITEMS)
      expect(hub.record().map((input) => input.type)).toEqual(['store/set-field'])
    } finally {
      hub.stop()
    }
  })

  it('setField refuses an item whose image has no entry, with the problem of the store and no input', async () => {
    const hub = startImages()
    try {
      const result = await setField(wishOf(hub), {
        target: 'workbench',
        component: COMPONENT,
        field: IMAGES,
        value: [{ image: HASH_NONE, notes: {} }],
      })
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.text).toContain('bytes')
        expect(result.text).toContain(HASH_NONE)
      }
      expect(hub.record()).toEqual([])
    } finally {
      hub.stop()
    }
  })

  it('removeAsset refuses a candidate of an item and names the entity, the field, and the index', async () => {
    const hub = startImages()
    try {
      const context = wishOf(hub)
      values(await setField(context, { target: 'workbench', component: COMPONENT, field: IMAGES, value: ITEMS }))
      const result = await removeAsset(context, { target: 'workbench', asset: CANDIDATE })
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.text).toContain(OWNER)
        expect(result.text).toContain(IMAGES)
        expect(result.text).toMatch(/index 0/)
      }
      expect(hub.record().map((input) => input.type)).toEqual(['store/set-field'])
    } finally {
      hub.stop()
    }
  })
})
