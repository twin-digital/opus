import { createByteIndex, createCode, createStore } from '@thrashplay/wishem-core'
import type { ByteIndexPart, CodePart, ImageItem, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { codeSubsystems, MODEL, sampleProductModel, toolContext, wishemPath } from '../test-support.js'
import { query } from './query.js'
import type { ByteWriter, ToolContext } from './types.js'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const SAMPLE_IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
const SAMPLE_IMAGE_BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'
const SAMPLE_SPRITE = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
const SAMPLE_SPRITE_IMAGE = 'fld_f2d89e57-4d4d-40a1-83b6-872b605cb182'
const IMAGE = 'ct_0a1b2c3d-1111-4222-8333-444455556666'
const BYTES_FIELD = 'fld_0a1b2c3d-1111-4222-8333-444455556667'
const HASH = `sha256-${'a'.repeat(64)}`

const hubs: Hub[] = []

/**
 * The files of the code parts. A part with files replaces the part made from the folders.
 */
interface PartFiles {
  workbench?: CodePart
  product?: CodePart
}

const contextOf = (
  product?: Model,
  withFolders = true,
  workbench: Model = MODEL,
  parts: PartFiles = {},
): ToolContext => {
  const subsystems = [
    createStore({ model: workbench }),
    ...(product === undefined ? [] : [createStore({ id: 'product', model: product })]),
  ]
  const folders: ToolContext['folders'] =
    withFolders ?
      {
        workbench: { views: wishemPath('workbench-app/src/views') },
        product: {
          views: wishemPath('sample-product/views/react'),
          scripts: wishemPath('sample-product/scripts'),
        },
      }
    : {}
  const code = codeSubsystems(folders).map((part) => {
    const files = part.id === 'code' ? parts.workbench : parts.product
    return files === undefined ? part : createCode({ id: part.id, files })
  })
  const hub = createHub({ subsystems: [...subsystems, ...code] })
  hub.start()
  hubs.push(hub)
  return toolContext(hub, folders)
}

afterEach(() => {
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
})

interface QueryValue {
  target: string
  warnings: string[]
  componentTypes: {
    label: string
    fields: Record<string, unknown>[]
    scripts: { name: string }[]
    views: { name: string }[]
    components: number
  }[]
  entities: { components: { type: string; fields: unknown[] }[] }[]
  assets: AssetValue[]
}

interface AssetValue {
  id: string
  name?: string
  enabled: boolean
  uses: number
  components: { type: string; typeLabel: string; fields: Record<string, unknown>[] }[]
}

const value = async (context: ToolContext, args: Parameters<typeof query>[1]) => {
  const result = await query(context, args)
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value as unknown as QueryValue
}

describe('query for the product', () => {
  it('gives the component types, the entity, the scripts, and the views', async () => {
    const result = await value(contextOf(await sampleProductModel()), { target: 'product' })
    expect(result).toEqual({
      target: 'product',
      componentTypes: [
        {
          id: SAMPLE_IMAGE,
          label: 'Image',
          fields: [{ id: SAMPLE_IMAGE_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
          scripts: [],
          views: [],
          components: 0,
        },
        {
          id: COUNTER,
          label: 'Counter',
          fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }],
          scripts: [{ name: 'Count', props: { count: COUNT_FIELD } }],
          views: [{ name: 'Count', kind: 'react', props: { count: COUNT_FIELD } }],
          components: 1,
        },
        {
          id: SAMPLE_SPRITE,
          label: 'Sprite',
          fields: [{ id: SAMPLE_SPRITE_IMAGE, label: 'image', type: 'asset', requires: SAMPLE_IMAGE }],
          scripts: [],
          views: [{ name: 'Sprite', kind: 'react', props: { image: SAMPLE_SPRITE_IMAGE } }],
          components: 0,
        },
        {
          id: COLOR,
          label: 'Color',
          fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
          scripts: [{ name: 'Color', props: { color: COLOR_FIELD } }],
          views: [{ name: 'ClearColor', kind: 'react', props: { color: COLOR_FIELD } }],
          components: 1,
        },
      ],
      entities: [
        {
          id: ENTITY,
          enabled: true,
          components: [
            {
              id: expect.any(String),
              type: COUNTER,
              typeLabel: 'Counter',
              enabled: true,
              fields: [{ id: COUNT_FIELD, label: 'count', value: 0 }],
            },
            {
              id: expect.any(String),
              type: COLOR,
              typeLabel: 'Color',
              enabled: true,
              fields: [{ id: COLOR_FIELD, label: 'color', value: '#1d4ed8' }],
            },
          ],
        },
      ],
      assets: [],
      warnings: [],
    })
  })

  it('limits the result to one component type', async () => {
    const result = await value(contextOf(await sampleProductModel()), { target: 'product', componentType: COLOR })
    expect(result.componentTypes.map((type) => type.label)).toEqual(['Color'])
    expect(result.entities).toHaveLength(1)
    expect(result.entities[0].components.map((component) => component.type)).toEqual([COLOR])
    expect(result.assets).toEqual([])
  })

  it('gives an error result that names a component type that does not exist', async () => {
    const missing = 'ct_00000000-0000-4000-8000-000000000000'
    const result = await query(contextOf(await sampleProductModel()), { target: 'product', componentType: missing })
    expect(result).toMatchObject({ ok: false })
    expect(result.ok ? '' : result.text).toContain(missing)
  })

  it('leaves a field with no value out of fields', async () => {
    const model = await sampleProductModel()
    const component = model.entities[0]?.components[1]
    expect(component).toBeDefined()
    component.fields = {}
    const result = await value(contextOf(model), { target: 'product' })
    expect(result.entities[0].components[1].fields).toEqual([])
  })

  it('gives a warning that names a sidecar that does not parse', async () => {
    const context = contextOf(await sampleProductModel(), true, MODEL, {
      product: { 'scripts/Count.script.json': '{', 'scripts/Bad.script.json': '{}' },
    })
    const result = await value(context, { target: 'product' })
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings[0]).toContain('Bad.script.json')
    expect(result.warnings[1]).toMatch(/^The sidecar Count\.script\.json is skipped:/)
    expect(result.componentTypes.find((type) => type.label === 'Counter')?.scripts).toEqual([])
  })

  it('gives the script of a part that is not on the disk', async () => {
    const context = contextOf(await sampleProductModel(), true, MODEL, {
      product: {
        'scripts/Hold.script.json': JSON.stringify({
          componentType: SAMPLE_SPRITE,
          props: { image: SAMPLE_SPRITE_IMAGE },
        }),
      },
    })
    const result = await value(context, { target: 'product' })
    expect(result.componentTypes.find((type) => type.label === 'Sprite')?.scripts).toEqual([
      { name: 'Hold', props: { image: SAMPLE_SPRITE_IMAGE } },
    ])
    expect(result.componentTypes.find((type) => type.label === 'Color')?.scripts).toEqual([])
  })
})

describe('query for the workbench', () => {
  it('gives the views of the workbench and an empty list of scripts', async () => {
    const result = await value(contextOf(), { target: 'workbench' })
    expect(result.target).toBe('workbench')
    expect(result.componentTypes[0].label).toBe('AppBar')
    expect(result.componentTypes[0].views.map((view) => view.name)).toEqual(['AppBar'])
    expect(result.componentTypes[0].scripts).toEqual([])
  })
})

describe('no product', () => {
  it('gives an error result for the target product', async () => {
    expect(await query(contextOf(), { target: 'product' })).toEqual({
      ok: false,
      text: 'The workbench has no product.',
    })
  })
})

describe('the keys of a field and the assets', () => {
  const imageModel: Model = {
    assets: [
      {
        id: 'a_0a1b2c3d-1111-4222-8333-444455556668',
        enabled: true,
        components: [
          { id: 'c_0a1b2c3d-1111-4222-8333-444455556669', type: IMAGE, enabled: true, fields: { [BYTES_FIELD]: HASH } },
        ],
      },
    ],
    definitions: [
      {
        id: IMAGE,
        label: 'Image',
        fields: [{ id: BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
      },
      {
        id: 'ct_0a1b2c3d-1111-4222-8333-44445555666a',
        label: 'Sprite',
        fields: [{ id: 'fld_0a1b2c3d-1111-4222-8333-44445555666b', label: 'image', type: 'asset', requires: IMAGE }],
      },
    ],
    entities: [],
  }

  it('gives accept of a bytes field and requires of an asset field', async () => {
    const result = await value(contextOf(imageModel), { target: 'product' })
    expect(result.componentTypes[0].fields[0]).toEqual({
      id: BYTES_FIELD,
      label: 'bytes',
      type: 'bytes',
      accept: ['image/*'],
    })
    expect(result.componentTypes[1].fields[0]).toMatchObject({ type: 'asset', requires: IMAGE })
  })
})

describe('the assets', () => {
  const SPRITE = 'ct_0a1b2c3d-1111-4222-8333-44445555666a'
  const SPRITE_IMAGE = 'fld_0a1b2c3d-1111-4222-8333-44445555666b'
  const NOTE = 'ct_0a1b2c3d-1111-4222-8333-44445555666c'
  const RING = 'a_0a1b2c3d-1111-4222-8333-444455556670'
  const COIN = 'a_0a1b2c3d-1111-4222-8333-444455556671'
  const OTHER_HASH = `sha256-${'b'.repeat(64)}`
  const ENTRY = { mediaType: 'image/png', size: 302, width: 64, height: 64 }
  const SVG_ENTRY = { mediaType: 'image/svg+xml', size: 9 }

  const definitions: Model['definitions'] = [
    { id: IMAGE, label: 'Image', fields: [{ id: BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    { id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_IMAGE, label: 'image', type: 'asset', requires: IMAGE }] },
    { id: NOTE, label: 'Note', fields: [] },
  ]

  const imageComponent = (suffix: string, hash: string) => ({
    id: `c_0a1b2c3d-1111-4222-8333-4444555567${suffix}`,
    type: IMAGE,
    enabled: true,
    fields: { [BYTES_FIELD]: hash },
  })
  const spriteComponent = (suffix: string, asset: string) => ({
    id: `c_0a1b2c3d-1111-4222-8333-4444555567${suffix}`,
    type: SPRITE,
    enabled: true,
    fields: { [SPRITE_IMAGE]: asset },
  })
  const noteComponent = (suffix: string) => ({
    id: `c_0a1b2c3d-1111-4222-8333-4444555567${suffix}`,
    type: NOTE,
    enabled: true,
    fields: {},
  })
  const entity = (components: Model['entities'][number]['components']) => ({
    id: 'e_0a1b2c3d-1111-4222-8333-444455556680',
    enabled: true,
    components,
  })

  const model = (overrides: Partial<Model> = {}): Model => ({
    assets: [{ id: RING, enabled: true, components: [imageComponent('20', HASH)] }],
    definitions,
    entities: [],
    ...overrides,
  })

  /**
   * A context whose hub holds the model as the product, the workbench as `store`, and the byte indexes.
   */
  const indexed = (product: Model, indexes: Record<string, ByteIndexPart>, workbench: Model = MODEL): ToolContext => {
    const hub = createHub({
      subsystems: [
        createStore({ model: workbench }),
        createStore({ id: 'product', model: product }),
        ...Object.entries(indexes).map(([id, entries]) => createByteIndex({ id, entries })),
      ],
    })
    hub.start()
    hubs.push(hub)
    return toolContext(hub)
  }

  const firstField = (result: QueryValue) => result.assets[0].components[0].fields[0]

  it('gives each asset with its components and counts the components of the assets', async () => {
    const result = await value(contextOf(model()), { target: 'product' })
    expect(result.entities).toEqual([])
    expect(result.assets).toHaveLength(1)
    expect(result.assets[0]).toMatchObject({
      id: RING,
      enabled: true,
      components: [{ type: IMAGE, typeLabel: 'Image' }],
    })
    expect(result.componentTypes[0].components).toBe(1)
  })

  it('counts the components of the entities and of the assets', async () => {
    const context = contextOf(model({ entities: [entity([imageComponent('21', HASH)])] }))
    const result = await value(context, { target: 'product' })
    expect(result.componentTypes[0].components).toBe(2)
  })

  it('limits the entities, the assets, and the count to the component type', async () => {
    const context = contextOf(
      model({
        assets: [
          { id: RING, enabled: true, components: [imageComponent('20', HASH), noteComponent('22')] },
          { id: COIN, enabled: true, components: [noteComponent('23')] },
        ],
        entities: [entity([noteComponent('24')])],
      }),
    )
    const result = await value(context, { target: 'product', componentType: IMAGE })
    expect(result.componentTypes.map((type) => type.label)).toEqual(['Image'])
    expect(result.componentTypes[0].components).toBe(1)
    expect(result.entities).toEqual([])
    expect(result.assets.map((asset) => asset.id)).toEqual([RING])
    expect(result.assets[0].components.map((component) => component.type)).toEqual([IMAGE])
  })

  it('counts the uses of an asset by the entities and by the other assets', async () => {
    const context = contextOf(
      model({
        assets: [
          { id: RING, enabled: true, components: [imageComponent('20', HASH)] },
          { id: COIN, enabled: true, components: [imageComponent('28', OTHER_HASH), spriteComponent('25', RING)] },
        ],
        entities: [entity([spriteComponent('26', RING), spriteComponent('27', COIN)])],
      }),
    )
    const result = await value(context, { target: 'product' })
    expect(result.assets.map(({ id, uses }) => ({ id, uses }))).toEqual([
      { id: RING, uses: 2 },
      { id: COIN, uses: 1 },
    ])
  })

  it('counts each list item and each asset value as one use', async () => {
    const LIST_TYPE = 'ct_0a1b2c3d-1111-4222-8333-444455556700'
    const LIST_FIELD = 'fld_0a1b2c3d-1111-4222-8333-444455556701'
    const PICKED = 'fld_0a1b2c3d-1111-4222-8333-444455556702'
    const holder = {
      id: ENTITY,
      enabled: true,
      components: [
        {
          id: 'c_0a1b2c3d-1111-4222-8333-444455556703',
          type: LIST_TYPE,
          enabled: true,
          fields: { [LIST_FIELD]: [RING, COIN], [PICKED]: RING },
        },
      ],
    }
    const product = model({
      assets: [
        { id: RING, enabled: true, components: [imageComponent('20', HASH)] },
        { id: COIN, enabled: true, components: [imageComponent('28', OTHER_HASH)] },
      ],
      definitions: [
        ...definitions,
        {
          id: LIST_TYPE,
          label: 'Generator',
          fields: [
            { id: LIST_FIELD, label: 'outputs', type: 'asset-list', requires: IMAGE },
            { id: PICKED, label: 'picked', type: 'asset', requires: IMAGE },
          ],
        },
      ],
      entities: [holder],
    })
    const result = await value(contextOf(product), { target: 'product' })
    expect(result.assets.map(({ id, uses }) => ({ id, uses }))).toEqual([
      { id: RING, uses: 2 },
      { id: COIN, uses: 1 },
    ])
  })

  it('counts two items of one candidate as uses 2 and gives no key bytes on an image-list value', async () => {
    const LIST = 'ct_0a1b2c3d-1111-4222-8333-444455556710'
    const IMAGES = 'fld_0a1b2c3d-1111-4222-8333-444455556711'
    const OWNER = 'e_0a1b2c3d-1111-4222-8333-444455556712'
    const items: ImageItem[] = [
      { image: HASH, candidate: RING, notes: {} },
      { image: OTHER_HASH, candidate: RING, notes: { changed: 3 } },
    ]
    const product = model({
      definitions: [
        ...definitions,
        { id: LIST, label: 'Step', fields: [{ id: IMAGES, label: 'images', type: 'image-list' }] },
      ],
      entities: [
        {
          id: OWNER,
          enabled: true,
          components: [
            { id: 'c_0a1b2c3d-1111-4222-8333-444455556713', type: LIST, enabled: true, fields: { [IMAGES]: items } },
          ],
        },
      ],
    })
    const result = await value(contextOf(product), { target: 'product' })
    expect(result.assets[0].uses).toBe(2)
    const field = result.entities[0].components[0].fields[0]
    expect(field).toEqual({ id: IMAGES, label: 'images', value: items })
    expect(field).not.toHaveProperty('bytes')
  })

  it('gives uses 0 for an asset that no field names', async () => {
    const result = await value(contextOf(model()), { target: 'product' })
    expect(result.assets[0].uses).toBe(0)
  })

  it('counts the uses when the filter hides the components that use the asset', async () => {
    const context = contextOf(model({ entities: [entity([spriteComponent('26', RING)])] }))
    const result = await value(context, { target: 'product', componentType: IMAGE })
    expect(result.assets[0].uses).toBe(1)
  })

  it('gives the entry of a hash on a bytes field of an asset', async () => {
    const result = await value(indexed(model(), { 'product-bytes': { [HASH]: ENTRY } }), { target: 'product' })
    expect(firstField(result)).toEqual({ id: BYTES_FIELD, label: 'bytes', value: HASH, bytes: ENTRY })
  })

  /**
   * A byte writer that has the asset file `assets/hero.png` for the first component of `RING`.
   */
  const named: ByteWriter = {
    put: () => Promise.reject(new Error('no put')),
    read: () => Promise.resolve(undefined),
    fileOf: (asset, component, field) =>
      asset === RING && component === imageComponent('20', HASH).id && field === BYTES_FIELD ?
        'assets/hero.png'
      : undefined,
  }

  it('gives the asset file of a bytes field of an asset', async () => {
    const context = { ...indexed(model(), {}), bytes: { product: named } }
    const result = await value(context, { target: 'product' })
    expect(firstField(result)).toMatchObject({ value: HASH, file: 'assets/hero.png' })
  })

  it('gives no key file for a value with no asset file, and for a value of an entity', async () => {
    const product = model({
      assets: [{ id: COIN, enabled: true, components: [imageComponent('28', OTHER_HASH)] }],
      entities: [entity([imageComponent('20', HASH)])],
    })
    const result = await value({ ...indexed(product, {}), bytes: { product: named } }, { target: 'product' })
    expect(firstField(result)).not.toHaveProperty('file')
    expect(result.entities[0].components[0].fields[0]).not.toHaveProperty('file')
  })

  it('gives null for a hash with no entry', async () => {
    const result = await value(indexed(model(), { 'product-bytes': { [OTHER_HASH]: ENTRY } }), { target: 'product' })
    expect(firstField(result)).toMatchObject({ value: HASH, bytes: null })
  })

  it('gives null when the target has no byte index', async () => {
    const result = await value(indexed(model(), {}), { target: 'product' })
    expect(firstField(result)).toMatchObject({ value: HASH, bytes: null })
  })

  it('gives the entry on a bytes field of an entity', async () => {
    const context = indexed(model({ assets: [], entities: [entity([imageComponent('21', HASH)])] }), {
      'product-bytes': { [HASH]: ENTRY },
    })
    const result = await value(context, { target: 'product' })
    expect(result.entities[0].components[0].fields[0]).toMatchObject({ value: HASH, bytes: ENTRY })
  })

  it('gives each field the entry of its own hash, and no key bytes on an asset field', async () => {
    const context = indexed(
      model({
        assets: [
          { id: RING, enabled: true, components: [imageComponent('20', HASH)] },
          { id: COIN, enabled: true, components: [imageComponent('28', OTHER_HASH), spriteComponent('29', RING)] },
        ],
      }),
      { 'product-bytes': { [HASH]: ENTRY, [OTHER_HASH]: SVG_ENTRY } },
    )
    const [ring, coin] = (await value(context, { target: 'product' })).assets
    expect(ring.components[0].fields[0]).toMatchObject({ bytes: ENTRY })
    expect(coin.components[0].fields[0]).toMatchObject({ value: OTHER_HASH, bytes: SVG_ENTRY })
    expect(coin.components[1].fields[0]).toEqual({ id: SPRITE_IMAGE, label: 'image', value: RING })
  })

  it('gives no key bytes for a field of a different type', async () => {
    const result = await value(contextOf(await sampleProductModel()), { target: 'product' })
    const field = result.entities[0].components[1].fields[0]
    expect(field).toEqual({ id: COLOR_FIELD, label: 'color', value: '#1d4ed8' })
    expect(field).not.toHaveProperty('bytes')
  })

  it('reads the part of the byte index of the product, not of the workbench', async () => {
    const context = indexed(model(), {
      bytes: { [HASH]: { mediaType: 'image/gif', size: 1 } },
      'product-bytes': { [HASH]: ENTRY },
    })
    const result = await value(context, { target: 'product' })
    expect(firstField(result)).toMatchObject({ bytes: ENTRY })
  })

  it('reads the part of the byte index of the workbench for the target workbench', async () => {
    const context = indexed(
      MODEL,
      { bytes: { [HASH]: ENTRY }, 'product-bytes': { [HASH]: { mediaType: 'image/gif', size: 1 } } },
      model(),
    )
    const result = await value(context, { target: 'workbench' })
    expect(firstField(result)).toMatchObject({ bytes: ENTRY })
  })

  it('reads the part that byteIndexes names', async () => {
    const base = indexed(model(), { custom: { [HASH]: ENTRY } })
    const context = { ...base, byteIndexes: { workbench: 'bytes', product: 'custom' } }
    const result = await value(context, { target: 'product' })
    expect(firstField(result)).toMatchObject({ bytes: ENTRY })
  })

  describe('the name', () => {
    const NAME_TYPE = 'ct_0a1b2c3d-1111-4222-8333-44445555666d'
    const NAME_FIELD = 'fld_0a1b2c3d-1111-4222-8333-44445555666e'
    const nameDefinitions: Model['definitions'] = [
      ...definitions,
      { id: NAME_TYPE, label: 'Name', fields: [{ id: NAME_FIELD, label: 'Name', type: 'string' }] },
    ]
    const nameComponent = (suffix: string, name: string) => ({
      id: `c_0a1b2c3d-1111-4222-8333-4444555567${suffix}`,
      type: NAME_TYPE,
      enabled: true,
      fields: { [NAME_FIELD]: name },
    })

    it('gives the name of an asset with a name', async () => {
      const context = contextOf(
        model({
          definitions: nameDefinitions,
          assets: [
            { id: RING, enabled: true, components: [imageComponent('20', HASH), nameComponent('30', 'Gold ring')] },
          ],
        }),
      )
      const result = await value(context, { target: 'product' })
      expect(result.assets[0]).toMatchObject({ id: RING, name: 'Gold ring' })
    })

    it('gives no key name to an asset with no name', async () => {
      const context = contextOf(model({ definitions: nameDefinitions }))
      const result = await value(context, { target: 'product' })
      expect(result.assets[0]).not.toHaveProperty('name')
    })

    it('gives the name when componentType hides the Name component', async () => {
      const context = contextOf(
        model({
          definitions: nameDefinitions,
          assets: [
            { id: RING, enabled: true, components: [imageComponent('20', HASH), nameComponent('30', 'Gold ring')] },
          ],
        }),
      )
      const result = await value(context, { target: 'product', componentType: IMAGE })
      expect(result.assets).toHaveLength(1)
      expect(result.assets[0].name).toBe('Gold ring')
      expect(result.assets[0].components.map((component) => component.type)).toEqual([IMAGE])
    })

    it('puts the keys of an asset in the order id, name, enabled, uses, components', async () => {
      const context = contextOf(
        model({
          definitions: nameDefinitions,
          assets: [{ id: RING, enabled: true, components: [nameComponent('30', 'Gold ring')] }],
        }),
      )
      const result = await value(context, { target: 'product' })
      expect(Object.keys(result.assets[0])).toEqual(['id', 'name', 'enabled', 'uses', 'components'])
    })

    describe('of an entity', () => {
      const coinDefinitions: Model['definitions'] = [...nameDefinitions]
      const coinEntity = (components: Model['entities'][number]['components']) => ({
        id: 'e_0a1b2c3d-1111-4222-8333-444455556690',
        enabled: true,
        components,
      })

      it('gives the name of an entity with a name', async () => {
        const context = contextOf(
          model({
            definitions: coinDefinitions,
            entities: [coinEntity([noteComponent('21'), nameComponent('31', 'Gold coin')])],
          }),
        )
        const result = await value(context, { target: 'product' })
        expect(result.entities[0]).toMatchObject({ name: 'Gold coin' })
      })

      it('gives no key name to an entity with no name', async () => {
        const context = contextOf(
          model({ definitions: coinDefinitions, entities: [coinEntity([noteComponent('21')])] }),
        )
        const result = await value(context, { target: 'product' })
        expect(result.entities[0]).not.toHaveProperty('name')
      })

      it('gives the name when componentType hides the Name component', async () => {
        const context = contextOf(
          model({
            definitions: coinDefinitions,
            entities: [coinEntity([noteComponent('21'), nameComponent('31', 'Gold coin')])],
          }),
        )
        const result = await value(context, { target: 'product', componentType: NOTE })
        expect(result.entities).toHaveLength(1)
        expect(result.entities[0]).toMatchObject({ name: 'Gold coin' })
        expect(result.entities[0].components.map((component) => component.type)).toEqual([NOTE])
      })

      it('puts the keys of an entity in the order id, name, enabled, components', async () => {
        const context = contextOf(
          model({ definitions: coinDefinitions, entities: [coinEntity([nameComponent('31', 'Gold coin')])] }),
        )
        const result = await value(context, { target: 'product' })
        expect(Object.keys(result.entities[0])).toEqual(['id', 'name', 'enabled', 'components'])
      })
    })
  })
})

describe('the warnings of the component references', () => {
  const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
  const SPRITE_IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
  const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const TARGET_FIELD = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
  const OTHER = 'ct_4c5d6e7f-8a9b-4cad-9e1f-3a4b5c6d7e8f'
  const OTHER_FIELD = 'fld_5d6e7f8a-9bac-4dbe-8f20-4b5c6d7e8f90'
  const REQUIRES = [{ name: 'image', type: 'bytes' as const, accept: 'image/*' }]

  const spriteModel = (label: string): Model => ({
    assets: [
      {
        id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
        enabled: true,
        components: [{ id: SPRITE_COMPONENT, type: SPRITE, enabled: true, fields: {} }],
      },
    ],
    definitions: [
      { id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_IMAGE, label, type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: [],
  })

  const component = (id: string, type: string, field: string, value: string) => ({
    id,
    type,
    enabled: true,
    fields: { [field]: value },
  })

  const workbenchModel = (value = SPRITE_COMPONENT): Model => ({
    assets: [],
    definitions: [
      {
        id: GENERATOR,
        label: 'Generator',
        fields: [{ id: TARGET_FIELD, label: 'target', type: 'component', requires: REQUIRES }],
      },
      {
        id: OTHER,
        label: 'Other',
        fields: [{ id: OTHER_FIELD, label: 'target', type: 'component', requires: REQUIRES }],
      },
    ],
    entities: [
      {
        id: 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b',
        enabled: true,
        components: [
          component('c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a', GENERATOR, TARGET_FIELD, value),
          component('c_6e7f8a9b-acbd-4ecf-8031-5c6d7e8f9a01', OTHER, OTHER_FIELD, value),
        ],
      },
    ],
  })

  it('gives the line of a reference that is not valid, and the requires of the field', async () => {
    const context = contextOf(spriteModel('picture'), false, workbenchModel())
    const result = await value(context, { target: 'workbench' })
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings[0]).toContain(SPRITE_COMPONENT)
    expect(result.warnings[0]).toContain('"image" of the type "bytes" that accepts "image/*"')
    expect(result.componentTypes[0].fields[0]).toMatchObject({ type: 'component', requires: REQUIRES })
  })

  it('gives the field of a list of components, its value, and a line for each item that is not valid', async () => {
    const MISSING_COMPONENT = 'c_00000000-0000-4000-8000-000000000000'
    const base = workbenchModel()
    const model: Model = {
      ...base,
      definitions: [
        {
          id: GENERATOR,
          label: 'Generator',
          fields: [{ id: TARGET_FIELD, label: 'stages', type: 'component-list', requires: REQUIRES }],
        },
      ],
      entities: [
        {
          id: 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b',
          enabled: true,
          components: [
            {
              id: 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a',
              type: GENERATOR,
              enabled: true,
              fields: { [TARGET_FIELD]: [SPRITE_COMPONENT, MISSING_COMPONENT] },
            },
          ],
        },
      ],
    }
    const result = await value(contextOf(spriteModel('image'), false, model), { target: 'workbench' })
    expect(result.componentTypes[0].fields[0]).toMatchObject({ type: 'component-list', requires: REQUIRES })
    expect(result.entities[0]?.components[0]?.fields[0]).toMatchObject({ value: [SPRITE_COMPONENT, MISSING_COMPONENT] })
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain(MISSING_COMPONENT)
    expect(result.warnings[0]).toContain('at the index 1')
  })

  it('gives no line for a valid reference into the product', async () => {
    const result = await value(contextOf(spriteModel('image'), false, workbenchModel()), { target: 'workbench' })
    expect(result.warnings).toEqual([])
  })

  it('gives the lines of the sidecars first', async () => {
    const context = contextOf(spriteModel('picture'), false, workbenchModel(), {
      workbench: { 'scripts/Bad.script.json': '{}' },
    })
    const result = await value(context, { target: 'workbench' })
    expect(result.warnings).toHaveLength(3)
    expect(result.warnings[0]).toContain('Bad.script.json')
    expect(result.warnings[1]).toContain(SPRITE_COMPONENT)
  })

  it('gives the target product no other model', async () => {
    const workbenchOnly = 'c_00000000-0000-4000-8000-000000000000'
    const product: Model = {
      ...spriteModel('image'),
      definitions: [...spriteModel('image').definitions, ...workbenchModel().definitions],
      entities: workbenchModel(workbenchOnly).entities,
    }
    const workbench = JSON.parse(JSON.stringify(spriteModel('image')).replace(SPRITE_COMPONENT, workbenchOnly)) as Model
    const result = await value(contextOf(product, false, workbench), { target: 'product' })
    expect(result.warnings).toHaveLength(2)
  })

  it('limits the lines to the components of the type componentType', async () => {
    const context = contextOf(spriteModel('picture'), false, workbenchModel())
    const result = await value(context, { target: 'workbench', componentType: OTHER })
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain('"target" of "Other"')
  })

  it('limits the lines to the owner of the component, in the assets and in the entities', async () => {
    const missing = 'c_a1b2c3d4-0000-4000-8000-000000000001'
    const base = workbenchModel()
    const model: Model = {
      ...base,
      entities: [
        { id: 'e_1a2b3c4d-0000-4000-8000-000000000002', enabled: true, components: [] },
        {
          id: 'e_1a2b3c4d-0000-4000-8000-000000000003',
          enabled: true,
          components: [component('c_1a2b3c4d-0000-4000-8000-000000000004', OTHER, OTHER_FIELD, missing)],
        },
      ],
      assets: [
        {
          id: 'a_1a2b3c4d-0000-4000-8000-000000000005',
          enabled: true,
          components: [component('c_1a2b3c4d-0000-4000-8000-000000000006', OTHER, OTHER_FIELD, missing)],
        },
        {
          id: 'a_1a2b3c4d-0000-4000-8000-000000000007',
          enabled: true,
          components: [
            component('c_1a2b3c4d-0000-4000-8000-000000000008', OTHER, OTHER_FIELD, missing),
            component('c_1a2b3c4d-0000-4000-8000-000000000009', GENERATOR, TARGET_FIELD, missing),
          ],
        },
      ],
    }
    const context = contextOf(undefined, false, model)
    expect((await value(context, { target: 'workbench' })).warnings).toHaveLength(4)
    const result = await value(context, { target: 'workbench', componentType: GENERATOR })
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain('Asset')
    expect(result.warnings[0]).toContain('"target" of "Generator"')
  })

  it('gives no line for a problem that is not a component reference', async () => {
    const base = workbenchModel(SPRITE_COMPONENT)
    const model: Model = {
      ...base,
      definitions: [...base.definitions, { id: SPRITE, label: 'Other', fields: [] }],
    }
    const context = contextOf(spriteModel('image'), false, model)
    expect((await value(context, { target: 'workbench' })).warnings).toEqual([])
    expect((await value(context, { target: 'workbench', componentType: OTHER })).warnings).toEqual([])
  })
})
