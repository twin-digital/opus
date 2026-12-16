import type { Model } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { nameOf } from '@thrashplay/wishem-core'
import { sampleProductModel, startFixture, toolContext } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import {
  addComponent,
  addEntity,
  clearField,
  duplicateEntity,
  removeComponent,
  removeEntity,
  setEnabled,
  setEntityName,
  setField,
} from './entities.js'
import { query } from './query.js'
import { addComponentType, addField, removeComponentType, removeField } from './definitions.js'
import type { ToolContext, ToolResult } from './types.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const COUNT_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'

const ASSET = 'a_5c1e7d30-92b4-4f68-b1a7-3e0d6c8f2a15'
const ASSET_COUNT_COMPONENT = 'c_a1d4e7f2-3b5c-4d69-8e0a-9f2b6c1d3e58'
const ASSET_COLOR_COMPONENT = 'c_b2e5f8a3-4c6d-4e7a-9f1b-0a3c7d2e4f69'

const ID_RULE = (prefix: string) =>
  new RegExp(`^${prefix}_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

let fixture: Fixture | undefined

afterEach(async () => {
  await fixture?.stop()
  fixture = undefined
})

const start = async () => {
  fixture = await startFixture({ product: await sampleProductModel() })
  return fixture
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const productOf = (f: Fixture) => f.hub.read().product as Model

describe('addEntity', () => {
  it('sends one add-entity input with two components, and gives the IDs in their order', async () => {
    const f = await start()
    const result = values(
      await addEntity(toolContext(f.hub), {
        target: 'product',
        components: [
          { type: COUNTER, fields: { [COUNT_FIELD]: 5 } },
          { type: COLOR, fields: { [COLOR_FIELD]: '#000000' }, enabled: false },
        ],
      }),
    )
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/add-entity'])
    expect(result.entity).toMatch(ID_RULE('e'))
    const ids = result.components as string[]
    expect(ids).toHaveLength(2)
    ids.forEach((id) => {
      expect(id).toMatch(ID_RULE('c'))
    })
    const added = productOf(f).entities.at(-1)
    expect(added?.id).toBe(result.entity)
    expect(added?.components.map((component) => component.id)).toEqual(ids)
    expect(added?.components.map((component) => component.enabled)).toEqual([true, false])
  })

  it('adds an entity with no components', async () => {
    const f = await start()
    const result = values(await addEntity(toolContext(f.hub), { target: 'product' }))
    expect(result.components).toEqual([])
  })
})

describe('duplicateEntity', () => {
  const LINK = 'ct_1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
  const TO_FIELD = 'fld_2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f60'
  const LINK_COMPONENT = 'c_4f5a6b7c-8d9e-4f0a-8b2c-3d4e5f607182'

  const startWithLink = async () => {
    const product = await sampleProductModel()
    product.definitions.push({ id: LINK, label: 'Link', fields: [{ id: TO_FIELD, label: 'to', type: 'component' }] })
    product.entities[0]?.components.push({
      id: LINK_COMPONENT,
      type: LINK,
      enabled: true,
      fields: { [TO_FIELD]: COUNT_COMPONENT },
    })
    fixture = await startFixture({ product })
    return fixture
  }

  it('duplicateEntity sends one add-entity input after the original, and the link names the copy', async () => {
    const f = await startWithLink()
    const result = values(await duplicateEntity(toolContext(f.hub), { target: 'product', entity: ENTITY }))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/add-entity'])
    expect(result.entity).toMatch(ID_RULE('e'))
    const ids = result.components as string[]
    expect(ids).toHaveLength(3)
    ids.forEach((id) => {
      expect(id).toMatch(ID_RULE('c'))
    })
    const entities = productOf(f).entities
    expect(entities.map((entity) => entity.id)).toEqual([ENTITY, result.entity])
    const copy = entities[1]
    expect(copy.components.map((component) => component.id)).toEqual(ids)
    expect(copy.components[2]?.fields[TO_FIELD]).toBe(ids[0])
    expect(entities[0]?.components[2]?.fields[TO_FIELD]).toBe(COUNT_COMPONENT)
  })

  it('duplicateEntity refuses the ID of an asset, and sends no input', async () => {
    const product = await sampleProductModel()
    product.assets = [{ id: ASSET, enabled: true, components: [] }]
    fixture = await startFixture({ product })
    const result = await duplicateEntity(toolContext(fixture.hub), { target: 'product', entity: ASSET })
    expect(result).toEqual({ ok: false, text: `The product has no entity ${ASSET}.` })
    expect(fixture.hub.record()).toEqual([])
  })
})

describe('addComponent', () => {
  it('adds the component at the end of the components of the entity', async () => {
    const f = await start()
    const result = values(
      await addComponent(toolContext(f.hub), {
        target: 'product',
        entity: ENTITY,
        type: COUNTER,
        fields: { [COUNT_FIELD]: 9 },
      }),
    )
    expect(result.component).toMatch(ID_RULE('c'))
    const components = productOf(f).entities[0]?.components ?? []
    expect(components.at(-1)?.id).toBe(result.component)
    expect(components).toHaveLength(3)
  })

  it('gives the problem of the store for an entity that does not exist', async () => {
    const f = await start()
    const result = await addComponent(toolContext(f.hub), {
      target: 'product',
      entity: 'e_00000000-0000-4000-8000-000000000000',
      type: COUNTER,
    })
    expect(result.ok).toBe(false)
    expect(f.hub.record()).toEqual([])
  })
})

describe('removeComponent, removeEntity, clearField', () => {
  it('removeComponent removes the component', async () => {
    const f = await start()
    values(await removeComponent(toolContext(f.hub), { target: 'product', component: COLOR_COMPONENT }))
    expect(productOf(f).entities[0]?.components.map((component) => component.id)).toEqual([COUNT_COMPONENT])
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/remove-component'])
  })

  it('removeComponent removes a component of an asset and keeps the other component', async () => {
    const product = await sampleProductModel()
    product.assets = [
      {
        id: ASSET,
        enabled: true,
        components: [
          { id: ASSET_COUNT_COMPONENT, type: COUNTER, enabled: true, fields: { [COUNT_FIELD]: 3 } },
          { id: ASSET_COLOR_COMPONENT, type: COLOR, enabled: true, fields: { [COLOR_FIELD]: '#112233' } },
        ],
      },
    ]
    fixture = await startFixture({ product })
    const f = fixture
    const result = await removeComponent(toolContext(f.hub), { target: 'product', component: ASSET_COUNT_COMPONENT })
    expect(result).toMatchObject({ ok: true, value: { ok: true, seq: expect.any(Number) as number } })
    expect(productOf(f).assets[0]?.components.map((component) => component.id)).toEqual([ASSET_COLOR_COMPONENT])
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/remove-component'])
  })

  it('removeEntity removes the entity', async () => {
    const f = await start()
    values(await removeEntity(toolContext(f.hub), { target: 'product', entity: ENTITY }))
    expect(productOf(f).entities).toEqual([])
  })

  it('clearField removes the value', async () => {
    const f = await start()
    values(await clearField(toolContext(f.hub), { target: 'product', component: COLOR_COMPONENT, field: COLOR_FIELD }))
    expect(productOf(f).entities[0]?.components[1]?.fields).toEqual({})
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/clear-field'])
  })
})

describe('setEnabled', () => {
  it('sends set-entity-enabled for an e_ ID', async () => {
    const f = await start()
    values(await setEnabled(toolContext(f.hub), { target: 'product', id: ENTITY, enabled: false }))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/set-entity-enabled'])
    expect(productOf(f).entities[0]?.enabled).toBe(false)
  })

  it('sends set-component-enabled for a c_ ID', async () => {
    const f = await start()
    values(await setEnabled(toolContext(f.hub), { target: 'product', id: COLOR_COMPONENT, enabled: false }))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/set-component-enabled'])
    expect(productOf(f).entities[0]?.components[1]?.enabled).toBe(false)
  })

  it.each([COUNTER, COUNT_FIELD])('refuses %s and names the argument id', async (id) => {
    const f = await start()
    const result = await setEnabled(toolContext(f.hub), { target: 'product', id, enabled: true })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain('"id"')
    }
    expect(f.hub.record()).toEqual([])
  })
})

describe('setEntityName', () => {
  const nameOfEntity = (f: Fixture) => nameOf(productOf(f).entities[0], productOf(f).definitions)

  it('names an entity of a target with no type Name, with one set-entity-name input', async () => {
    const f = await start()
    const result = values(
      await setEntityName(toolContext(f.hub), { target: 'product', entity: ENTITY, name: 'Gold coin' }),
    )
    expect(result.ok).toBe(true)
    expect(result.seq).toEqual(expect.any(Number))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/set-entity-name'])
    expect(productOf(f).definitions.some((definition) => definition.label === 'Name')).toBe(true)
    const queried = values(await query(toolContext(f.hub), { target: 'product' }))
    expect((queried.entities as { id: string; name?: string }[]).find((e) => e.id === ENTITY)?.name).toBe('Gold coin')
  })

  it('sends three new IDs of the forms ct_, fld_, and c_', async () => {
    const f = await start()
    values(await setEntityName(toolContext(f.hub), { target: 'product', entity: ENTITY, name: 'Gold coin' }))
    const payload = f.hub.record()[0]?.payload as { ids: { componentType: string; field: string; component: string } }
    expect(payload.ids.componentType).toMatch(ID_RULE('ct'))
    expect(payload.ids.field).toMatch(ID_RULE('fld'))
    expect(payload.ids.component).toMatch(ID_RULE('c'))
  })

  it('clears the name with an empty name', async () => {
    const f = await start()
    values(await setEntityName(toolContext(f.hub), { target: 'product', entity: ENTITY, name: 'Gold coin' }))
    expect(nameOfEntity(f)).toBe('Gold coin')
    values(await setEntityName(toolContext(f.hub), { target: 'product', entity: ENTITY, name: '' }))
    expect(f.hub.record().map((input) => input.type)).toEqual(['product/set-entity-name', 'product/set-entity-name'])
    expect(nameOfEntity(f)).toBeUndefined()
    const queried = values(await query(toolContext(f.hub), { target: 'product' }))
    expect((queried.entities as object[])[0]).not.toHaveProperty('name')
  })

  it('refuses an entity that does not exist and records no input', async () => {
    const f = await start()
    const id = 'e_00000000-0000-4000-8000-000000000000'
    const result = await setEntityName(toolContext(f.hub), { target: 'product', entity: id, name: 'x' })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.text).toContain(`No entity has the ID "${id}"`)
    }
    expect(f.hub.record()).toEqual([])
  })
})

describe('the target of the change tools', () => {
  it('sends one store/set-field input for the target workbench', async () => {
    const barType = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
    const titleField = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
    const component = 'c_11111111-1111-4111-8111-111111111111'
    fixture = await startFixture({
      model: {
        assets: [],
        definitions: [{ id: barType, label: 'AppBar', fields: [{ id: titleField, label: 'title', type: 'string' }] }],
        entities: [
          {
            id: 'e_22222222-2222-4222-8222-222222222222',
            enabled: true,
            components: [{ id: component, type: barType, enabled: true, fields: { [titleField]: 'Wishem' } }],
          },
        ],
      },
    })
    const result = await setField(toolContext(fixture.hub), {
      target: 'workbench',
      component,
      field: titleField,
      value: 'Hello',
    })
    expect(result.ok).toBe(true)
    expect(fixture.hub.record().map((input) => input.type)).toEqual(['store/set-field'])
  })

  const NO_PRODUCT = { ok: false, text: 'The workbench has no product.' }

  it.each([
    ['addEntity', (c: ToolContext) => addEntity(c, { target: 'product' })],
    ['removeEntity', (c: ToolContext) => removeEntity(c, { target: 'product', entity: ENTITY })],
    ['duplicateEntity', (c: ToolContext) => duplicateEntity(c, { target: 'product', entity: ENTITY })],
    ['addComponent', (c: ToolContext) => addComponent(c, { target: 'product', entity: ENTITY, type: COUNTER })],
    ['removeComponent', (c: ToolContext) => removeComponent(c, { target: 'product', component: COUNT_COMPONENT })],
    [
      'setField',
      (c: ToolContext) => setField(c, { target: 'product', component: COUNT_COMPONENT, field: COUNT_FIELD, value: 1 }),
    ],
    [
      'clearField',
      (c: ToolContext) => clearField(c, { target: 'product', component: COUNT_COMPONENT, field: COUNT_FIELD }),
    ],
    ['setEnabled', (c: ToolContext) => setEnabled(c, { target: 'product', id: ENTITY, enabled: true })],
    ['setEnabled with a bad ID', (c: ToolContext) => setEnabled(c, { target: 'product', id: 'x_1', enabled: true })],
    ['setEntityName', (c: ToolContext) => setEntityName(c, { target: 'product', entity: ENTITY, name: 'x' })],
    ['addComponentType', (c: ToolContext) => addComponentType(c, { target: 'product', label: 'Flicker' })],
    ['removeComponentType', (c: ToolContext) => removeComponentType(c, { target: 'product', componentType: COUNTER })],
    [
      'addField',
      (c: ToolContext) => addField(c, { target: 'product', componentType: COUNTER, label: 'x', type: 'number' }),
    ],
    [
      'removeField',
      (c: ToolContext) => removeField(c, { target: 'product', componentType: COUNTER, field: COUNT_FIELD }),
    ],
  ])('gives The workbench has no product. for %s when no product is mounted', async (_name, call) => {
    fixture = await startFixture()
    expect(await call(toolContext(fixture.hub))).toEqual(NO_PRODUCT)
    expect(fixture.hub.record()).toEqual([])
  })
})
