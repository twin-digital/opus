import { FIELD_TYPES } from '@thrashplay/wishem-core'
import { createAssetFilesPart, createStore, PRODUCT_ASSET_FILES_ID } from '@thrashplay/wishem-core'
import type { Component, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { builtInDefinitions, FILE_TYPE, PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { FILE_FIELDS, PIPELINE_FIELDS } from '@thrashplay/wishem-image-pipeline/ids'
import { afterEach, describe, expect, it } from 'vitest'
import { MODEL, sampleProductModel, startFixture, toolContext, wishemPath } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import { addFieldSchema, setFieldSchema } from './schemas.js'
import { addComponentType, addField, removeComponentType, removeField } from './definitions.js'
import { setField } from './entities.js'
import type { ToolContext, ToolResult } from './types.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const BYTES_FIELD = 'fld_88820135-b958-4773-8066-73a2691fafa5'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const CT = MODEL.definitions[0]?.id ?? ''
const UNUSED = 'ct_0a1b2c3d-1111-4222-8333-444455556666'

const ID_RULE = (prefix: string) =>
  new RegExp(`^${prefix}_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

let fixture: Fixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

const start = async (withUnused = false, options: Parameters<typeof startFixture>[0] = {}) => {
  const product = await sampleProductModel()
  const model: Model =
    withUnused ?
      { ...product, definitions: [...product.definitions, { id: UNUSED, label: 'Unused', fields: [] }] }
    : product
  fixture = await startFixture({ product: model, ...options })
  return fixture
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const definitionsOf = (fixtureValue: Fixture) => (fixtureValue.hub.read().product as Model).definitions

describe('No tool changes a type of Wishem', () => {
  const REFUSAL =
    'componentType: The stage type File comes with Wishem and cannot be changed. Make a derived stage type.'

  const startWorkbench = async () => {
    fixture = await startFixture({ model: { ...MODEL, definitions: [...MODEL.definitions, ...builtInDefinitions] } })
    return fixture
  }

  it.each([
    [
      'removeComponentType',
      (context: ToolContext) => removeComponentType(context, { target: 'workbench', componentType: FILE_TYPE }),
    ],
    [
      'addField',
      (context: ToolContext) =>
        addField(context, { target: 'workbench', componentType: FILE_TYPE, label: 'x', type: 'string' }),
    ],
    [
      'removeField',
      (context: ToolContext) =>
        removeField(context, { target: 'workbench', componentType: FILE_TYPE, field: FILE_FIELDS.file }),
    ],
  ])('%s refuses the type File, and sends no input', async (_tool, call) => {
    const f = await startWorkbench()
    expect(await call(toolContext(f.hub))).toEqual({ ok: false, text: REFUSAL })
    expect(f.hub.record()).toEqual([])
  })

  it('says that the type Pipeline cannot be changed', async () => {
    const f = await startWorkbench()
    expect(
      await removeComponentType(toolContext(f.hub), { target: 'workbench', componentType: PIPELINE_TYPE }),
    ).toEqual({ ok: false, text: 'componentType: The type Pipeline comes with Wishem and cannot be changed.' })
  })
})

describe('addComponentType', () => {
  it('gives IDs with their prefixes, and the fields keep their order', async () => {
    const f = await start()
    const result = values(
      await addComponentType(toolContext(f.hub), {
        target: 'product',
        label: 'Flicker',
        fields: [
          { label: 'rate', type: 'number' },
          { label: 'on', type: 'boolean' },
        ],
      }),
    )
    expect(result.ok).toBe(true)
    expect(result.componentType).toMatch(ID_RULE('ct'))
    const fields = result.fields as string[]
    expect(fields).toHaveLength(2)
    fields.forEach((id) => {
      expect(id).toMatch(ID_RULE('fld'))
    })
    const added = definitionsOf(f).at(-1)
    expect(added).toEqual({
      id: result.componentType,
      label: 'Flicker',
      fields: [
        { id: fields[0], label: 'rate', type: 'number' },
        { id: fields[1], label: 'on', type: 'boolean' },
      ],
    })
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/add-component-type'])
  })

  it('adds a type with no fields', async () => {
    const f = await start()
    const result = values(await addComponentType(toolContext(f.hub), { target: 'product', label: 'Empty' }))
    expect(result.fields).toEqual([])
  })

  it('adds at the index', async () => {
    const f = await start()
    const result = values(await addComponentType(toolContext(f.hub), { target: 'product', label: 'First', index: 0 }))
    expect(definitionsOf(f)[0]?.id).toBe(result.componentType)
  })
})

describe('addComponentType with smooth', () => {
  it('keeps smooth on the number field only', async () => {
    const f = await start()
    const result = values(
      await addComponentType(toolContext(f.hub), {
        target: 'product',
        label: 'Ball',
        fields: [
          { label: 'x', type: 'number', smooth: true },
          { label: 'name', type: 'string' },
        ],
      }),
    )
    const ball = definitionsOf(f).find((definition) => definition.id === result.componentType)
    expect(ball?.fields).toHaveLength(2)
    expect(ball?.fields[0]).toMatchObject({ label: 'x', type: 'number', smooth: true })
    expect(ball?.fields[1]).toEqual({ id: ball?.fields[1]?.id, label: 'name', type: 'string' })
  })
})

describe('addField', () => {
  it('adds a bytes field with accept, and an asset field with requires', async () => {
    const f = await start()
    const context = toolContext(f.hub)
    const picture = values(
      await addField(context, {
        target: 'product',
        componentType: COLOR,
        label: 'picture',
        type: 'bytes',
        accept: ['image/*'],
      }),
    )
    const sheet = values(
      await addField(context, {
        target: 'product',
        componentType: COLOR,
        label: 'sheet',
        type: 'asset',
        requires: COUNTER,
      }),
    )
    expect(picture.field).toMatch(ID_RULE('fld'))
    expect(sheet.field).toMatch(ID_RULE('fld'))
    const color = definitionsOf(f).find((definition) => definition.id === COLOR)
    expect(color?.fields.slice(1)).toEqual([
      { id: picture.field, label: 'picture', type: 'bytes', accept: ['image/*'] },
      { id: sheet.field, label: 'sheet', type: 'asset', requires: COUNTER },
    ])
  })

  it('adds a smooth number field', async () => {
    const f = await start()
    const result = values(
      await addField(toolContext(f.hub), {
        target: 'product',
        componentType: COLOR,
        label: 'x',
        type: 'number',
        smooth: true,
      }),
    )
    expect(result.field).toMatch(ID_RULE('fld'))
    const color = definitionsOf(f).find((definition) => definition.id === COLOR)
    expect(color?.fields.at(-1)).toEqual({ id: result.field, label: 'x', type: 'number', smooth: true })
  })

  it('refuses a smooth string field with the problem of the store', async () => {
    const f = await start()
    const result = await addField(toolContext(f.hub), {
      target: 'product',
      componentType: COLOR,
      label: 'name',
      type: 'string',
      smooth: true,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toMatch(/^The store refused the change\.\n- /)
      expect(result.text).toContain('smooth')
      expect(result.text).toContain('number')
    }
    expect(f.hub.record()).toEqual([])
  })

  it('refuses a bytes field with no accept with the problem of the store', async () => {
    const f = await start()
    const result = await addField(toolContext(f.hub), {
      target: 'product',
      componentType: COLOR,
      label: 'picture',
      type: 'bytes',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toMatch(/^The store refused the change\.\n- /)
      expect(result.text).toContain('accept')
    }
    expect(f.hub.record()).toEqual([])
  })
})

const COMPONENT_REQUIRES = [{ name: 'image', type: 'bytes' as const, accept: 'image/*' }]

describe('a component field with a requirement', () => {
  it('addField adds the field with the same requires', async () => {
    const f = await start()
    const result = values(
      await addField(toolContext(f.hub), {
        target: 'workbench',
        componentType: CT,
        label: 'target',
        type: 'component',
        requires: COMPONENT_REQUIRES,
      }),
    )
    expect(result.ok).toBe(true)
    const added = (f.hub.read().store as Model).definitions[0]?.fields.at(-1)
    expect(added).toEqual({ id: result.field, label: 'target', type: 'component', requires: COMPONENT_REQUIRES })
  })

  it('addComponentType adds a type with a component field and its requires', async () => {
    const f = await start()
    const result = values(
      await addComponentType(toolContext(f.hub), {
        target: 'workbench',
        label: 'Generator',
        fields: [{ label: 'target', type: 'component', requires: COMPONENT_REQUIRES }],
      }),
    )
    const added = (f.hub.read().store as Model).definitions.find((definition) => definition.id === result.componentType)
    expect(added?.fields[0]).toMatchObject({ type: 'component', requires: COMPONENT_REQUIRES })
  })

  it('addField refuses an item whose name is not a prop name, with the problem of the store', async () => {
    const f = await start()
    const result = await addField(toolContext(f.hub), {
      target: 'workbench',
      componentType: CT,
      label: 'target',
      type: 'component',
      requires: [{ name: 'the image', type: 'bytes' }],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toMatch(/^The store refused the change\.\n- /)
      expect(result.text).toContain('the image')
    }
    expect(f.hub.record()).toEqual([])
    expect((f.hub.read().store as Model).definitions[0]?.fields).toHaveLength(1)
  })

  it('the schema takes the text form and the list form of requires', () => {
    const base = { target: 'product', componentType: COLOR, label: 'x', type: 'asset' } as const
    expect(addFieldSchema.safeParse({ ...base, requires: COUNTER }).success).toBe(true)
    expect(addFieldSchema.safeParse({ ...base, type: 'component', requires: COMPONENT_REQUIRES }).success).toBe(true)
    expect(addFieldSchema.safeParse({ ...base, requires: [{ name: 'a' }] }).success).toBe(false)
  })

  it('the schema takes a field with no requires', () => {
    const base = { target: 'product', componentType: COLOR, label: 'x', type: 'string' } as const
    expect(addFieldSchema.safeParse(base).success).toBe(true)
  })

  it('the schema takes an item with no accept and each field type, and refuses an item with no name or an unknown type', () => {
    const base = { target: 'product', componentType: COLOR, label: 'x', type: 'component' } as const
    expect(addFieldSchema.safeParse({ ...base, requires: [{ name: 'a', type: 'bytes' }] }).success).toBe(true)
    for (const type of FIELD_TYPES) {
      expect(addFieldSchema.safeParse({ ...base, requires: [{ name: 'a', type }] }).success, type).toBe(true)
    }
    expect(addFieldSchema.safeParse({ ...base, requires: [{ name: 'a', type: 'other' }] }).success).toBe(false)
    expect(addFieldSchema.safeParse({ ...base, requires: [{ type: 'bytes' }] }).success).toBe(false)
  })
})

describe('removeComponentType', () => {
  it('gives the problem of the store that names the component of the type', async () => {
    const f = await start()
    const result = await removeComponentType(toolContext(f.hub), { target: 'product', componentType: COLOR })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(COLOR_COMPONENT)
    }
    expect(f.hub.record()).toEqual([])
  })

  it('removes a type that no component has, with no warning', async () => {
    const f = await start(true)
    const result = values(await removeComponentType(toolContext(f.hub), { target: 'product', componentType: UNUSED }))
    expect(result).toEqual({ ok: true, seq: 1 })
    expect(definitionsOf(f).map((definition) => definition.id)).not.toContain(UNUSED)
  })

  it('gives the warning of a script sidecar of the part that names the removed type', async () => {
    const f = await start(true, {
      code: { 'product-code': { 'scripts/Flick.script.json': JSON.stringify({ componentType: UNUSED, props: {} }) } },
    })
    const result = values(await removeComponentType(toolContext(f.hub), { target: 'product', componentType: UNUSED }))
    expect(result).toEqual({
      ok: true,
      seq: 1,
      warnings: ['The script Flick names the removed component type.'],
    })
  })

  it('gives the warning of a sidecar of the part that does not parse', async () => {
    const f = await start(true, { code: { 'product-code': { 'views/Broken.view.json': '{' } } })
    const result = values(await removeComponentType(toolContext(f.hub), { target: 'product', componentType: UNUSED }))
    expect(result).toMatchObject({ ok: true, seq: 1 })
    expect((result.warnings as string[])[0]).toMatch(/^The sidecar Broken\.view\.json is skipped: /)
  })
})

describe('removeField', () => {
  it('gives the warning of each sidecar that maps a prop to the removed field', async () => {
    const folders = {
      product: {
        views: wishemPath('sample-product/views/react'),
        scripts: wishemPath('sample-product/scripts'),
      },
    }
    const f = await start(false, { folders })
    const context = toolContext(f.hub, folders)
    const result = values(await removeField(context, { target: 'product', componentType: COUNTER, field: COUNT_FIELD }))
    expect(result.ok).toBe(true)
    expect(result.warnings).toEqual([
      'The script Count maps the prop count to the removed field.',
      'The view Count maps the prop count to the removed field.',
    ])
    const counter = definitionsOf(f).find((definition) => definition.id === COUNTER)
    expect(counter?.fields).toEqual([])
  })

  it('gives the warning of a view sidecar of the part that is not on the disk', async () => {
    const f = await start(false, {
      code: {
        'product-code': {
          'views/Pulse.view.json': JSON.stringify({
            kind: 'react',
            componentType: IMAGE,
            props: { bytes: BYTES_FIELD },
          }),
        },
      },
    })
    const result = values(
      await removeField(toolContext(f.hub), { target: 'product', componentType: IMAGE, field: BYTES_FIELD }),
    )
    expect(result.warnings).toEqual(['The view Pulse maps the prop bytes to the removed field.'])
  })

  it('gives no warnings key when no sidecar names the field', async () => {
    const f = await start()
    const result = values(
      await removeField(toolContext(f.hub), { target: 'product', componentType: COUNTER, field: COUNT_FIELD }),
    )
    expect(result).toEqual({ ok: true, seq: 1 })
  })
})

describe('an asset-list field', () => {
  const WB_IMAGE = 'ct_eeeeeeee-1111-4111-8111-eeeeeeeeeeee'
  const WB_HOLDER = 'ct_ffffffff-1111-4111-8111-ffffffffffff'
  const BYTES = 'fld_eeeeeeee-2222-4222-8222-eeeeeeeeeeee'

  const workbench = (): Model => ({
    assets: [],
    definitions: [
      { id: WB_IMAGE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      { id: WB_HOLDER, label: 'Holder', fields: [] },
    ],
    entities: [],
  })

  it('addField adds the field to the workbench with the type and requires', async () => {
    fixture = await startFixture({ model: workbench() })
    const added = values(
      await addField(toolContext(fixture.hub), {
        target: 'workbench',
        componentType: WB_HOLDER,
        label: 'outputs',
        type: 'asset-list',
        requires: WB_IMAGE,
      }),
    )
    const holder = (fixture.hub.read().store as Model).definitions.find((definition) => definition.id === WB_HOLDER)
    expect(holder?.fields).toEqual([{ id: added.field, label: 'outputs', type: 'asset-list', requires: WB_IMAGE }])
  })
})

describe('an image-list field', () => {
  const WB_HOLDER = 'ct_ffffffff-1111-4111-8111-ffffffffffff'

  it('addField adds the field to the workbench with the type image-list', async () => {
    fixture = await startFixture({
      model: { assets: [], definitions: [{ id: WB_HOLDER, label: 'Holder', fields: [] }], entities: [] },
    })
    const added = values(
      await addField(toolContext(fixture.hub), {
        target: 'workbench',
        componentType: WB_HOLDER,
        label: 'images',
        type: 'image-list',
      }),
    )
    const holder = (fixture.hub.read().store as Model).definitions.find((definition) => definition.id === WB_HOLDER)
    expect(holder?.fields).toEqual([{ id: added.field, label: 'images', type: 'image-list' }])
  })
})

describe('the schema of an image-list value', () => {
  const HASH = `sha256-${'1'.repeat(64)}`
  const call = (value: unknown) => ({ target: 'workbench', component: 'c_x', field: 'fld_x', value })

  it('takes items with image, candidate, and notes', () => {
    const items = [{ image: HASH, candidate: 'a_x', notes: { changed: 12, kind: 'fill', kept: true } }]
    expect(setFieldSchema.safeParse(call(items)).success).toBe(true)
    expect(setFieldSchema.safeParse(call([{ image: HASH, notes: {} }])).success).toBe(true)
  })

  it('refuses an item with an extra key', () => {
    expect(setFieldSchema.safeParse(call([{ image: HASH, notes: {}, extra: 1 }])).success).toBe(false)
  })

  it('refuses an item with no notes and a note that is not a plain value', () => {
    expect(setFieldSchema.safeParse(call([{ image: HASH }])).success).toBe(false)
    expect(setFieldSchema.safeParse(call([{ image: HASH, notes: { size: { width: 1 } } }])).success).toBe(false)
  })
})

describe('a field of the type component-list', () => {
  it('adds the field with its requirement, and sets a list of component IDs', async () => {
    const f = await start()
    const context = toolContext(f.hub)
    const requires = [{ name: 'output', type: 'image-list' }] as const
    const added = values(
      await addField(
        context,
        addFieldSchema.parse({
          target: 'product',
          componentType: COLOR,
          label: 'stages',
          type: 'component-list',
          requires,
        }),
      ),
    )
    const color = definitionsOf(f).find((definition) => definition.id === COLOR)
    expect(color?.fields.at(-1)).toEqual({ id: added.field, label: 'stages', type: 'component-list', requires })

    const list = [COLOR_COMPONENT]
    values(
      await setField(
        context,
        setFieldSchema.parse({ target: 'product', component: COLOR_COMPONENT, field: added.field, value: list }),
      ),
    )
    const component = (f.hub.read().product as Model).entities
      .flatMap((entity) => entity.components)
      .find((candidate) => candidate.id === COLOR_COMPONENT)
    expect(component?.fields[added.field as string]).toEqual(list)
  })
})

describe('removeComponentType keeps a stage type that a pipeline uses', () => {
  const id = (prefix: string, number: number) => `${prefix}_00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
  const FLIP = id('ct', 1)
  const UNLISTED = id('ct', 2)
  const PICTURE = id('ct', 3)
  const HERO = id('a', 1)
  const VILLAIN = id('a', 2)

  const stageComponent = (number: number, type = FLIP): Component => ({
    id: id('c', number),
    type,
    enabled: true,
    fields: {},
  })

  const pipeline = (number: number, target: string, stages: readonly string[]) => ({
    id: id('e', number),
    enabled: true,
    components: [
      {
        id: id('c', 100 + number),
        type: PIPELINE_TYPE,
        enabled: true,
        fields: { [PIPELINE_FIELDS.target]: target, [PIPELINE_FIELDS.stages]: [...stages] },
      },
    ],
  })

  const asset = (assetId: string, target: string) => ({
    id: assetId,
    enabled: true,
    components: [{ id: target, type: PICTURE, enabled: true, fields: {} }],
  })

  const hubs: Hub[] = []

  afterEach(() => {
    for (const hub of hubs.splice(0)) {
      hub.stop()
    }
  })

  const setup = (): { hub: Hub; context: ToolContext } => {
    const workbench: Model = {
      assets: [],
      definitions: [
        ...builtInDefinitions,
        { id: FLIP, label: 'Flip', fields: [] },
        { id: UNLISTED, label: 'Scale', fields: [] },
      ],
      entities: [
        { id: id('e', 9), enabled: true, components: [stageComponent(1), stageComponent(2), stageComponent(3)] },
        { id: id('e', 8), enabled: true, components: [stageComponent(4, UNLISTED)] },
        pipeline(1, id('c', 11), [id('c', 1), id('c', 2)]),
        pipeline(2, id('c', 12), [id('c', 3)]),
      ],
    }
    const product: Model = {
      definitions: [
        {
          id: PICTURE,
          label: 'Picture',
          fields: [
            { id: id('fld', 1), label: 'bytes', type: 'bytes', accept: ['image/*'] },
            { id: id('fld', 2), label: 'width', type: 'number' },
            { id: id('fld', 3), label: 'height', type: 'number' },
          ],
        },
      ],
      entities: [],
      assets: [asset(HERO, id('c', 11)), asset(VILLAIN, id('c', 12))],
    }
    const hub = createHub({
      subsystems: [
        createStore({ model: workbench }),
        createStore({ id: 'product', model: product }),
        createAssetFilesPart({
          id: PRODUCT_ASSET_FILES_ID,
          paths: { [HERO]: ['assets/hero.png'], [VILLAIN]: ['assets/villain.png'] },
        }),
      ],
    })
    hub.start()
    hubs.push(hub)
    return { hub, context: toolContext(hub) }
  }

  it('refuses a used stage type, and names each file of the pipelines one time', async () => {
    const { hub, context } = setup()

    expect(await removeComponentType(context, { target: 'workbench', componentType: FLIP })).toEqual({
      ok: false,
      text: 'The stage type Flip is used by the pipelines of: assets/hero.png, assets/villain.png. Remove these stages first.',
    })
    expect(hub.record()).toEqual([])
  })

  it('leaves a type that no pipeline lists to the refusal of the store', async () => {
    const { context } = setup()

    const result = await removeComponentType(context, { target: 'workbench', componentType: UNLISTED })

    expect(result).toMatchObject({ ok: false })
    expect(result.ok ? '' : result.text).toContain('The store refused the change.')
  })
})
