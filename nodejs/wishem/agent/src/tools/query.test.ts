import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { MODEL, sampleProductModel, toolContext, wishemPath } from '../test-support.js'
import { query } from './query.js'
import type { ToolContext } from './types.js'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const IMAGE = 'ct_0a1b2c3d-1111-4222-8333-444455556666'
const BYTES_FIELD = 'fld_0a1b2c3d-1111-4222-8333-444455556667'
const HASH = `sha256-${'a'.repeat(64)}`

const hubs: Hub[] = []

const contextOf = (product?: Model, withFolders = true): ToolContext => {
  const subsystems = [
    createStore({ model: MODEL }),
    ...(product === undefined ? [] : [createStore({ id: 'product', model: product })]),
  ]
  const hub = createHub({ subsystems })
  hub.start()
  hubs.push(hub)
  return toolContext(
    hub,
    withFolders ?
      {
        workbench: { views: wishemPath('workbench-app/src/views') },
        product: {
          views: wishemPath('sample-product/views/react'),
          scripts: wishemPath('sample-product/scripts'),
        },
      }
    : {},
  )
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
          id: COUNTER,
          label: 'Counter',
          fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }],
          scripts: [{ name: 'Count', props: { count: COUNT_FIELD } }],
          views: [{ name: 'Count', kind: 'react', props: { count: COUNT_FIELD } }],
          components: 1,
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
      warnings: [],
    })
  })

  it('limits the result to one component type', async () => {
    const result = await value(contextOf(await sampleProductModel()), { target: 'product', componentType: COLOR })
    expect(result.componentTypes.map((type) => type.label)).toEqual(['Color'])
    expect(result.entities).toHaveLength(1)
    expect(result.entities[0].components.map((component) => component.type)).toEqual([COLOR])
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
    const folder = await mkdtemp(join(tmpdir(), 'wishem-query-'))
    try {
      await writeFile(join(folder, 'Bad.script.json'), '{}')
      const context = contextOf(await sampleProductModel(), false)
      const result = await value({ ...context, folders: { product: { scripts: folder } } }, { target: 'product' })
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain('Bad.script.json')
      expect(result.componentTypes[0].scripts).toEqual([])
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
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

  it('gives no asset and counts only the components of the entities', async () => {
    const result = await value(contextOf(imageModel), { target: 'product' })
    expect(result).not.toHaveProperty('assets')
    expect(result.entities).toEqual([])
    expect(result.componentTypes[0].components).toBe(0)
  })
})
