import { createStore, isEqual, type Component, type Entity, type Model } from '@thrashplay/wishem-core'
import { createHub, type Input } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { productChanges } from './product-changes.js'

const CT_A = 'ct_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CT_B = 'ct_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const F_A = 'fld_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const F_B = 'fld_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const E_1 = 'e_11111111-1111-4111-8111-111111111111'
const E_2 = 'e_22222222-2222-4222-8222-222222222222'
const E_3 = 'e_33333333-3333-4333-8333-333333333333'
const E_4 = 'e_44444444-4444-4444-8444-444444444444'
const CT_L = 'ct_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const F_REF = 'fld_dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const F_LIST = 'fld_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

const componentIds = new Map<string, string>()

/**
 * A stable component ID for one component type of one entity.
 */
const cid = (entityId: string, type: string): string => {
  const key = `${entityId}|${type}`
  const known = componentIds.get(key)
  if (known !== undefined) {
    return known
  }
  const id = `c_00000000-0000-4000-8000-${String(componentIds.size + 1).padStart(12, '0')}`
  componentIds.set(key, id)
  return id
}

const component = (entityId: string, type: string, fields: Component['fields']): Component => ({
  id: cid(entityId, type),
  type,
  enabled: true,
  fields,
})

const entity = (id: string, a: string, b?: string): Entity => ({
  id,
  enabled: true,
  components: [component(id, CT_A, { [F_A]: a }), ...(b === undefined ? [] : [component(id, CT_B, { [F_B]: b })])],
})

/**
 * The first component of a type of an entity of a model.
 */
const part = (model: Model, index: number, type: string): Component => {
  const found = model.entities[index].components.find((candidate) => candidate.type === type)
  if (found === undefined) {
    throw new Error(`The entity ${index} has no component of the type ${type}`)
  }
  return found
}

const base = (): Model => ({
  assets: [],
  definitions: [
    { id: CT_A, label: 'A', fields: [{ id: F_A, label: 'a', type: 'string' }] },
    { id: CT_B, label: 'B', fields: [{ id: F_B, label: 'b', type: 'string' }] },
  ],
  entities: [entity(E_1, 'x', '1'), entity(E_2, 'y', '2')],
})

const clone = (model: Model): Model => structuredClone(model)

/**
 * Removes one value from a component of a model.
 */
const drop = (model: Model, index: number, componentType: string, field: string) => {
  const target = part(model, index, componentType)
  const { [field]: _removed, ...rest } = target.fields
  target.fields = rest
}

const setField = (entityId: string, componentType: string, field: string, value: string): Input => ({
  type: 'store/set-field',
  payload: { component: cid(entityId, componentType), field, value },
})

describe('productChanges', () => {
  it('gives the ID of the component in each field input', () => {
    const after = clone(base())
    part(after, 1, CT_B).fields[F_B] = 'z'
    expect(productChanges(base(), after)).toEqual([
      { type: 'store/set-field', payload: { component: cid(E_2, CT_B), field: F_B, value: 'z' } },
    ])
  })

  it('gives set-field inputs for the second of two components of one type', () => {
    const second = (value: string): Model => {
      const model = clone(base())
      model.entities[0].components.push({ id: cid(E_1, 'second'), type: CT_A, enabled: true, fields: { [F_A]: value } })
      return model
    }
    expect(productChanges(second('p'), second('q'))).toEqual([
      { type: 'store/set-field', payload: { component: cid(E_1, 'second'), field: F_A, value: 'q' } },
    ])
  })

  it('gives no input for equal models', () => {
    expect(productChanges(base(), clone(base()))).toEqual([])
  })

  it('gives one set-field for one changed value', () => {
    const after = clone(base())
    part(after, 1, CT_A).fields[F_A] = 'z'
    expect(productChanges(base(), after)).toEqual([setField(E_2, CT_A, F_A, 'z')])
  })

  it('gives no set-field for a list that is equal in a new array, and one for a changed list', () => {
    const list = (items: string[]): Model => {
      const model = clone(base())
      part(model, 0, CT_A).fields[F_A] = items
      return model
    }
    const before = list([E_2, E_3])
    expect(productChanges(before, list([E_2, E_3]))).toEqual([])
    expect(productChanges(before, list([E_3, E_2]))).toEqual([
      { type: 'store/set-field', payload: { component: cid(E_1, CT_A), field: F_A, value: [E_3, E_2] } },
    ])
    expect(productChanges(before, list([E_2, E_3, E_1]))).toHaveLength(1)
    const mixed = list([E_2, E_3])
    part(mixed, 1, CT_A).fields[F_A] = 'z'
    expect(productChanges(before, mixed)).toEqual([setField(E_2, CT_A, F_A, 'z')])
  })

  it('gives no set-field for an unchanged value of a component with a changed value', () => {
    const F_C = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    const before = base()
    before.definitions[0].fields.push({ id: F_C, label: 'c', type: 'string' })
    part(before, 0, CT_A).fields[F_C] = [E_2]
    const firstChanged = clone(before)
    part(firstChanged, 0, CT_A).fields[F_A] = 'z'
    part(firstChanged, 0, CT_A).fields[F_C] = [E_2]
    expect(productChanges(before, firstChanged)).toEqual([setField(E_1, CT_A, F_A, 'z')])
    const lastChanged = clone(before)
    part(lastChanged, 0, CT_A).fields[F_C] = [E_3]
    expect(productChanges(before, lastChanged)).toEqual([
      { type: 'store/set-field', payload: { component: cid(E_1, CT_A), field: F_C, value: [E_3] } },
    ])
  })

  it('gives set-field inputs in the order of the entities, the components, and the fields', () => {
    const after = clone(base())
    part(after, 0, CT_A).fields[F_A] = 'p'
    part(after, 0, CT_B).fields[F_B] = 'q'
    part(after, 1, CT_B).fields[F_B] = 'r'
    expect(productChanges(base(), after)).toEqual([
      setField(E_1, CT_A, F_A, 'p'),
      setField(E_1, CT_B, F_B, 'q'),
      setField(E_2, CT_B, F_B, 'r'),
    ])
  })

  it('gives a set-field for a value that a component did not have', () => {
    const before = base()
    part(before, 1, CT_B).fields = {}
    expect(productChanges(before, base())).toEqual([setField(E_2, CT_B, F_B, '2')])
  })

  const setEntityEnabled = (entityId: string, enabled: boolean): Input => ({
    type: 'store/set-entity-enabled',
    payload: { entity: entityId, enabled },
  })

  const setComponentEnabled = (entityId: string, componentType: string, enabled: boolean): Input => ({
    type: 'store/set-component-enabled',
    payload: { component: cid(entityId, componentType), enabled },
  })

  it('gives one set-entity-enabled for a changed flag of an entity', () => {
    const after = clone(base())
    after.entities[1].enabled = false
    expect(productChanges(base(), after)).toEqual([setEntityEnabled(E_2, false)])
  })

  it('gives one set-component-enabled for a changed flag of a component', () => {
    const after = clone(base())
    part(after, 0, CT_B).enabled = false
    expect(productChanges(base(), after)).toEqual([setComponentEnabled(E_1, CT_B, false)])
  })

  it('gives the flag inputs after the field inputs, with the ID of the component in each', () => {
    const after = clone(base())
    after.entities[0].enabled = false
    part(after, 0, CT_A).enabled = false
    part(after, 1, CT_B).fields[F_B] = 'r'
    expect(productChanges(base(), after)).toEqual([
      setField(E_2, CT_B, F_B, 'r'),
      setEntityEnabled(E_1, false),
      setComponentEnabled(E_1, CT_A, false),
    ])
  })

  it('gives set-component-enabled with true when the flag goes back to true', () => {
    const before = base()
    part(before, 0, CT_A).enabled = false
    expect(productChanges(before, base())).toEqual([setComponentEnabled(E_1, CT_A, true)])
  })

  it('keeps the flags of an added entity in add-entity', () => {
    const added = entity(E_3, 'n')
    added.enabled = false
    added.components[0].enabled = false
    const after = clone(base())
    after.entities.push(added)
    expect(productChanges(base(), after)).toEqual([{ type: 'store/add-entity', payload: { entity: added } }])
  })

  const replaceDefinitions = (definitions: Model['definitions']): Input => ({
    type: 'store/replace-definitions',
    payload: { definitions },
  })

  const removeComponent = (entityId: string, componentType: string): Input => ({
    type: 'store/remove-component',
    payload: { component: cid(entityId, componentType) },
  })

  it.each([
    ['a changed label', (model: Model) => (model.definitions[0].label = 'Renamed')],
    [
      'a new definition',
      (model: Model) => {
        model.definitions.push({ id: 'ct_cccccccc-cccc-4ccc-8ccc-cccccccccccc', label: 'C', fields: [] })
      },
    ],
  ])('gives one replace-definitions for %s', (_name, change) => {
    const after = clone(base())
    change(after)
    expect(productChanges(base(), after)).toEqual([replaceDefinitions(after.definitions)])
  })

  it('gives one remove-component for a removed component', () => {
    const after = clone(base())
    after.entities[0].components = [part(after, 0, CT_A)]
    expect(productChanges(base(), after)).toEqual([removeComponent(E_1, CT_B)])
  })

  const replaced: [string, (model: Model) => void][] = [
    [
      'a new order of the entities',
      (model) => {
        model.entities.reverse()
      },
    ],
    [
      'a component that keeps its ID and gets a new type',
      (model) => {
        model.entities[0].components[0].type = CT_B
      },
    ],
  ]

  it('gives one replace-model for a new order of entities that have no components', () => {
    const empty = (id: string): Entity => ({ id, enabled: true, components: [] })
    const before: Model = { ...base(), entities: [empty(E_1), empty(E_2)] }
    const after: Model = { ...before, entities: [empty(E_2), empty(E_1)] }
    expect(productChanges(before, after)).toEqual([{ type: 'store/replace-model', payload: { model: after } }])
  })

  it('gives an add-component and a remove-component for a new component ID', () => {
    const after = clone(base())
    after.entities[0].components[0].id = 'c_99999999-9999-4999-8999-999999999999'
    expect(productChanges(base(), after)).toEqual([
      {
        type: 'store/add-component',
        payload: { entity: E_1, component: after.entities[0].components[0], index: 0 },
      },
      removeComponent(E_1, CT_A),
    ])
  })

  it('gives one replace-model for a new order of the components', () => {
    const after = clone(base())
    after.entities[0].components.reverse()
    expect(productChanges(base(), after)).toEqual([{ type: 'store/replace-model', payload: { model: after } }])
  })

  it.each(replaced)('gives one replace-model for %s', (_name, change) => {
    const after = clone(base())
    change(after)
    expect(productChanges(base(), after)).toEqual([{ type: 'store/replace-model', payload: { model: after } }])
  })

  const clearField = (entityId: string, componentType: string, field: string): Input => ({
    type: 'store/clear-field',
    payload: { component: cid(entityId, componentType), field },
  })

  it('gives one clear-field for one removed value', () => {
    const after = clone(base())
    drop(after, 1, CT_B, F_B)
    expect(productChanges(base(), after)).toEqual([clearField(E_2, CT_B, F_B)])
  })

  it('gives clear-field when the last value of a component is removed and the empty component stays', () => {
    const after = clone(base())
    part(after, 0, CT_A).fields = {}
    expect(productChanges(base(), after)).toEqual([clearField(E_1, CT_A, F_A)])
  })

  it('gives the set-field first and then the clear-field for a component', () => {
    const F_C = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    const before = base()
    before.definitions[0].fields.push({ id: F_C, label: 'c', type: 'string' })
    part(before, 0, CT_A).fields[F_C] = 'k'
    const after = clone(before)
    drop(after, 0, CT_A, F_A)
    part(after, 0, CT_A).fields[F_C] = 'm'
    expect(productChanges(before, after)).toEqual([setField(E_1, CT_A, F_C, 'm'), clearField(E_1, CT_A, F_A)])
  })

  it('gives the clear-field inputs of one component in the order of its fields', () => {
    const F_C = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    const before = base()
    before.definitions[0].fields.push({ id: F_C, label: 'c', type: 'string' })
    part(before, 0, CT_A).fields[F_C] = 'k'
    const after = clone(before)
    part(after, 0, CT_A).fields = {}
    expect(productChanges(before, after)).toEqual([clearField(E_1, CT_A, F_A), clearField(E_1, CT_A, F_C)])
  })

  it('gives the inputs in the order of the entities and the components', () => {
    const after = clone(base())
    drop(after, 0, CT_B, F_B)
    drop(after, 0, CT_A, F_A)
    part(after, 1, CT_A).fields[F_A] = 'w'
    expect(productChanges(base(), after)).toEqual([
      clearField(E_1, CT_A, F_A),
      clearField(E_1, CT_B, F_B),
      setField(E_2, CT_A, F_A, 'w'),
    ])
  })

  it('gives one remove-component for a removed component of one type', () => {
    const after = clone(base())
    after.entities[0].components = after.entities[0].components.filter((candidate) => candidate.type !== CT_B)
    expect(productChanges(base(), after)).toEqual([removeComponent(E_1, CT_B)])
  })

  it('gives one add-component for a component type that an entity did not have', () => {
    const before = base()
    before.entities[1].components = before.entities[1].components.filter((candidate) => candidate.type !== CT_B)
    expect(productChanges(before, base())).toEqual([
      { type: 'store/add-component', payload: { entity: E_2, component: part(base(), 1, CT_B) } },
    ])
  })

  it('gives an add-component and a remove-component for a component type that replaces a type with no field', () => {
    const before = base()
    before.entities[0].components = [component(E_1, CT_B, {})]
    const after = base()
    after.entities[0].components = [component(E_1, CT_A, { [F_A]: 'x' })]
    expect(productChanges(before, after)).toEqual([
      { type: 'store/add-component', payload: { entity: E_1, component: after.entities[0].components[0], index: 0 } },
      removeComponent(E_1, CT_B),
    ])
  })

  it('uses the ID of the store', () => {
    const after = clone(base())
    part(after, 0, CT_A).fields[F_A] = 'z'
    expect(productChanges(base(), after, 'product')[0]?.type).toBe('product/set-field')
    drop(after, 0, CT_B, F_B)
    expect(productChanges(base(), after, 'product').map((input) => input.type)).toEqual([
      'product/set-field',
      'product/clear-field',
    ])
    after.definitions[0].label = 'Renamed'
    expect(productChanges(base(), after, 'product')[0]?.type).toBe('product/replace-definitions')
    const added = clone(base())
    added.entities.push(entity(E_3, 'n'))
    expect(productChanges(base(), added, 'product').map((input) => input.type)).toEqual(['product/add-entity'])
    expect(productChanges(added, base(), 'product').map((input) => input.type)).toEqual(['product/remove-entity'])
  })

  it('gives inputs that change a store from the model before to the model after', async () => {
    const after = clone(base())
    part(after, 0, CT_A).fields[F_A] = 'p'
    part(after, 1, CT_B).fields[F_B] = 'r'
    drop(after, 0, CT_B, F_B)
    const hub = createHub({ subsystems: [createStore({ model: base() })] })
    const port = hub.attach({ id: 'tester', kind: 'input' })
    hub.start()
    for (const input of productChanges(base(), after)) {
      expect((await port.submit(input)).ok).toBe(true)
    }
    expect(isEqual(hub.read().store as Model, after)).toBe(true)
  })

  describe('added and removed entities', () => {
    interface Links {
      a?: string
      ref?: string
      list?: string[]
    }

    const linked = (id: string, { a = '', ref, list }: Links = {}): Entity => ({
      id,
      enabled: true,
      components: [
        component(id, CT_A, { [F_A]: a }),
        component(id, CT_L, {
          ...(ref === undefined ? {} : { [F_REF]: ref }),
          ...(list === undefined ? {} : { [F_LIST]: list }),
        }),
      ],
    })

    const modelOf = (...entities: Entity[]): Model => ({
      assets: [],
      definitions: [
        { id: CT_A, label: 'A', fields: [{ id: F_A, label: 'a', type: 'string' }] },
        {
          id: CT_L,
          label: 'L',
          fields: [
            { id: F_REF, label: 'ref', type: 'reference' },
            { id: F_LIST, label: 'list', type: 'reference-list' },
          ],
        },
      ],
      entities,
    })

    const [e1, e2, e3, e4] = [E_1, E_2, E_3, E_4].map((id) => linked(id))

    const add = (added: Entity, index?: number): Input => ({
      type: 'store/add-entity',
      payload: index === undefined ? { entity: added } : { entity: added, index },
    })
    const remove = (id: string): Input => ({ type: 'store/remove-entity', payload: { entity: id } })
    const set = (id: string, componentType: string, field: string, value: unknown): Input => ({
      type: 'store/set-field',
      payload: { component: cid(id, componentType), field, value },
    })
    const clear = (id: string, field: string): Input => ({
      type: 'store/clear-field',
      payload: { component: cid(id, CT_L), field },
    })
    const replace = (model: Model): Input => ({ type: 'store/replace-model', payload: { model } })

    const cases: [string, Model, Model, Input[]][] = [
      ['an entity at the end', modelOf(e1, e2), modelOf(e1, e2, e3), [add(e3)]],
      ['an entity at the start', modelOf(e1, e2), modelOf(e3, e1, e2), [add(e3, 0)]],
      ['an entity between two entities', modelOf(e1, e2), modelOf(e1, e3, e2), [add(e3, 1)]],
      ['two new entities one after the other', modelOf(e1, e2), modelOf(e1, e3, e4, e2), [add(e3, 1), add(e4, 2)]],
      ['a removed entity at the start', modelOf(e1, e2, e3), modelOf(e2, e3), [remove(E_1)]],
      ['a removed entity in the middle', modelOf(e1, e2, e3), modelOf(e1, e3), [remove(E_2)]],
      ['a removed entity at the end', modelOf(e1, e2, e3), modelOf(e1, e2), [remove(E_3)]],
      [
        'a removed entity and a new entity at its position',
        modelOf(e1, e2, e3),
        modelOf(e1, e4, e3),
        [add(e4, 1), remove(E_2)],
      ],
      [
        'an added entity, a removed entity, and a changed value',
        modelOf(linked(E_1, { a: 'x' }), e2),
        modelOf(linked(E_1, { a: 'y' }), e3),
        [add(e3, 1), set(E_1, CT_A, F_A, 'y'), remove(E_2)],
      ],
      [
        'a new entity that names an entity of the two models',
        modelOf(e1, e2),
        modelOf(e1, e2, linked(E_3, { ref: E_1 })),
        [add(linked(E_3, { ref: E_1 }))],
      ],
      [
        'an entity of the two models that names a new entity',
        modelOf(e1, e2),
        modelOf(linked(E_1, { ref: E_3 }), e2, e3),
        [add(e3), set(E_1, CT_L, F_REF, E_3)],
      ],
      [
        'two new entities that name each other',
        modelOf(e1),
        modelOf(e1, linked(E_2, { ref: E_3 }), linked(E_3, { ref: E_2 })),
        [add(e2), add(linked(E_3, { ref: E_2 })), set(E_2, CT_L, F_REF, E_3)],
      ],
      [
        'a new entity that names itself',
        modelOf(e1),
        modelOf(e1, linked(E_2, { ref: E_2 })),
        [add(linked(E_2, { ref: E_2 }))],
      ],
      [
        'two removed entities that name each other',
        modelOf(e1, linked(E_2, { ref: E_3 }), linked(E_3, { ref: E_2 })),
        modelOf(e1),
        [clear(E_2, F_REF), clear(E_3, F_REF), remove(E_2), remove(E_3)],
      ],
      [
        'a reference that moves from a removed entity to a new entity',
        modelOf(linked(E_1, { ref: E_2 }), e2),
        modelOf(linked(E_1, { ref: E_3 }), e3),
        [add(e3, 1), set(E_1, CT_L, F_REF, E_3), remove(E_2)],
      ],
      [
        'a removed entity that names an entity of the two models',
        modelOf(e1, linked(E_2, { ref: E_1 })),
        modelOf(e1),
        [remove(E_2)],
      ],
      [
        'a list of an entity of the two models that holds a removed entity',
        modelOf(linked(E_1, { list: [E_2, E_3] }), e2, e3),
        modelOf(linked(E_1, { list: [E_2] }), e2),
        [set(E_1, CT_L, F_LIST, [E_2]), remove(E_3)],
      ],
      [
        'a new entity whose list holds an entity that is added later',
        modelOf(e1),
        modelOf(e1, linked(E_2, { list: [E_3] }), e3),
        [add(e2), add(e3), set(E_2, CT_L, F_LIST, [E_3])],
      ],
      [
        'two new entities whose lists hold each other',
        modelOf(e1),
        modelOf(e1, linked(E_2, { list: [E_3] }), linked(E_3, { list: [E_2] })),
        [add(linked(E_2)), add(linked(E_3, { list: [E_2] })), set(E_2, CT_L, F_LIST, [E_3])],
      ],
      [
        'a new entity whose list holds its own ID',
        modelOf(e1),
        modelOf(e1, linked(E_2, { list: [E_2] })),
        [add(linked(E_2, { list: [E_2] }))],
      ],
      ['a removed entity that names itself', modelOf(e1, linked(E_2, { ref: E_2 })), modelOf(e1), [remove(E_2)]],
      [
        'a removed entity whose list holds its own ID',
        modelOf(e1, linked(E_2, { list: [E_2] })),
        modelOf(e1),
        [remove(E_2)],
      ],
      [
        'a changed value and a new entity that names an entity that is added later',
        modelOf(linked(E_1, { a: 'x' })),
        modelOf(linked(E_1, { a: 'y' }), linked(E_2, { ref: E_3 }), e3),
        [add(linked(E_2)), add(e3), set(E_1, CT_A, F_A, 'y'), set(E_2, CT_L, F_REF, E_3)],
      ],
      [
        'two removed entities whose lists hold each other',
        modelOf(e1, linked(E_2, { list: [E_3] }), linked(E_3, { list: [E_2] })),
        modelOf(e1),
        [clear(E_2, F_LIST), clear(E_3, F_LIST), remove(E_2), remove(E_3)],
      ],
      [
        'an equal list in a new object, with an addition',
        modelOf(linked(E_1, { list: [E_2] }), e2),
        modelOf(linked(E_1, { list: [E_2] }), e2, e3),
        [add(e3)],
      ],
    ]

    it('keeps the value of a reference field that is not an ID, and the items of a list that are not IDs', () => {
      const odd = (value: unknown, field: string): Entity => ({
        id: E_2,
        enabled: true,
        components: [
          component(E_2, CT_A, { [F_A]: '' }),
          component(E_2, CT_L, { [field]: value } as Component['fields']),
        ],
      })
      expect(productChanges(modelOf(e1), modelOf(e1, odd(5, F_REF)))).toEqual([add(odd(5, F_REF))])
      expect(productChanges(modelOf(e1), modelOf(e1, odd([E_1, 5], F_LIST)))).toEqual([add(odd([E_1, 5], F_LIST))])
    })

    const withNewType: Model = {
      ...modelOf(e1, e2, e3),
      definitions: [...modelOf().definitions, { id: CT_B, label: 'B', fields: [] }],
    }

    cases.push(
      [
        'a new definition with an addition',
        modelOf(e1, e2),
        withNewType,
        [replaceDefinitions(withNewType.definitions), add(e3)],
      ],
      [
        'a removed component of an entity of the two models, with an addition',
        modelOf(e1, e2),
        modelOf({ ...e1, components: [e1.components[0]] }, e2, e3),
        [add(e3), { type: 'store/remove-component', payload: { component: cid(E_1, CT_L) } }],
      ],
    )

    const replaced: [string, Model, Model][] = [
      ['a new order of the entities of the two models, with an addition', modelOf(e1, e2), modelOf(e2, e1, e3)],
      ['an entity whose ID changes and whose component IDs stay', modelOf(e1, e2), modelOf(e1, { ...e2, id: E_4 })],
    ]

    const applied = async (before: Model, inputs: Input[]): Promise<Model> => {
      const hub = createHub({ subsystems: [createStore({ model: before })] })
      const port = hub.attach({ id: 'tester', kind: 'input' })
      hub.start()
      for (const input of inputs) {
        const result = await port.submit(input)
        expect(result, JSON.stringify(input)).toMatchObject({ ok: true })
      }
      return hub.read().store as Model
    }

    it.each([
      ...cases,
      ...replaced.map(([name, before, after]): [string, Model, Model, Input[]] => [
        name,
        before,
        after,
        [replace(after)],
      ]),
    ])('gives the exact inputs for %s, and the store holds the model after', async (_name, before, after, inputs) => {
      expect(productChanges(before, after)).toEqual(inputs)
      expect(isEqual(await applied(before, productChanges(before, after)), after)).toBe(true)
    })
  })

  describe('added and removed assets', () => {
    const CT_BYTES = 'ct_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
    const CT_USE = 'ct_aaaa0000-aaaa-4aaa-8aaa-aaaaaaaa0000'
    const F_HASH = 'fld_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
    const F_ASSET = 'fld_aaaa0000-aaaa-4aaa-8aaa-aaaaaaaa0000'
    const F_ROOM = 'fld_cccc0000-cccc-4ccc-8ccc-cccccccc0000'
    const H1 = `sha256-${'e3b0c442'.padEnd(64, '0')}`
    const H2 = `sha256-${'ba7816bf'.padEnd(64, '0')}`
    const A_RING = 'a_11111111-1111-4111-8111-111111111111'
    const A_GEM = 'a_22222222-2222-4222-8222-222222222222'
    const A_MAP = 'a_33333333-3333-4333-8333-333333333333'

    interface Uses {
      hash?: string
      asset?: string
      room?: string
    }

    /**
     * An owner with a component of the type Bytes (hash), and a component of the type Use (asset, room).
     */
    const owner = (id: string, { hash, asset, room }: Uses = {}): Entity => ({
      id,
      enabled: true,
      components: [
        component(id, CT_BYTES, hash === undefined ? {} : { [F_HASH]: hash }),
        component(id, CT_USE, {
          ...(asset === undefined ? {} : { [F_ASSET]: asset }),
          ...(room === undefined ? {} : { [F_ROOM]: room }),
        }),
      ],
    })

    const modelOf = (entities: Entity[], assets: Entity[]): Model => ({
      definitions: [
        { id: CT_BYTES, label: 'Bytes', fields: [{ id: F_HASH, label: 'hash', type: 'bytes', accept: ['image/*'] }] },
        {
          id: CT_USE,
          label: 'Use',
          fields: [
            { id: F_ASSET, label: 'asset', type: 'asset' },
            { id: F_ROOM, label: 'room', type: 'reference' },
          ],
        },
      ],
      entities,
      assets,
    })

    const ring = owner(A_RING, { hash: H1 })
    const gem = owner(A_GEM, { hash: H1 })
    const hero = owner(E_1)
    const hero2 = owner(E_2)

    const addAsset = (added: Entity, index?: number): Input => ({
      type: 'store/add-asset',
      payload: index === undefined ? { asset: added } : { asset: added, index },
    })
    const addEntity = (added: Entity, index?: number): Input => ({
      type: 'store/add-entity',
      payload: index === undefined ? { entity: added } : { entity: added, index },
    })
    const removeAsset = (id: string): Input => ({ type: 'store/remove-asset', payload: { asset: id } })
    const removeEntity = (id: string): Input => ({ type: 'store/remove-entity', payload: { entity: id } })
    const set = (id: string, type: string, field: string, value: unknown): Input => ({
      type: 'store/set-field',
      payload: { component: cid(id, type), field, value },
    })
    const clear = (id: string, type: string, field: string): Input => ({
      type: 'store/clear-field',
      payload: { component: cid(id, type), field },
    })
    const replace = (next: Model): Input => ({ type: 'store/replace-model', payload: { model: next } })

    const cases: [string, Model, Model, Input[]][] = [
      ['an added asset at the end', modelOf([], [ring]), modelOf([], [ring, gem]), [addAsset(gem)]],
      ['an added asset at the start', modelOf([], [ring]), modelOf([], [gem, ring]), [addAsset(gem, 0)]],
      [
        'an added asset between two assets',
        modelOf([], [ring, owner(A_MAP)]),
        modelOf([], [ring, gem, owner(A_MAP)]),
        [addAsset(gem, 1)],
      ],
      ['a removed asset', modelOf([], [ring, gem]), modelOf([], [gem]), [removeAsset(A_RING)]],
      [
        'a new hash',
        modelOf([], [ring]),
        modelOf([], [owner(A_RING, { hash: H2 })]),
        [set(A_RING, CT_BYTES, F_HASH, H2)],
      ],
      ['a removed hash', modelOf([], [ring]), modelOf([], [owner(A_RING)]), [clear(A_RING, CT_BYTES, F_HASH)]],
      [
        'a new entity that uses a new asset',
        modelOf([], []),
        modelOf([owner(E_1, { asset: A_RING })], [ring]),
        [addAsset(ring), addEntity(owner(E_1, { asset: A_RING }))],
      ],
      [
        'an entity of the store that uses a new asset',
        modelOf([hero], []),
        modelOf([owner(E_1, { asset: A_GEM })], [gem]),
        [addAsset(gem), set(E_1, CT_USE, F_ASSET, A_GEM)],
      ],
      [
        'a use that moves from a removed asset to a new asset',
        modelOf([owner(E_1, { asset: A_RING })], [ring]),
        modelOf([owner(E_1, { asset: A_GEM })], [gem]),
        [addAsset(gem, 0), set(E_1, CT_USE, F_ASSET, A_GEM), removeAsset(A_RING)],
      ],
      [
        'a removed entity that uses a removed asset',
        modelOf([hero2, owner(E_1, { asset: A_RING })], [ring]),
        modelOf([hero2], []),
        [removeEntity(E_1), removeAsset(A_RING)],
      ],
      [
        'a new asset that refers to a new entity',
        modelOf([hero], []),
        modelOf([hero, hero2], [owner(A_MAP, { room: E_2 })]),
        [addAsset(owner(A_MAP)), addEntity(hero2), set(A_MAP, CT_USE, F_ROOM, E_2)],
      ],
      [
        'a new asset that refers to an entity of the store',
        modelOf([hero], []),
        modelOf([hero], [owner(A_MAP, { room: E_1 })]),
        [addAsset(owner(A_MAP, { room: E_1 }))],
      ],
      [
        'a removed asset that refers to a removed entity',
        modelOf([hero, hero2], [owner(A_MAP, { room: E_2 })]),
        modelOf([hero], []),
        [clear(A_MAP, CT_USE, F_ROOM), removeEntity(E_2), removeAsset(A_MAP)],
      ],
      [
        'a removed entity and a removed asset that name each other',
        modelOf([owner(E_1, { asset: A_MAP })], [owner(A_MAP, { room: E_1 })]),
        modelOf([], []),
        [clear(A_MAP, CT_USE, F_ROOM), removeEntity(E_1), removeAsset(A_MAP)],
      ],
      [
        'two new assets that name each other',
        modelOf([], []),
        modelOf([], [owner(A_RING, { asset: A_GEM }), owner(A_GEM, { asset: A_RING })]),
        [addAsset(owner(A_RING)), addAsset(owner(A_GEM, { asset: A_RING })), set(A_RING, CT_USE, F_ASSET, A_GEM)],
      ],
      [
        'two removed assets that name each other',
        modelOf([], [owner(A_RING, { asset: A_GEM }), owner(A_GEM, { asset: A_RING })]),
        modelOf([], []),
        [clear(A_RING, CT_USE, F_ASSET), clear(A_GEM, CT_USE, F_ASSET), removeAsset(A_RING), removeAsset(A_GEM)],
      ],
      [
        'a new asset that names itself',
        modelOf([], []),
        modelOf([], [owner(A_RING, { asset: A_RING })]),
        [addAsset(owner(A_RING, { asset: A_RING }))],
      ],
      [
        'a flag of an asset and of a component of an asset',
        modelOf([], [ring]),
        modelOf(
          [],
          [{ ...ring, enabled: false, components: [{ ...ring.components[0], enabled: false }, ring.components[1]] }],
        ),
        [
          { type: 'store/set-asset-enabled', payload: { asset: A_RING, enabled: false } },
          { type: 'store/set-component-enabled', payload: { component: cid(A_RING, CT_BYTES), enabled: false } },
        ],
      ],
      [
        'an added asset with its flags',
        modelOf([], []),
        modelOf([], [{ ...ring, enabled: false }]),
        [addAsset({ ...ring, enabled: false })],
      ],
      [
        'additions of an asset and an entity, then values, then removals',
        modelOf([owner(E_1, { asset: A_RING }), hero2], [ring]),
        modelOf([owner(E_1, { asset: A_GEM }), owner(E_3)], [gem]),
        [
          addAsset(gem, 0),
          addEntity(owner(E_3), 1),
          set(E_1, CT_USE, F_ASSET, A_GEM),
          removeEntity(E_2),
          removeAsset(A_RING),
        ],
      ],
    ]

    const renamed = (model: Model): Model => {
      const next = structuredClone(model)
      next.definitions[0].label = 'Renamed'
      return next
    }

    const withExtra = modelOf(
      [],
      [{ ...ring, components: [...ring.components, { ...component(A_RING, 'extra', {}), type: CT_USE }] }],
    )
    const withGem = renamed(modelOf([], [ring, gem]))

    cases.push(
      [
        'a new component of an asset',
        modelOf([], [ring]),
        withExtra,
        [{ type: 'store/add-component', payload: { asset: A_RING, component: withExtra.assets[0].components[2] } }],
      ],
      [
        'a changed definition with an added asset',
        modelOf([], [ring]),
        withGem,
        [replaceDefinitions(withGem.definitions), addAsset(gem)],
      ],
    )

    const replaced: [string, Model, Model][] = [
      ['a new order of the assets', modelOf([], [ring, gem]), modelOf([], [gem, ring])],
      ['a new order of the assets, with an addition', modelOf([], [ring, gem]), modelOf([], [gem, ring, owner(A_MAP)])],
      [
        'a new order of the components of an asset',
        modelOf([], [ring]),
        modelOf([], [{ ...ring, components: [...ring.components].reverse() }]),
      ],
      [
        'an added asset with the component ID of a removed entity',
        modelOf([hero], []),
        modelOf([], [{ ...ring, components: hero.components }]),
      ],
      [
        'an added asset with one component ID of a removed entity and one new component ID',
        modelOf([hero], []),
        modelOf([], [{ ...ring, components: [ring.components[0], hero.components[0]] }]),
      ],
      [
        'an added entity with the component ID of a removed asset',
        modelOf([], [ring]),
        modelOf([{ ...hero, components: ring.components }], []),
      ],
    ]

    const applied = async (before: Model, inputs: Input[]): Promise<Model> => {
      const hub = createHub({ subsystems: [createStore({ model: before })] })
      const port = hub.attach({ id: 'tester', kind: 'input' })
      hub.start()
      for (const input of inputs) {
        const result = await port.submit(input)
        expect(result, JSON.stringify(input)).toMatchObject({ ok: true })
      }
      return hub.read().store as Model
    }

    it.each([
      ...cases,
      ...replaced.map(([name, before, after]): [string, Model, Model, Input[]] => [
        name,
        before,
        after,
        [replace(after)],
      ]),
    ])('gives the exact inputs for %s, and the store holds the model after', async (_name, before, after, inputs) => {
      expect(productChanges(before, after)).toEqual(inputs)
      expect(isEqual(await applied(before, productChanges(before, after)), after)).toBe(true)
    })

    it('adds an asset whose component holds a hash before the set-field of a kept component', async () => {
      const before = modelOf([hero], [ring])
      const after = modelOf([owner(E_1, { asset: A_GEM })], [ring, gem])
      const inputs = [addAsset(gem), set(E_1, CT_USE, F_ASSET, A_GEM)]
      expect(productChanges(before, after)).toEqual(inputs)
      expect(isEqual(await applied(before, productChanges(before, after)), after)).toBe(true)
    })

    it('gives no input for equal models with assets', () => {
      expect(productChanges(modelOf([hero], [ring]), structuredClone(modelOf([hero], [ring])))).toEqual([])
    })

    it('uses the ID of the store for the inputs of an asset', () => {
      expect(productChanges(modelOf([], []), modelOf([], [ring]), 'product').map((input) => input.type)).toEqual([
        'product/add-asset',
      ])
      expect(productChanges(modelOf([], [ring]), modelOf([], []), 'product').map((input) => input.type)).toEqual([
        'product/remove-asset',
      ])
    })
  })

  describe('a component field', () => {
    const CT_LINK = 'ct_dddd0000-dddd-4ddd-8ddd-dddddddd0000'
    const F_TARGET = 'fld_dddd0000-dddd-4ddd-8ddd-dddddddd0000'
    const A_NEW = 'a_44444444-4444-4444-8444-444444444444'

    const modelOf = (entities: Entity[], assets: Entity[]): Model => ({
      definitions: [
        { id: CT_A, label: 'A', fields: [{ id: F_A, label: 'a', type: 'string' }] },
        { id: CT_LINK, label: 'Link', fields: [{ id: F_TARGET, label: 'target', type: 'component' }] },
      ],
      entities,
      assets,
    })

    it('gives part inputs for a new entity whose value names a component of a new asset', async () => {
      const newAsset: Entity = { id: A_NEW, enabled: true, components: [component(A_NEW, CT_A, { [F_A]: 'x' })] }
      const link: Entity = {
        id: E_3,
        enabled: true,
        components: [component(E_3, CT_LINK, { [F_TARGET]: cid(A_NEW, CT_A) })],
      }
      const before = modelOf([], [])
      const after = modelOf([link], [newAsset])
      const inputs = productChanges(before, after)
      expect(inputs.map((input) => input.type)).toEqual(['store/add-asset', 'store/add-entity'])
      const hub = createHub({ subsystems: [createStore({ model: before })] })
      const port = hub.attach({ id: 'tester', kind: 'input' })
      hub.start()
      for (const input of inputs) {
        expect((await port.submit(input)).ok).toBe(true)
      }
      expect(isEqual(hub.read().store as Model, after)).toBe(true)
    })
  })

  describe('keeps the live values', () => {
    const applyChange = async (before: Model, inputs: Input[]): Promise<Model> => {
      const hub = createHub({ subsystems: [createStore({ model: before })] })
      const port = hub.attach({ id: 'tester', kind: 'input' })
      hub.start()
      for (const input of inputs) {
        expect(await port.submit(input), JSON.stringify(input)).toMatchObject({ ok: true })
      }
      return hub.read().store as Model
    }

    /**
     * Checks the exact inputs, and that the store accepts each input and ends equal to the model after.
     */
    const expectChange = async (before: Model, after: Model, expected: Input[]): Promise<void> => {
      const inputs = productChanges(before, after)
      expect(inputs).toEqual(expected)
      expect(isEqual(await applyChange(before, inputs), after)).toBe(true)
    }

    const setValue = (component: string, field: string, value: unknown): Input => ({
      type: 'store/set-field',
      payload: { component, field, value },
    })

    const clearValue = (component: string, field: string): Input => ({
      type: 'store/clear-field',
      payload: { component, field },
    })

    const removeEntity = (entity: string): Input => ({ type: 'store/remove-entity', payload: { entity } })

    const addComponent = (entityId: string, added: Component, index?: number): Input => ({
      type: 'store/add-component',
      payload:
        index === undefined ? { entity: entityId, component: added } : { entity: entityId, component: added, index },
    })

    /**
     * A new component of the first entity, with its own ID for the key.
     */
    const extra = (key: string, fields: Component['fields'], type = CT_A): Component => ({
      ...component(E_1, key, fields),
      type,
    })

    const withComponents = (model: Model, entityIndex: number, components: Component[]): Model => {
      const next = clone(model)
      next.entities[entityIndex].components = components
      return next
    }

    it('gives the first and the last replace-definitions around the inputs of a change', async () => {
      const before = base()
      const after: Model = {
        definitions: [{ id: CT_A, label: 'A', fields: [{ id: F_A, label: 'a', type: 'number' }] }],
        entities: [
          { id: E_1, enabled: true, components: [component(E_1, CT_A, { [F_A]: 5 })] },
          { id: E_2, enabled: true, components: [component(E_2, CT_A, { [F_A]: 6 })] },
        ],
        assets: [],
      }
      await expectChange(before, after, [
        replaceDefinitions([...after.definitions, before.definitions[1]]),
        setValue(cid(E_1, CT_A), F_A, 5),
        setValue(cid(E_2, CT_A), F_A, 6),
        removeComponent(E_1, CT_B),
        removeComponent(E_2, CT_B),
        replaceDefinitions(after.definitions),
      ])
    })

    it('gives one replace-definitions and then the add-component for a new type and its component', async () => {
      const before = base()
      const added = extra(CT_L, { [F_REF]: 'x' }, CT_L)
      const after = withComponents(
        {
          ...before,
          definitions: [
            ...before.definitions,
            { id: CT_L, label: 'L', fields: [{ id: F_REF, label: 'l', type: 'string' }] },
          ],
        },
        0,
        [...before.entities[0].components, added],
      )
      await expectChange(before, after, [replaceDefinitions(after.definitions), addComponent(E_1, added)])
    })

    it('gives a set-field for a changed field also when the value stays equal', async () => {
      const CT_BYTES = 'ct_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
      const F_HASH = 'fld_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
      const hash = `sha256-${'e3b0c442'.padEnd(64, '0')}`
      const modelOf = (accept: string): Model => ({
        definitions: [
          { id: CT_BYTES, label: 'Bytes', fields: [{ id: F_HASH, label: 'hash', type: 'bytes', accept: [accept] }] },
        ],
        entities: [{ id: E_1, enabled: true, components: [component(E_1, CT_BYTES, { [F_HASH]: hash })] }],
        assets: [],
      })
      const after = modelOf('image/png')
      await expectChange(modelOf('image/*'), after, [
        replaceDefinitions(after.definitions),
        setValue(cid(E_1, CT_BYTES), F_HASH, hash),
      ])
    })

    it('gives a set-field for a field that changes in type while the value stays equal', async () => {
      const CT_N = 'ct_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const F_N = 'fld_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const modelOf = (type: 'reference' | 'string'): Model => ({
        definitions: [{ id: CT_N, label: 'N', fields: [{ id: F_N, label: 'n', type }] }],
        entities: [
          { id: E_1, enabled: true, components: [component(E_1, CT_N, { [F_N]: E_2 })] },
          { id: E_2, enabled: true, components: [component(E_2, CT_N, {})] },
        ],
        assets: [],
      })
      const after = modelOf('string')
      await expectChange(modelOf('reference'), after, [
        replaceDefinitions(after.definitions),
        setValue(cid(E_1, CT_N), F_N, E_2),
      ])
    })

    it('gives a set-field for the value of a field that the definitions add', async () => {
      const F_C = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      const after = clone(base())
      after.definitions[0].fields.push({ id: F_C, label: 'c', type: 'string' })
      part(after, 0, CT_A).fields[F_C] = 'k'
      await expectChange(base(), after, [replaceDefinitions(after.definitions), setValue(cid(E_1, CT_A), F_C, 'k')])
    })

    it('gives no clear-field for a removed field or a changed field', async () => {
      const F_C = 'fld_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      const before = base()
      before.definitions[0].fields.push({ id: F_C, label: 'c', type: 'string' })
      part(before, 0, CT_A).fields[F_C] = 'k'
      const after = clone(base())
      after.definitions[0].fields = [{ id: F_A, label: 'a', type: 'number' }]
      part(after, 0, CT_A).fields = {}
      part(after, 1, CT_A).fields = {}
      await expectChange(before, after, [replaceDefinitions(after.definitions)])
    })

    it('gives no clear-field for the value of a removed owner that a changed field loses', async () => {
      const CT_N = 'ct_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const F_N = 'fld_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const linked = (id: string, other: string): Entity => ({
        id,
        enabled: true,
        components: [component(id, CT_N, { [F_N]: other })],
      })
      const typed = (type: 'reference' | 'string'): Model['definitions'] => [
        { id: CT_N, label: 'N', fields: [{ id: F_N, label: 'n', type }] },
      ]
      const keep: Entity = { id: E_1, enabled: true, components: [component(E_1, CT_N, {})] }
      const before: Model = {
        definitions: typed('reference'),
        entities: [keep, linked(E_2, E_3), linked(E_3, E_2)],
        assets: [],
      }
      const after: Model = { definitions: typed('string'), entities: [keep], assets: [] }
      await expectChange(before, after, [replaceDefinitions(after.definitions), removeEntity(E_2), removeEntity(E_3)])
    })

    it('gives the component without an index at the end and with an index at another position', async () => {
      const first = withComponents(base(), 0, [part(base(), 0, CT_A)])
      await expectChange(first, base(), [addComponent(E_1, part(base(), 0, CT_B))])
      const last = withComponents(base(), 0, [part(base(), 0, CT_B)])
      await expectChange(last, base(), [addComponent(E_1, part(base(), 0, CT_A), 0)])
    })

    it('gives two additions to one owner in the order of the components', async () => {
      const second = extra('second', { [F_A]: 'q' })
      const before = withComponents(base(), 0, [part(base(), 0, CT_A)])
      const after = withComponents(base(), 0, [part(base(), 0, CT_A), part(base(), 0, CT_B), second])
      await expectChange(before, after, [addComponent(E_1, part(base(), 0, CT_B)), addComponent(E_1, second)])
    })

    it('gives the index after the previous component of the model after', async () => {
      const n1 = extra('n1', { [F_A]: 'p' })
      const n2 = extra('n2', { [F_B]: 'r' }, CT_B)
      const [a, b] = base().entities[0].components
      await expectChange(base(), withComponents(base(), 0, [n1, a, n2, b]), [
        addComponent(E_1, n1, 0),
        addComponent(E_1, n2, 2),
      ])
    })

    it('gives an addition before a removed component with the index that counts the removed component', async () => {
      const added = extra('added', { [F_A]: 'p' })
      const [a] = base().entities[0].components
      await expectChange(base(), withComponents(base(), 0, [a, added]), [
        addComponent(E_1, added, 1),
        removeComponent(E_1, CT_B),
      ])
    })

    it('gives the removals of the components of a kept owner in the order of the entities', async () => {
      const after = clone(base())
      after.entities[0].components = [part(after, 0, CT_A)]
      after.entities[1].components = [part(after, 1, CT_B)]
      await expectChange(base(), after, [removeComponent(E_1, CT_B), removeComponent(E_2, CT_A)])
    })

    it('matches the components of a kept owner by ID, not by index', async () => {
      const added = extra('added', { [F_A]: 'p' })
      const [a, b] = clone(base()).entities[0].components
      a.fields[F_A] = 'z'
      b.fields[F_B] = 'w'
      await expectChange(base(), withComponents(base(), 0, [added, a, b]), [
        addComponent(E_1, added, 0),
        setField(E_1, CT_A, F_A, 'z'),
        setField(E_1, CT_B, F_B, 'w'),
      ])
    })

    it('gives the flag of a kept component by ID after an addition', async () => {
      const added = extra('added', { [F_A]: 'p' })
      const [a, b] = clone(base()).entities[0].components
      b.enabled = false
      await expectChange(base(), withComponents(base(), 0, [added, a, b]), [
        addComponent(E_1, added, 0),
        { type: 'store/set-component-enabled', payload: { component: cid(E_1, CT_B), enabled: false } },
      ])
    })

    it('gives one replace-model for a component that moves to another kept owner', () => {
      const [a, b] = base().entities[0].components
      const after = withComponents(withComponents(base(), 0, [a]), 1, [...base().entities[1].components, b])
      expect(productChanges(base(), after)).toEqual([{ type: 'store/replace-model', payload: { model: after } }])
    })

    describe('with assets', () => {
      const CT_BYTES = 'ct_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
      const CT_USE = 'ct_aaaa0000-aaaa-4aaa-8aaa-aaaaaaaa0000'
      const F_HASH = 'fld_bbbb0000-bbbb-4bbb-8bbb-bbbbbbbb0000'
      const F_ASSET = 'fld_aaaa0000-aaaa-4aaa-8aaa-aaaaaaaa0000'
      const hash = `sha256-${'e3b0c442'.padEnd(64, '0')}`
      const A_RING = 'a_11111111-1111-4111-8111-111111111111'

      const definitions: Model['definitions'] = [
        { id: CT_BYTES, label: 'Bytes', fields: [{ id: F_HASH, label: 'hash', type: 'bytes', accept: ['image/*'] }] },
        { id: CT_USE, label: 'Use', fields: [{ id: F_ASSET, label: 'asset', type: 'asset', requires: CT_BYTES }] },
      ]
      const bytes = (id: string): Component => component(id, CT_BYTES, { [F_HASH]: hash })
      const use = (id: string, asset?: string): Component =>
        component(id, CT_USE, asset === undefined ? {} : { [F_ASSET]: asset })
      const owner = (id: string, components: Component[]): Entity => ({ id, enabled: true, components })

      it('gives a set-field for a field that changes in requires while the value stays equal', async () => {
        const CT_OTHER = 'ct_cccc0000-cccc-4ccc-8ccc-cccccccc0000'
        const F_OTHER = 'fld_cccc0000-cccc-4ccc-8ccc-cccccccc0000'
        const modelOf = (requires: string): Model => ({
          definitions: [
            definitions[0],
            { id: CT_OTHER, label: 'Other', fields: [{ id: F_OTHER, label: 'other', type: 'string' }] },
            { id: CT_USE, label: 'Use', fields: [{ id: F_ASSET, label: 'asset', type: 'asset', requires }] },
          ],
          entities: [owner(E_1, [use(E_1, A_RING)])],
          assets: [owner(A_RING, [bytes(A_RING), component(A_RING, CT_OTHER, { [F_OTHER]: 'o' })])],
        })
        const after = modelOf(CT_OTHER)
        await expectChange(modelOf(CT_BYTES), after, [
          replaceDefinitions(after.definitions),
          setValue(cid(E_1, CT_USE), F_ASSET, A_RING),
        ])
      })

      it('gives no input for the unchanged fields next to a changed field', async () => {
        const CT_NUM = 'ct_cccc2222-cccc-4ccc-8ccc-cccccccc2222'
        const F_NUM = 'fld_cccc2222-cccc-4ccc-8ccc-cccccccc2222'
        const modelOf = (type: 'number' | 'string'): Model => ({
          definitions: [...definitions, { id: CT_NUM, label: 'Num', fields: [{ id: F_NUM, label: 'num', type }] }],
          entities: [owner(E_1, [use(E_1, A_RING), component(E_1, CT_NUM, { [F_NUM]: type === 'number' ? 1 : 'x' })])],
          assets: [owner(A_RING, [bytes(A_RING)])],
        })
        const after = modelOf('string')
        await expectChange(modelOf('number'), after, [
          replaceDefinitions(after.definitions),
          setValue(cid(E_1, CT_NUM), F_NUM, 'x'),
        ])
      })

      it('gives the required component of a kept asset before the value of an added entity that uses it', async () => {
        const before: Model = { definitions, entities: [], assets: [owner(A_RING, [use(A_RING)])] }
        const after: Model = {
          definitions,
          entities: [owner(E_3, [use(E_3, A_RING)])],
          assets: [owner(A_RING, [bytes(A_RING), use(A_RING)])],
        }
        await expectChange(before, after, [
          { type: 'store/add-entity', payload: { entity: owner(E_3, [use(E_3)]) } },
          { type: 'store/add-component', payload: { asset: A_RING, component: bytes(A_RING), index: 0 } },
          setValue(cid(E_3, CT_USE), F_ASSET, A_RING),
        ])
      })

      it('keeps a removed type until the last component of it, in a kept asset, is removed', async () => {
        const CT_ONLY = 'ct_cccc3333-cccc-4ccc-8ccc-cccccccc3333'
        const only: Model['definitions'][number] = { id: CT_ONLY, label: 'Only', fields: [] }
        const held = component(A_RING, CT_ONLY, {})
        const before: Model = {
          definitions: [...definitions, only],
          entities: [],
          assets: [owner(A_RING, [bytes(A_RING), held])],
        }
        const after: Model = { definitions, entities: [], assets: [owner(A_RING, [bytes(A_RING)])] }
        await expectChange(before, after, [
          replaceDefinitions([...definitions, only]),
          { type: 'store/remove-component', payload: { component: held.id } },
          replaceDefinitions(definitions),
        ])
      })

      it('clears the values that use a kept asset before it loses its required component', async () => {
        const extra = use('c_99999999-9999-4999-8999-999999999999', A_RING)
        const before: Model = {
          definitions,
          entities: [owner(E_1, [use(E_1, A_RING)]), owner(E_2, [use(E_2), extra])],
          assets: [owner(A_RING, [bytes(A_RING), use(A_RING)])],
        }
        const after: Model = {
          definitions,
          entities: [owner(E_2, [use(E_2)])],
          assets: [owner(A_RING, [use(A_RING)])],
        }
        await expectChange(before, after, [
          clearValue(cid(E_1, CT_USE), F_ASSET),
          clearValue(extra.id, F_ASSET),
          { type: 'store/remove-component', payload: { component: extra.id } },
          { type: 'store/remove-component', payload: { component: cid(A_RING, CT_BYTES) } },
          removeEntity(E_1),
        ])
      })

      describe('an asset-list field', () => {
        const F_FRAMES = 'fld_ffff0000-ffff-4fff-8fff-ffffffff0000'
        const A_SECOND = 'a_22222222-2222-4222-8222-222222222222'
        const listDefinitions: Model['definitions'] = [
          definitions[0],
          {
            id: CT_USE,
            label: 'Use',
            fields: [{ id: F_FRAMES, label: 'frames', type: 'asset-list', requires: CT_BYTES }],
          },
        ]
        const frames = (id: string, list?: string[]): Component =>
          component(id, CT_USE, list === undefined ? {} : { [F_FRAMES]: list })

        it('gives the add-asset before the set-field of a list that names the new asset', async () => {
          const before: Model = {
            definitions: listDefinitions,
            entities: [owner(E_1, [frames(E_1, [A_RING])])],
            assets: [owner(A_RING, [bytes(A_RING)])],
          }
          const after: Model = {
            definitions: listDefinitions,
            entities: [owner(E_1, [frames(E_1, [A_RING, A_SECOND])])],
            assets: [owner(A_RING, [bytes(A_RING)]), owner(A_SECOND, [bytes(A_SECOND)])],
          }
          await expectChange(before, after, [
            { type: 'store/add-asset', payload: { asset: owner(A_SECOND, [bytes(A_SECOND)]) } },
            setValue(cid(E_1, CT_USE), F_FRAMES, [A_RING, A_SECOND]),
          ])
        })

        it('gives the set-field after the add-asset of a later added asset that the list of an added asset names', async () => {
          const A_THIRD = 'a_33333333-3333-4333-8333-333333333333'
          const before: Model = { definitions: listDefinitions, entities: [], assets: [] }
          const after: Model = {
            definitions: listDefinitions,
            entities: [],
            assets: [owner(A_SECOND, [bytes(A_SECOND), frames(A_SECOND, [A_THIRD])]), owner(A_THIRD, [bytes(A_THIRD)])],
          }
          await expectChange(before, after, [
            { type: 'store/add-asset', payload: { asset: owner(A_SECOND, [bytes(A_SECOND), frames(A_SECOND)]) } },
            { type: 'store/add-asset', payload: { asset: owner(A_THIRD, [bytes(A_THIRD)]) } },
            setValue(cid(A_SECOND, CT_USE), F_FRAMES, [A_THIRD]),
          ])
        })

        it('gives the remove-entity before the remove-asset when a removed entity holds the list', async () => {
          const before: Model = {
            definitions: listDefinitions,
            entities: [owner(E_1, [frames(E_1, [A_RING])])],
            assets: [owner(A_RING, [bytes(A_RING)])],
          }
          const after: Model = { definitions: listDefinitions, entities: [], assets: [] }
          await expectChange(before, after, [
            removeEntity(E_1),
            { type: 'store/remove-asset', payload: { asset: A_RING } },
          ])
        })

        it('gives the clear-field before the remove-asset of an asset that a removed list of an asset names', async () => {
          const before: Model = {
            definitions: listDefinitions,
            entities: [],
            assets: [owner(A_RING, [bytes(A_RING)]), owner(A_SECOND, [frames(A_SECOND, [A_RING])])],
          }
          const after: Model = { definitions: listDefinitions, entities: [], assets: [] }
          await expectChange(before, after, [
            clearValue(cid(A_SECOND, CT_USE), F_FRAMES),
            { type: 'store/remove-asset', payload: { asset: A_RING } },
            { type: 'store/remove-asset', payload: { asset: A_SECOND } },
          ])
        })

        it('gives the clear-field before the remove-component of an item that loses its required component', async () => {
          const before: Model = {
            definitions: listDefinitions,
            entities: [owner(E_1, [frames(E_1, [A_RING])])],
            assets: [owner(A_RING, [bytes(A_RING), frames(A_RING)])],
          }
          const after: Model = {
            definitions: listDefinitions,
            entities: [],
            assets: [owner(A_RING, [frames(A_RING)])],
          }
          await expectChange(before, after, [
            clearValue(cid(E_1, CT_USE), F_FRAMES),
            { type: 'store/remove-component', payload: { component: cid(A_RING, CT_BYTES) } },
            removeEntity(E_1),
          ])
        })
      })

      describe('an image-list field', () => {
        const CT_STEP = 'ct_dddd0000-dddd-4ddd-8ddd-dddddddd0000'
        const F_IMAGES = 'fld_dddd0000-dddd-4ddd-8ddd-dddddddd0000'
        const F_TITLE = 'fld_dddd1111-dddd-4ddd-8ddd-dddddddd1111'
        const A_FIRST = 'a_44444444-4444-4444-8444-444444444444'
        const A_SECOND = 'a_55555555-5555-4555-8555-555555555555'
        const CT_KEEP = 'ct_dddd2222-dddd-4ddd-8ddd-dddddddd2222'
        const stepDefinitions: Model['definitions'] = [
          { id: CT_KEEP, label: 'Keep', fields: [] },
          {
            id: CT_STEP,
            label: 'Step',
            fields: [
              { id: F_IMAGES, label: 'images', type: 'image-list' },
              { id: F_TITLE, label: 'title', type: 'string' },
            ],
          },
        ]
        const item = (candidate?: string, notes: Record<string, string | number | boolean> = {}) => ({
          image: hash,
          ...(candidate === undefined ? {} : { candidate }),
          notes,
        })
        const step = (id: string, images?: unknown[], title?: string): Component => {
          const fields: Component['fields'] = {}
          if (images !== undefined) {
            fields[F_IMAGES] = images as Component['fields'][string]
          }
          if (title !== undefined) {
            fields[F_TITLE] = title
          }
          return component(id, CT_STEP, fields)
        }
        const asset = (id: string): Entity => ({ id, enabled: true, components: [] })

        it('gives the add-asset before the set-field of a list that names the new candidate', async () => {
          const before: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(A_FIRST)])])],
            assets: [asset(A_FIRST)],
          }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(A_FIRST), item(A_SECOND, { why: 'a' })])])],
            assets: [asset(A_FIRST), asset(A_SECOND)],
          }
          await expectChange(before, after, [
            { type: 'store/add-asset', payload: { asset: asset(A_SECOND) } },
            setValue(cid(E_1, CT_STEP), F_IMAGES, [item(A_FIRST), item(A_SECOND, { why: 'a' })]),
          ])
        })

        it('gives the set-field of the new list before the remove-asset of a removed candidate', async () => {
          const before: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(A_FIRST)])])],
            assets: [asset(A_FIRST)],
          }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item()])])],
            assets: [],
          }
          await expectChange(before, after, [
            setValue(cid(E_1, CT_STEP), F_IMAGES, [item()]),
            { type: 'store/remove-asset', payload: { asset: A_FIRST } },
          ])
        })

        it('gives the remove-component before the remove-asset when a removed component holds the list', async () => {
          const before: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(A_FIRST)]), component(E_1, CT_KEEP, {})])],
            assets: [asset(A_FIRST)],
          }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [component(E_1, CT_KEEP, {})])],
            assets: [],
          }
          await expectChange(before, after, [
            { type: 'store/remove-component', payload: { component: cid(E_1, CT_STEP) } },
            { type: 'store/remove-asset', payload: { asset: A_FIRST } },
          ])
        })

        it('gives the clear-field before the remove-asset of a candidate that the list of a removed asset names', async () => {
          const before: Model = {
            definitions: stepDefinitions,
            entities: [],
            assets: [asset(A_FIRST), owner(A_SECOND, [step(A_SECOND, [item(A_FIRST)])])],
          }
          const after: Model = { definitions: stepDefinitions, entities: [], assets: [] }
          await expectChange(before, after, [
            clearValue(cid(A_SECOND, CT_STEP), F_IMAGES),
            { type: 'store/remove-asset', payload: { asset: A_FIRST } },
            { type: 'store/remove-asset', payload: { asset: A_SECOND } },
          ])
        })

        it('gives one set-field of a list with no candidate, and keeps the live values of the other fields', async () => {
          const before: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item()], 'live')])],
            assets: [],
          }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(undefined, { a: 1 }), item()], 'live')])],
            assets: [],
          }
          await expectChange(before, after, [
            setValue(cid(E_1, CT_STEP), F_IMAGES, [item(undefined, { a: 1 }), item()]),
          ])
        })

        it('waits with the set-field of a list until each candidate asset is added, for any item of the list', async () => {
          const holder = (images: unknown[], withImages: boolean): Entity =>
            owner(A_FIRST, [step(A_FIRST, withImages ? images : undefined)])
          const images = [item(), item(A_SECOND)]
          const before: Model = { definitions: stepDefinitions, entities: [], assets: [] }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [],
            assets: [holder(images, true), asset(A_SECOND)],
          }
          await expectChange(before, after, [
            { type: 'store/add-asset', payload: { asset: holder(images, false) } },
            { type: 'store/add-asset', payload: { asset: asset(A_SECOND) } },
            setValue(cid(A_FIRST, CT_STEP), F_IMAGES, images),
          ])
        })

        it('adds an entity with a list of items with no candidate in one input', async () => {
          const images = [item(), item(undefined, { a: 1 })]
          const before: Model = { definitions: stepDefinitions, entities: [], assets: [] }
          const after: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, images)])],
            assets: [],
          }
          await expectChange(before, after, [{ type: 'store/add-entity', payload: { entity: after.entities[0] } }])
        })

        it('gives no input for an equal list', () => {
          const model: Model = {
            definitions: stepDefinitions,
            entities: [owner(E_1, [step(E_1, [item(A_FIRST, { a: 1, b: 2 })])])],
            assets: [asset(A_FIRST)],
          }
          expect(productChanges(model, structuredClone(model))).toEqual([])
        })
      })
    })

    it('compares 2000 values against 2000 fields with work that grows linearly', () => {
      const size = 2000
      const ids = Array.from(
        { length: size },
        (_, index) => `fld_20000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      )
      const wide = (label: string): Model['definitions'][number] => ({
        id: CT_A,
        label,
        fields: ids.map((id) => ({ id, label: 'f', type: 'number' as const })),
      })
      const model = (label: string, offset: number): Model => ({
        definitions: [wide(label)],
        entities: [
          {
            id: E_1,
            enabled: true,
            components: [component(E_1, CT_A, Object.fromEntries(ids.map((id, index) => [id, index + offset])))],
          },
        ],
        assets: [],
      })
      const before = model('Wide', 0)
      const after = model('Wider', 1)
      // Counts the elements that array searches scan; a scan for each field would count about size squared.
      const scanned = (run: () => void): number => {
        const names = ['find', 'findIndex', 'some', 'every', 'filter', 'includes', 'indexOf', 'lastIndexOf']
        const proto = Array.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
        const originals = names.map((name) => proto[name])
        let total = 0
        names.forEach((name, at) => {
          proto[name] = function (this: unknown[], ...args: unknown[]) {
            total += this.length
            return originals[at]?.apply(this, args)
          }
        })
        try {
          run()
        } finally {
          names.forEach((name, at) => {
            proto[name] = originals[at]
          })
        }
        return total
      }
      let inputs: unknown[] = []
      const total = scanned(() => {
        inputs = productChanges(before, after)
      })
      expect(total).toBeLessThan(size * 10)
      expect(inputs).toHaveLength(size + 1)
    })

    it('gives the clears of two removed entities that name each other through a removed type', async () => {
      const CT_N = 'ct_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const F_N = 'fld_cccc1111-cccc-4ccc-8ccc-cccccccc1111'
      const linked = (id: string, other: string): Entity => ({
        id,
        enabled: true,
        components: [component(id, CT_N, { [F_N]: other })],
      })
      const removed: Model['definitions'][number] = {
        id: CT_N,
        label: 'N',
        fields: [{ id: F_N, label: 'n', type: 'reference' }],
      }
      const before: Model = {
        definitions: [...base().definitions, removed],
        entities: [...base().entities, linked(E_3, E_4), linked(E_4, E_3)],
        assets: [],
      }
      const after = base()
      await expectChange(before, after, [
        replaceDefinitions([...after.definitions, removed]),
        clearValue(cid(E_3, CT_N), F_N),
        clearValue(cid(E_4, CT_N), F_N),
        removeEntity(E_3),
        removeEntity(E_4),
        replaceDefinitions(after.definitions),
      ])
    })

    describe('with a removed type that requires another removed type', () => {
      const CT_NEED = 'ct_dddd1111-dddd-4ddd-8ddd-dddddddd1111'
      const CT_ASKS = 'ct_dddd2222-dddd-4ddd-8ddd-dddddddd2222'
      const asks: Model['definitions'][number] = {
        id: CT_ASKS,
        label: 'Asks',
        fields: [{ id: 'fld_dddd2222-dddd-4ddd-8ddd-dddddddd2222', label: 'asks', type: 'asset', requires: CT_NEED }],
      }
      const need: Model['definitions'][number] = { id: CT_NEED, label: 'Need', fields: [] }
      const modelWith = (...extra: Component[]): Model => ({
        ...withComponents(base(), 0, [...base().entities[0].components, ...extra]),
        definitions: [...base().definitions, asks, need],
      })

      it('keeps both types until the component of the first type is removed', async () => {
        const skin = { ...component(E_1, 'skin', {}), type: CT_ASKS }
        const before = modelWith(skin)
        await expectChange(before, base(), [
          replaceDefinitions([...base().definitions, asks, need]),
          { type: 'store/remove-component', payload: { component: skin.id } },
          replaceDefinitions(base().definitions),
        ])
      })

      it('gives one replace-definitions when no component has a removed type', async () => {
        await expectChange(modelWith(), base(), [replaceDefinitions(base().definitions)])
      })
    })
  })
})
