import { createHub, InputRefusedError } from '@thrashplay/wishem-hub'
import type { ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'
import { byteIndexInputs, createByteIndex } from './byte-index.js'
import type { ByteEntry } from './byte-index.js'
import { ModelError } from './errors.js'
import type { FieldValue, Model } from './model.js'
import { createStore, storeInputs } from './store.js'
import { validateModel } from './validate-model.js'
import type { NewEntity } from './store.js'

const gate = vi.hoisted(() => ({ checking: false }))

vi.mock('./validate-model.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./validate-model.js')>()
  return {
    ...original,
    validateModel: (value: unknown) => {
      gate.checking = true
      try {
        return original.validateModel(value)
      } finally {
        gate.checking = false
      }
    },
  }
})

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT2 = 'ct_77777777-8888-4999-8aaa-bbbbbbbbbbbb'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FLD2 = 'fld_11111111-2222-4333-8444-555555555555'
const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const ENT2 = 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const MISSING = 'e_00000000-0000-4000-8000-000000000000'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
const C2 = 'c_8b2f5c3e-0d4a-4f69-8c71-2e3d4f5a6b7c'
const C3 = 'c_9c3a6d4f-1e5b-4a7a-8d82-3f4e5a6b7c8d'
const MISSING_C = 'c_00000000-0000-4000-8000-000000000000'
/**
 * The form of `components` that a model folder had before the list form.
 */
const EMPTY_RECORD: unknown = JSON.parse('{}')
const RECORD_FORM: unknown = JSON.parse(`{ "${CT}": {} }`)

const definitions = () => [
  { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' as const }] },
  { id: CT2, label: 'Footer', fields: [{ id: FLD2, label: 'text', type: 'string' as const }] },
]

const workbench = (title = 'Wishem'): Model => ({
  assets: [],
  definitions: definitions(),
  entities: [{ id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: title } }] }],
})

const twoEntities = (): Model => ({
  assets: [],
  definitions: definitions(),
  entities: [
    { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }] },
    { id: ENT2, enabled: true, components: [{ id: C2, type: CT2, enabled: true, fields: { [FLD2]: 'Footer' } }] },
  ],
})

let seq = 0
/**
 * Calls `apply` with a recorded input that has a frozen JSON copy of the payload.
 */
const send = (store: ModelSubsystem<Model>, part: Model, type: string, payload?: unknown): Model => {
  seq += 1
  const recorded: RecordedInput = {
    seq,
    source: 'test',
    type,
    payload: payload === undefined ? null : (JSON.parse(JSON.stringify(payload)) as unknown),
  }
  return store.apply(part, recorded, { read: () => ({}) })
}

const refusal = (run: () => unknown): InputRefusedError => {
  try {
    run()
  } catch (error) {
    if (error instanceof InputRefusedError) {
      return error
    }
    throw error
  }
  throw new Error('The input was not refused')
}

const frozenDeep = (value: unknown): boolean =>
  typeof value !== 'object' || value === null || (Object.isFrozen(value) && Object.values(value).every(frozenDeep))

/**
 * One entity with two components of the types AppBar and Footer.
 */
const twoComponents = (): Model => ({
  assets: [],
  definitions: [
    {
      id: CT,
      label: 'AppBar',
      fields: [
        { id: FLD, label: 'title', type: 'string' },
        { id: FLD2, label: 'subtitle', type: 'string' },
      ],
    },
    { id: CT2, label: 'Footer', fields: [] },
  ],
  entities: [
    {
      id: ENT,
      enabled: true,
      components: [
        { id: C1, type: CT, enabled: true, fields: { [FLD]: 'a', [FLD2]: 'b' } },
        { id: C2, type: CT2, enabled: true, fields: {} },
      ],
    },
  ],
})

/**
 * One entity with two components of one type.
 */
const sameType = (): Model => ({
  assets: [],
  definitions: [{ id: CT, label: 'Color', fields: [{ id: FLD, label: 'color', type: 'string' }] }],
  entities: [
    {
      id: ENT,
      enabled: true,
      components: [
        { id: C1, type: CT, enabled: true, fields: { [FLD]: '#1d4ed8' } },
        { id: C2, type: CT, enabled: true, fields: { [FLD]: '#b91c1c' } },
      ],
    },
  ],
})

const validateModelOk = (model: Model): boolean => validateModel(model).ok

describe('createStore', () => {
  it('is a model subsystem with the ID store and twenty-three input types', () => {
    const store = createStore()
    expect(store.id).toBe('store')
    expect(store.inputs).toEqual([
      'store/replace-model',
      'store/add-entity',
      'store/remove-entity',
      'store/set-field',
      'store/clear-field',
      'store/add-reference',
      'store/remove-reference',
      'store/set-entity-enabled',
      'store/set-component-enabled',
      'store/add-asset',
      'store/remove-asset',
      'store/set-asset-enabled',
      'store/set-asset-name',
      'store/set-entity-name',
      'store/add-component-type',
      'store/remove-component-type',
      'store/add-field',
      'store/remove-field',
      'store/set-component-type-label',
      'store/set-field-label',
      'store/add-component',
      'store/remove-component',
      'store/replace-definitions',
      'store/write-fields',
    ])
  })

  it('starts from the first model with the definitions and the entities', () => {
    const part = createStore({ model: workbench() }).initial
    expect(part.definitions[0]?.label).toBe('AppBar')
    expect(part.entities[0]?.id).toBe(ENT)
    expect(part).toEqual(workbench())
  })

  it('freezes the first model', () => {
    expect(frozenDeep(createStore({ model: workbench() }).initial)).toBe(true)
  })

  it('does not change the object that gave the first model', () => {
    const model = workbench()
    createStore({ model })
    expect(Object.isFrozen(model)).toBe(false)
  })

  it('uses a different ID for the subsystem and for the input types', () => {
    const store = createStore({ id: 'product' })
    expect(store.id).toBe('product')
    expect(store.inputs).toContain('product/set-field')
    expect(store.inputs).not.toContain('store/set-field')
    expect(store.inputs.every((type) => type.startsWith('product/'))).toBe(true)
  })

  it('starts from an empty model when no model is given', () => {
    expect(createStore().initial).toEqual({ definitions: [], entities: [], assets: [] })
    expect(createStore({ id: 'product' }).initial).toEqual({ definitions: [], entities: [], assets: [] })
  })

  it('throws a ModelError with the problem when the first model is not correct', () => {
    const model = { definitions: [], entities: [{ id: ENT, components: [{ id: C1, type: CT, fields: {} }] }] }
    let error: unknown
    try {
      createStore({ model })
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems[0]?.message).toContain('not defined')
  })

  it('throws a ModelError when the first model is not an object', () => {
    for (const model of [7, null]) {
      try {
        createStore({ model })
        expect.unreachable()
      } catch (error) {
        expect(error).toBeInstanceOf(ModelError)
        expect((error as ModelError).problems).toEqual([
          { message: 'The model is not an object', path: [], severity: 'error' },
        ])
      }
    }
  })

  it('refuses an input type of a store with a different ID', () => {
    const store = createStore({ id: 'product', model: workbench() })
    expect(() => send(store, store.initial, 'store/set-field', { component: C1 })).toThrow(InputRefusedError)
  })

  it('gives a new inputs list on each call', () => {
    expect(createStore().inputs).not.toBe(createStore().inputs)
  })
})

describe('replace-model', () => {
  it('puts a correct model in the part', () => {
    const store = createStore({ model: workbench() })
    const next = send(store, store.initial, 'store/replace-model', { model: workbench('Wishem workbench') })
    expect(next.entities[0]?.components[0]?.fields[FLD]).toBe('Wishem workbench')
    expect(frozenDeep(next)).toBe(true)
  })

  it('keeps the same part object when the model is equal', () => {
    const store = createStore({ model: workbench() })
    expect(send(store, store.initial, 'store/replace-model', { model: workbench() })).toBe(store.initial)
  })

  it('keeps the same part object when only the order of the keys differs', () => {
    const base = {
      definitions: [
        {
          id: CT,
          label: 'AppBar',
          fields: [
            { id: FLD, label: 'title', type: 'string' as const },
            { id: FLD2, label: 'text', type: 'string' as const },
          ],
        },
      ],
      entities: [
        {
          id: ENT,
          enabled: true,
          components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'A', [FLD2]: 'B' } }],
        },
      ],
    }
    const store = createStore({ model: base })
    const reordered = {
      entities: [
        {
          components: [{ fields: { [FLD2]: 'B', [FLD]: 'A' }, enabled: true, type: CT, id: C1 }],
          enabled: true,
          id: ENT,
        },
      ],
      definitions: base.definitions,
    }
    expect(send(store, store.initial, 'store/replace-model', { model: reordered })).toBe(store.initial)
  })

  it('refuses a model that is not correct, with the paths of the model', () => {
    const store = createStore({ model: workbench() })
    const duplicate = { definitions: [...definitions(), definitions()[0]], entities: [] }
    const error = refusal(() => send(store, store.initial, 'store/replace-model', { model: duplicate }))
    expect(error.problems).toEqual([
      {
        message: `Component type "AppBar" has the ID "${CT}", which another component type has`,
        path: ['definitions', 2, 'id'],
      },
    ])
  })

  it('gives each problem of a model that has two faults', () => {
    const store = createStore({ model: workbench() })
    const twice = { definitions: [...definitions(), definitions()[0], definitions()[1]], entities: [] }
    const error = refusal(() => send(store, store.initial, 'store/replace-model', { model: twice }))
    expect(error.problems.map((problem) => problem.path)).toEqual([
      ['definitions', 2, 'id'],
      ['definitions', 3, 'id'],
    ])
  })

  it('applies a model that has only a warning', () => {
    const store = createStore()
    const sameLabel = {
      definitions: [definitions()[0], { id: CT2, label: 'AppBar', fields: [] }],
      entities: [],
    }
    const next = send(store, store.initial, 'store/replace-model', { model: sameLabel })
    expect(next.definitions).toHaveLength(2)
  })

  it.each([
    ['no payload', undefined, ['payload']],
    ['a payload that is not an object', 5, ['payload']],
    ['a payload that is an array', [], ['payload']],
    ['a payload with no model key', {}, ['payload', 'model']],
  ])('refuses %s', (_name, payload, path) => {
    const store = createStore()
    const error = refusal(() => send(store, store.initial, 'store/replace-model', payload))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(path)
  })

  it('refuses a model that is not an object, with the path of the model', () => {
    const store = createStore()
    const error = refusal(() => send(store, store.initial, 'store/replace-model', { model: 'text' }))
    expect(error.problems).toEqual([{ message: 'The model is not an object', path: [] }])
  })

  it('refuses an input type that the store does not apply', () => {
    const store = createStore()
    expect(() => send(store, store.initial, 'store/unknown', {})).toThrow(InputRefusedError)
  })
})

describe('storeInputs', () => {
  it('makes the replace-model input', () => {
    const model = workbench()
    expect(storeInputs().replaceModel(model)).toEqual({ type: 'store/replace-model', payload: { model } })
  })

  it('uses the ID for the type of each input', () => {
    const inputs = storeInputs('product')
    const entity: NewEntity = { id: ENT, components: [] }
    expect(inputs.replaceModel(workbench()).type).toBe('product/replace-model')
    expect(inputs.addEntity(entity).type).toBe('product/add-entity')
    expect(inputs.removeEntity(ENT).type).toBe('product/remove-entity')
    expect(inputs.setField({ component: C1, field: FLD, value: 'x' }).type).toBe('product/set-field')
    expect(inputs.clearField({ component: C1, field: FLD }).type).toBe('product/clear-field')
    expect(inputs.addReference({ component: C1, field: FLD, reference: ENT }).type).toBe('product/add-reference')
    expect(inputs.removeReference({ component: C1, field: FLD, reference: ENT }).type).toBe('product/remove-reference')
    expect(inputs.setEntityEnabled({ entity: ENT, enabled: false }).type).toBe('product/set-entity-enabled')
    expect(inputs.setComponentEnabled({ component: C1, enabled: false }).type).toBe('product/set-component-enabled')
  })

  it('makes the payloads of the small inputs', () => {
    const inputs = storeInputs()
    const entity: NewEntity = { id: ENT, components: [] }
    const set = { component: C1, field: FLD, value: 'x' }
    expect(inputs.addEntity(entity).payload).toEqual({ entity })
    expect(inputs.addEntity(entity).payload).not.toHaveProperty('index')
    expect(inputs.addEntity(entity, 0).payload).toEqual({ entity, index: 0 })
    expect(inputs.removeEntity(ENT).payload).toEqual({ entity: ENT })
    expect(inputs.setField(set).payload).toEqual(set)
    expect(inputs.clearField({ component: C1, field: FLD }).payload).toEqual({ component: C1, field: FLD })
    expect(inputs.setEntityEnabled({ entity: ENT, enabled: false }).payload).toEqual({ entity: ENT, enabled: false })
    expect(inputs.setComponentEnabled({ component: C1, enabled: true }).payload).toEqual({
      component: C1,
      enabled: true,
    })
  })

  it('gives inputs that the store of the same ID applies', () => {
    const store = createStore({ id: 'product', model: workbench() })
    const input = storeInputs('product').replaceModel(workbench('Product'))
    const next = send(store, store.initial, input.type, input.payload)
    expect(next.entities[0]?.components[0]?.fields[FLD]).toBe('Product')
  })
})

describe('add-entity', () => {
  const newEntity = (): NewEntity => ({
    id: ENT2,
    components: [{ id: C2, type: CT2, fields: { [FLD2]: 'Footer' } }],
  })
  const stored = () => ({
    id: ENT2,
    enabled: true,
    components: [{ id: C2, type: CT2, enabled: true, fields: { [FLD2]: 'Footer' } }],
  })

  it('adds the entity at the end of the list', () => {
    const store = createStore({ model: workbench() })
    const next = send(store, store.initial, 'store/add-entity', { entity: newEntity() })
    expect(next.entities.map((entity) => entity.id)).toEqual([ENT, ENT2])
    expect(next.entities[1]).toEqual(stored())
    expect(frozenDeep(next)).toBe(true)
  })

  it('refuses the ID of an entity that exists', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: { ...newEntity(), id: ENT } }))
    expect(error.problems).toEqual([{ message: `An entity has the ID "${ENT}"`, path: ['payload', 'entity', 'id'] }])
  })

  it('keeps the earlier entity and the definitions as the same objects', () => {
    const store = createStore({ model: workbench() })
    const next = send(store, store.initial, 'store/add-entity', { entity: newEntity() })
    expect(next.entities[0]).toBe(store.initial.entities[0])
    expect(next.definitions).toBe(store.initial.definitions)
    expect(store.initial.entities).toHaveLength(1)
  })

  it('holds the checked entity, with no key that is not in the form', () => {
    const store = createStore({ model: workbench() })
    const entity = { ...newEntity(), extra: 1 }
    const next = send(store, store.initial, 'store/add-entity', { entity })
    expect(next.entities[1]).toEqual(stored())
  })

  it('refuses an ID that exists, with a problem that names the ID', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: { id: ENT, components: [] } }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(ENT)
    expect(error.problems[0]?.path).toEqual(['payload', 'entity', 'id'])
  })

  it('refuses an entity with a component that the model does not allow, with the path of the model', () => {
    const store = createStore({ model: workbench() })
    const entity = { id: ENT2, components: [{ id: C2, type: CT, fields: { [FLD2]: 'x' } }] }
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity }))
    expect(error.problems[0]?.path).toEqual(['entities', 1, 'components', 0, 'fields', FLD2])
  })

  it('refuses an ID that is not correct', () => {
    const store = createStore()
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: { id: 'x', components: [] } }))
    expect(error.problems[0]?.path).toEqual(['entities', 0, 'id'])
  })

  it('accepts an ID again after remove-entity of the same ID', () => {
    const store = createStore({ model: workbench() })
    const removed = send(store, store.initial, 'store/remove-entity', { entity: ENT })
    const added = send(store, removed, 'store/add-entity', { entity: workbench().entities[0] })
    expect(added.entities).toEqual(workbench().entities)
  })

  it.each([
    ['no payload', undefined, ['payload']],
    ['a payload that is not an object', 'text', ['payload']],
    ['an empty payload', {}, ['payload', 'entity']],
    ['an entity that is not an object', { entity: 7 }, ['payload', 'entity']],
    ['an entity that is an array', { entity: [] }, ['payload', 'entity']],
    ['an entity with no ID', { entity: { components: [] } }, ['payload', 'entity', 'id']],
    ['an entity with an ID that is not a string', { entity: { id: 7, components: [] } }, ['payload', 'entity', 'id']],
    ['an entity with no components', { entity: { id: ENT2 } }, ['payload', 'entity', 'components']],
    [
      'an entity with components that are not a list',
      { entity: { id: ENT2, components: EMPTY_RECORD } },
      ['payload', 'entity', 'components'],
    ],
    [
      'an entity with components of the record form',
      { entity: { id: ENT2, components: RECORD_FORM } },
      ['payload', 'entity', 'components'],
    ],
  ])('refuses %s', (_name, payload, path) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/add-entity', payload))
    expect(error.problems.map((problem) => problem.path)).toContainEqual(path)
  })

  describe('with an index', () => {
    const ENT3 = 'e_33333333-4444-4555-8666-777777777777'
    const third = (): NewEntity => ({ id: ENT3, components: [{ id: C3, type: CT, fields: { [FLD]: 'Third' } }] })
    const thirdStored = () => ({
      id: ENT3,
      enabled: true,
      components: [{ id: C3, type: CT, enabled: true, fields: { [FLD]: 'Third' } }],
    })
    const add = (store: ModelSubsystem<Model>, index?: unknown) =>
      send(
        store,
        store.initial,
        'store/add-entity',
        index === undefined ? { entity: third() } : { entity: third(), index },
      )
    const ids = (part: Model) => part.entities.map((entity) => entity.id)

    it.each([
      [0, [ENT3, ENT, ENT2]],
      [1, [ENT, ENT3, ENT2]],
      [2, [ENT, ENT2, ENT3]],
      [undefined, [ENT, ENT2, ENT3]],
    ])('puts the entity for the index %s at its position', (index, order) => {
      const store = createStore({ model: twoEntities() })
      const next = add(store, index)
      expect(ids(next)).toEqual(order)
      expect(next.entities.find((entity) => entity.id === ENT3)).toEqual(thirdStored())
    })

    it('keeps the other entities as the same objects and freezes the part', () => {
      const store = createStore({ model: twoEntities() })
      const next = add(store, 0)
      expect(next.entities[1]).toBe(store.initial.entities[0])
      expect(next.entities[2]).toBe(store.initial.entities[1])
      expect(frozenDeep(next)).toBe(true)
    })

    it.each([3, -1, 1.5, '1', null])('refuses the index %j', (index) => {
      const store = createStore({ model: twoEntities() })
      const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: third(), index }))
      expect(error.problems).toEqual([
        { message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] },
      ])
    })

    it.each([NaN, Infinity, -Infinity])('refuses the index %s that JSON cannot hold', (index) => {
      const store = createStore({ model: twoEntities() })
      const input: RecordedInput = {
        seq: 1,
        source: 'test',
        type: 'store/add-entity',
        payload: { entity: third(), index },
      }
      const error = refusal(() => store.apply(store.initial, input, { read: () => ({}) }))
      expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'index']])
    })

    it('gives each problem of a refused index and an entity that is not correct', () => {
      const store = createStore({ model: twoEntities() })
      const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: {}, index: 7 }))
      expect(error.problems.map((problem) => problem.path)).toEqual([
        ['payload', 'entity', 'id'],
        ['payload', 'entity', 'components'],
        ['payload', 'index'],
      ])
    })

    it('refuses an ID that exists', () => {
      const store = createStore({ model: twoEntities() })
      const error = refusal(() =>
        send(store, store.initial, 'store/add-entity', { entity: { id: ENT, components: [] }, index: 0 }),
      )
      expect(error.problems[0]?.path).toEqual(['payload', 'entity', 'id'])
    })

    it('accepts a reference to an entity that follows the position', () => {
      const store = createStore({ model: typedModel() })
      const entity = { id: ENT3, components: [{ id: C3, type: CT, fields: { [FLD4]: ENT } }] }
      const next = send(store, store.initial, 'store/add-entity', { entity, index: 0 })
      expect(ids(next)).toEqual([ENT3, ENT, ENT2])
    })

    it('refuses an entity that the model does not allow, with the path of its position', () => {
      const store = createStore({ model: twoEntities() })
      const entity = { id: ENT3, components: [{ id: C3, type: CT, fields: { [FLD2]: 'x' } }] }
      const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity, index: 0 }))
      expect(error.problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD2])
    })
  })

  it('adds an entity and a component with no flag as enabled, and keeps the flags that are given', () => {
    const store = createStore({ model: workbench() })
    const entity: NewEntity = {
      id: ENT2,
      enabled: false,
      components: [
        { id: C2, type: CT2, fields: {} },
        { id: C3, type: CT2, enabled: false, fields: {} },
      ],
    }
    const next = send(store, store.initial, 'store/add-entity', { entity })
    expect(next.entities[1]?.enabled).toBe(false)
    expect(next.entities[1]?.components.map((component) => component.enabled)).toEqual([true, false])
    const plain = send(store, store.initial, 'store/add-entity', { entity: newEntity() })
    expect(plain.entities[1]?.enabled).toBe(true)
    expect(plain.entities[1]?.components[0]?.enabled).toBe(true)
  })

  it.each([
    ['at the end', undefined],
    ['at the index 0', 0],
  ])('refuses a component ID that a component of a different entity has %s, and names the ID', (_name, index) => {
    const store = createStore({ model: workbench() })
    const entity: NewEntity = { id: ENT2, components: [{ id: C1, type: CT, fields: {} }] }
    const payload = index === undefined ? { entity } : { entity, index }
    const error = refusal(() => send(store, store.initial, 'store/add-entity', payload))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(C1)
    expect(error.problems[0]?.path).toEqual(['payload', 'entity', 'components', 0, 'id'])
  })

  it('names the position of the second new component that has a component ID in use', () => {
    const store = createStore({ model: workbench() })
    const entity: NewEntity = {
      id: ENT2,
      components: [
        { id: C2, type: CT, fields: {} },
        { id: C1, type: CT, fields: {} },
      ],
    }
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity }))
    expect(error.problems[0]?.path).toEqual(['payload', 'entity', 'components', 1, 'id'])
  })

  it('refuses a component ID that two new components have', () => {
    const store = createStore({ model: workbench() })
    const entity: NewEntity = {
      id: ENT2,
      components: [
        { id: C2, type: CT, fields: {} },
        { id: C2, type: CT, fields: {} },
      ],
    }
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity }))
    expect(error.problems[0]?.message).toContain(C2)
  })

  it('gives one problem for each fault of the entity form', () => {
    const store = createStore()
    const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity: {} }))
    expect(error.problems.map((problem) => problem.path)).toEqual([
      ['payload', 'entity', 'id'],
      ['payload', 'entity', 'components'],
    ])
  })
})

const FLD3 = 'fld_22222222-3333-4444-8555-666666666666'
const FLD4 = 'fld_33333333-4444-4555-8666-777777777777'
const FLD5 = 'fld_44444444-5555-4666-8777-888888888888'
const ENT3 = 'e_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'

/**
 * A model with a field of each type, a `list` entity that holds a reference, and a `task` entity.
 */
const typedModel = (list: Record<string, unknown> = { [FLD4]: ENT2 }): Model =>
  ({
    assets: [],
    definitions: [
      {
        id: CT,
        label: 'Item',
        fields: [
          { id: FLD, label: 'text', type: 'string' },
          { id: FLD2, label: 'count', type: 'number' },
          { id: FLD3, label: 'done', type: 'boolean' },
          { id: FLD4, label: 'next', type: 'reference' },
          { id: FLD5, label: 'cards', type: 'reference-list' },
        ],
      },
    ],
    entities: [
      { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: list }] },
      { id: ENT2, enabled: true, components: [] },
    ],
  }) as Model

describe('remove-entity with references', () => {
  it('refuses an entity that a different entity refers to, and the part is the same object', () => {
    const store = createStore({ model: typedModel() })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: ENT2 }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(ENT)
    expect(error.problems[0]?.message).toContain('next')
    expect(error.problems[0]?.message).toContain(ENT2)
    expect(store.initial.entities).toHaveLength(2)
  })

  it('removes an entity that refers only to itself', () => {
    const store = createStore({ model: typedModel({ [FLD4]: ENT }) })
    const next = send(store, store.initial, 'store/remove-entity', { entity: ENT })
    expect(next.entities.map((entity) => entity.id)).toEqual([ENT2])
  })
})

/**
 * A model with a `deck` entity that holds a `reference-list` field, and two card entities.
 */
const listModel = (cards?: string[]): Model => ({
  assets: [],
  definitions: [{ id: CT, label: 'Deck', fields: [{ id: FLD5, label: 'cards', type: 'reference-list' }] }],
  entities: [
    {
      id: ENT,
      enabled: true,
      components: [{ id: C1, type: CT, enabled: true, fields: cards === undefined ? {} : { [FLD5]: cards } }],
    },
    { id: ENT2, enabled: true, components: [] },
    { id: ENT3, enabled: true, components: [] },
  ],
})

describe('remove-entity with a reference-list', () => {
  it('refuses an entity that a list of a different entity names, and keeps the part', () => {
    const store = createStore({ model: listModel([ENT2, ENT3]) })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: ENT2 }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(ENT)
    expect(error.problems[0]?.message).toContain('"cards"')
    expect(error.problems[0]?.message).toContain(ENT2)
    expect(store.initial.entities).toHaveLength(3)
  })

  it('removes an entity whose list names only its own entity', () => {
    const store = createStore({ model: listModel([ENT]) })
    const next = send(store, store.initial, 'store/remove-entity', { entity: ENT })
    expect(next.entities.map((entity) => entity.id)).toEqual([ENT2, ENT3])
  })
})

describe('remove-entity', () => {
  it('removes the entity', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/remove-entity', { entity: ENT })
    expect(next.entities).toEqual([twoEntities().entities[1]])
    expect(next.entities[0]).toBe(store.initial.entities[1])
    expect(next.definitions).toBe(store.initial.definitions)
    expect(store.initial.entities).toHaveLength(2)
    expect(frozenDeep(next)).toBe(true)
  })

  it('refuses an ID that no entity has, with a problem that names the ID', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: MISSING }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(MISSING)
    expect(error.problems[0]?.path).toEqual(['payload', 'entity'])
  })

  it('refuses an entity that is not a string, with a problem about the form', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: 7 }))
    expect(error.problems[0]?.message).toContain('string')
    expect(error.problems[0]?.path).toEqual(['payload', 'entity'])
  })

  it('refuses the second removal of one ID', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/remove-entity', { entity: ENT })
    expect(() => send(store, next, 'store/remove-entity', { entity: ENT })).toThrow(InputRefusedError)
  })

  it.each([
    ['no payload', undefined, ['payload']],
    ['a payload that is not an object', 3, ['payload']],
    ['an empty payload', {}, ['payload', 'entity']],
  ])('refuses %s', (_name, payload, path) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', payload))
    expect(error.problems.map((problem) => problem.path)).toEqual([path])
  })
})

describe('set-field', () => {
  const set = (value: unknown = 'Wishem workbench') => ({ component: C1, field: FLD, value })

  it('sets the value and keeps each other entity as the same object', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/set-field', set())
    expect(next.entities[0]?.components[0]?.fields[FLD]).toBe('Wishem workbench')
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.definitions).toBe(store.initial.definitions)
    expect(frozenDeep(next)).toBe(true)
  })

  it('leaves the earlier part unchanged', () => {
    const store = createStore({ model: twoEntities() })
    send(store, store.initial, 'store/set-field', set())
    expect(store.initial.entities[0]?.components[0]?.fields[FLD]).toBe('Wishem')
    expect(store.initial).toEqual(twoEntities())
  })

  it('keeps the other values of the component and the other components', () => {
    const store = createStore({ model: twoComponents() })
    const next = send(store, store.initial, 'store/set-field', set('c'))
    expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{ [FLD]: 'c', [FLD2]: 'b' }, {}])
    expect(next.entities[0]?.components[1]).toBe(store.initial.entities[0]?.components[1])
  })

  it('adds no component, and refuses a component ID that no component has', () => {
    const store = createStore({ model: twoEntities() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', { ...set('Top'), component: MISSING_C }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
    expect(error.problems[0]?.message).toContain(MISSING_C)
    expect(store.initial.entities[1]?.components).toHaveLength(1)
  })

  it('refuses the earlier form of the payload with a problem at the key component', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() =>
      send(store, store.initial, 'store/set-field', { entity: ENT, componentType: CT, field: FLD, value: 'x' }),
    )
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'component']])
    expect(error.problems[0]?.message).toBe('The payload has no string "component" key')
  })

  it('sets the value of the second of two components of one type, and the first stays the same object', () => {
    const store = createStore({ model: sameType() })
    const next = send(store, store.initial, 'store/set-field', { component: C2, field: FLD, value: '#15803d' })
    expect(next.entities[0]?.components.map((component) => component.fields[FLD])).toEqual(['#1d4ed8', '#15803d'])
    expect(next.entities[0]?.components[0]).toBe(store.initial.entities[0]?.components[0])
    expect(next.entities[0]?.components[1]).not.toBe(store.initial.entities[0]?.components[1])
  })

  it('finds a component of an entity that is not the first', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/set-field', { component: C2, field: FLD2, value: 'Top' })
    expect(next.entities[1]?.components[0]?.fields[FLD2]).toBe('Top')
    expect(next.entities[0]).toBe(store.initial.entities[0])
  })

  it('returns the same part object when the value is equal', () => {
    const store = createStore({ model: workbench() })
    const once = send(store, store.initial, 'store/set-field', set('Changed'))
    const twice = send(store, once, 'store/set-field', set('Changed'))
    expect(once).not.toBe(store.initial)
    expect(twice).toBe(once)
  })

  describe('with the five field types', () => {
    const setTyped = (field: string, value: unknown) => ({ component: C1, field, value })
    const setList = (value: unknown) => setTyped(FLD5, value)

    it('sets a number and a boolean', () => {
      const store = createStore({ model: typedModel() })
      const withNumber = send(store, store.initial, 'store/set-field', setTyped(FLD2, 3))
      const both = send(store, withNumber, 'store/set-field', setTyped(FLD3, true))
      expect(both.entities[0]?.components[0]?.fields).toEqual({ [FLD4]: ENT2, [FLD2]: 3, [FLD3]: true })
    })

    it.each([
      ['string', FLD, 'x'],
      ['number', FLD2, 3],
      ['boolean', FLD3, false],
      ['reference', FLD4, ENT2],
      ['reference-list', FLD5, [ENT2]],
    ])('returns the same part object for the same value of a %s field', (_type, field, value) => {
      const store = createStore({
        model: typedModel({ [FLD]: 'x', [FLD2]: 3, [FLD3]: false, [FLD4]: ENT2, [FLD5]: [ENT2] }),
      })
      expect(send(store, store.initial, 'store/set-field', setTyped(field, value))).toBe(store.initial)
    })

    it('sets a list, and gives the same part object for an equal list in a new object', () => {
      const store = createStore({ model: listModel([ENT2, ENT3]) })
      const same = send(store, store.initial, 'store/set-field', setList([ENT2, ENT3]))
      expect(same).toBe(store.initial)
    })

    it('gives the new order for the same IDs in a different order', () => {
      const store = createStore({ model: listModel([ENT2, ENT3]) })
      const next = send(store, store.initial, 'store/set-field', setList([ENT3, ENT2]))
      expect(next).not.toBe(store.initial)
      expect(next.entities[0]?.components[0]?.fields[FLD5]).toEqual([ENT3, ENT2])
      expect(next.entities[1]).toBe(store.initial.entities[1])
    })

    it('sets a list on a field with no value, and sets an empty list', () => {
      const store = createStore({ model: listModel() })
      const filled = send(store, store.initial, 'store/set-field', setList([ENT2]))
      expect(filled.entities[0]?.components[0]?.fields[FLD5]).toEqual([ENT2])
      const empty = send(store, filled, 'store/set-field', setList([]))
      expect(empty.entities[0]?.components[0]?.fields[FLD5]).toEqual([])
      expect(send(store, empty, 'store/set-field', setList([]))).toBe(empty)
    })

    it('refuses a list with an ID two times', () => {
      const store = createStore({ model: listModel() })
      const error = refusal(() => send(store, store.initial, 'store/set-field', setList([ENT2, ENT2])))
      expect(error.problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD5, 1])
    })

    it('returns the same part object for a reference set two times in a row', () => {
      const store = createStore({ model: typedModel({}) })
      const once = send(store, store.initial, 'store/set-field', setTyped(FLD4, ENT2))
      expect(send(store, once, 'store/set-field', setTyped(FLD4, ENT2))).toBe(once)
    })

    it('refuses the text "3" for a number field that holds 3', () => {
      const store = createStore({ model: typedModel({ [FLD2]: 3 }) })
      const error = refusal(() => send(store, store.initial, 'store/set-field', setTyped(FLD2, '3')))
      expect(error.problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD2])
    })

    it('refuses a reference to an entity that does not exist, with a problem that names the ID', () => {
      const store = createStore({ model: typedModel() })
      const error = refusal(() => send(store, store.initial, 'store/set-field', setTyped(FLD4, MISSING)))
      expect(error.problems).toHaveLength(1)
      expect(error.problems[0]?.message).toContain(MISSING)
    })
  })

  it('refuses a component that does not exist, with a problem that names the ID', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', { ...set(), component: MISSING_C }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(MISSING_C)
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
  })

  it('refuses the ID of an entity as a component ID', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', { ...set(), component: ENT }))
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
  })

  it('refuses a field of a different component type, with a problem that names the field', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', { ...set(), field: FLD2 }))
    expect(error.problems[0]?.message).toContain(FLD2)
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
  })

  it.each([
    ['a number', 7],
    ['null', null],
    ['an object', { a: 1 }],
  ])('refuses a value that is %s, with the path of the model', (_name, value) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', set(value)))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD])
  })

  it.each([
    ['no payload', undefined, [['payload']]],
    ['a payload that is not an object', 'text', [['payload']]],
    [
      'an empty payload',
      {},
      [
        ['payload', 'component'],
        ['payload', 'field'],
        ['payload', 'value'],
      ],
    ],
    ['no value', { component: C1, field: FLD }, [['payload', 'value']]],
  ])('refuses %s', (_name, payload, paths) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', payload))
    expect(error.problems.map((problem) => problem.path)).toEqual(paths)
  })

  it.each([
    ['component', { ...set(), component: 1 }],
    ['field', { ...set(), field: [] }],
  ])('refuses a %s that is not a string, with a problem about the form', (key, payload) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-field', payload))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', key])
    expect(error.problems[0]?.message).toBe(`The payload has no string "${key}" key`)
  })
})

describe('clear-field', () => {
  const clear = (field = FLD2) => ({ component: C1, field })

  it('removes the value, keeps the empty component, and keeps the other entity as the same object', () => {
    const model = typedModel({ [FLD2]: 3 })
    const store = createStore({ model })
    const next = send(store, store.initial, 'store/clear-field', clear())
    expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{}])
    expect(Object.hasOwn(next.entities[0]?.components[0]?.fields ?? {}, FLD2)).toBe(false)
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.definitions).toBe(store.initial.definitions)
    expect(frozenDeep(next)).toBe(true)
    expect(store.initial.entities[0]?.components[0]?.fields[FLD2]).toBe(3)
  })

  it('keeps the other values and the other components', () => {
    const store = createStore({ model: twoComponents() })
    const next = send(store, store.initial, 'store/clear-field', clear(FLD))
    expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{ [FLD2]: 'b' }, {}])
    expect(next.entities[0]?.components[1]).toBe(store.initial.entities[0]?.components[1])
  })

  it('keeps the component after the clear of its last value', () => {
    const store = createStore({ model: workbench() })
    const next = send(store, store.initial, 'store/clear-field', clear(FLD))
    expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{}])
    expect(validateModelOk(next)).toBe(true)
  })

  it('clears a reference and then accepts the removal of the entity that it named', () => {
    const store = createStore({ model: typedModel({ [FLD4]: ENT2 }) })
    const refused = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: ENT2 }))
    expect(refused.problems.length).toBeGreaterThan(0)
    const cleared = send(store, store.initial, 'store/clear-field', clear(FLD4))
    const removed = send(store, cleared, 'store/remove-entity', { entity: ENT2 })
    expect(removed.entities.map((entity) => entity.id)).toEqual([ENT])
  })

  it('uses the ID for the type of the input', () => {
    const store = createStore({ id: 'product', model: typedModel({ [FLD2]: 3 }) })
    const input = storeInputs('product').clearField(clear())
    const next = send(store, store.initial, input.type, input.payload)
    expect(storeInputs('product').clearField(clear()).type).toBe('product/clear-field')
    expect(next.entities[0]?.components[0]?.fields).toEqual({})
    expect(store.inputs).toContain('product/clear-field')
  })

  it.each([
    ['a field with no value', typedModel({ [FLD]: 'x' }), clear(FLD2)],
    ['a component with no value', typedModel({}), clear(FLD2)],
  ])('returns the same part for %s', (_name, model, payload) => {
    const store = createStore({ model })
    const next = send(store, store.initial, 'store/clear-field', payload)
    expect(next).toBe(store.initial)
    expect(next.entities[0]?.components).toHaveLength(1)
  })

  it('adds no component for a component ID that no component has', () => {
    const store = createStore({ model: typedModel({}) })
    const error = refusal(() => send(store, store.initial, 'store/clear-field', { ...clear(), component: MISSING_C }))
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'component']])
    expect(store.initial.entities[1]?.components).toEqual([])
  })

  it('keeps the same part for a component with an empty fields record', () => {
    const store = createStore({ model: typedModel({}) })
    const next = send(store, store.initial, 'store/clear-field', clear(FLD))
    expect(next).toBe(store.initial)
    expect(next.entities[0]?.components[0]?.fields).toEqual({})
  })

  it('clears the value of the second of two components of one type, and the first stays the same object', () => {
    const store = createStore({ model: sameType() })
    const next = send(store, store.initial, 'store/clear-field', { component: C2, field: FLD })
    expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{ [FLD]: '#1d4ed8' }, {}])
    expect(next.entities[0]?.components[0]).toBe(store.initial.entities[0]?.components[0])
  })

  it('returns the same part for a second clear', () => {
    const store = createStore({ model: typedModel({ [FLD2]: 3 }) })
    const once = send(store, store.initial, 'store/clear-field', clear())
    expect(once).not.toBe(store.initial)
    expect(send(store, once, 'store/clear-field', clear())).toBe(once)
  })

  it('accepts a frozen part', () => {
    const store = createStore({ model: typedModel({ [FLD2]: 3 }) })
    expect(Object.isFrozen(store.initial)).toBe(true)
    expect(() => send(store, store.initial, 'store/clear-field', clear())).not.toThrow()
  })

  it('refuses the component of a removed entity, with a problem that names the ID', () => {
    const store = createStore({ model: twoEntities() })
    const removed = send(store, store.initial, 'store/remove-entity', { entity: ENT2 })
    const error = refusal(() => send(store, removed, 'store/clear-field', { component: C2, field: FLD2 }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain(C2)
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
  })

  it('refuses the keys entity and componentType of the earlier form', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() =>
      send(store, store.initial, 'store/clear-field', { entity: ENT, componentType: CT, field: FLD }),
    )
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'component']])
    expect(error.problems[0]?.message).toBe('The payload has no string "component" key')
  })

  it('refuses a field of a different component type, also when nothing is to clear', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/clear-field', { component: C1, field: FLD2 }))
    expect(error.problems[0]?.message).toContain(FLD2)
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
  })

  it.each([
    ['no payload', undefined, [['payload']]],
    ['a payload that is not an object', 'text', [['payload']]],
    [
      'an empty payload',
      {},
      [
        ['payload', 'component'],
        ['payload', 'field'],
      ],
    ],
  ])('refuses %s', (_name, payload, paths) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/clear-field', payload))
    expect(error.problems.map((problem) => problem.path)).toEqual(paths)
  })

  it.each([
    ['component', { component: 1, field: FLD }],
    ['field', { component: C1, field: [] }],
  ])('refuses a %s that is not a string, with a problem about the form', (key, payload) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/clear-field', payload))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', key])
    expect(error.problems[0]?.message).toBe(`The payload has no string "${key}" key`)
  })
})

describe('set-entity-enabled', () => {
  const flag = (enabled: unknown = false, entity: unknown = ENT) => ({ entity, enabled })

  it('sets the flag of the entity, and each component and field stays the same', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/set-entity-enabled', flag())
    expect(next.entities[0]?.enabled).toBe(false)
    expect(next.entities[0]?.components).toBe(store.initial.entities[0]?.components)
    expect(next.entities[0]?.components.every((component) => component.enabled)).toBe(true)
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.definitions).toBe(store.initial.definitions)
    expect(frozenDeep(next)).toBe(true)
    expect(store.initial.entities[0]?.enabled).toBe(true)
  })

  it('sets the flag of the second entity and keeps the first entity', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/set-entity-enabled', flag(false, ENT2))
    expect(next.entities.map((entity) => entity.enabled)).toEqual([true, false])
    expect(next.entities[0]).toBe(store.initial.entities[0])
  })

  it('enables an entity again', () => {
    const store = createStore({ model: twoEntities() })
    const off = send(store, store.initial, 'store/set-entity-enabled', flag(false))
    const on = send(store, off, 'store/set-entity-enabled', flag(true))
    expect(on.entities[0]?.enabled).toBe(true)
    expect(on).toEqual(store.initial)
  })

  it.each([true, false])('keeps the same part object for the same value %s', (enabled) => {
    const store = createStore({ model: twoEntities() })
    const start = enabled ? store.initial : send(store, store.initial, 'store/set-entity-enabled', flag(false))
    expect(send(store, start, 'store/set-entity-enabled', flag(enabled))).toBe(start)
  })

  it('refuses an entity that does not exist, and names the ID', () => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-entity-enabled', flag(false, MISSING)))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', 'entity'])
    expect(error.problems[0]?.message).toContain(MISSING)
  })

  it.each([
    ['a string', 'false'],
    ['a number', 0],
    ['null', null],
  ])('refuses enabled that is %s, and keeps the part', (_name, enabled) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-entity-enabled', flag(enabled)))
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'enabled']])
  })

  it.each([
    ['no payload', undefined, [['payload']]],
    ['an empty payload', {}, [['payload', 'entity']]],
    ['an entity that is not a string', { entity: 1, enabled: true }, [['payload', 'entity']]],
    ['no enabled', { entity: ENT }, [['payload', 'enabled']]],
  ])('refuses %s', (_name, payload, paths) => {
    const store = createStore({ model: workbench() })
    const error = refusal(() => send(store, store.initial, 'store/set-entity-enabled', payload))
    expect(error.problems.map((problem) => problem.path)).toEqual(paths)
  })

  it('applies for a store with the ID product', () => {
    const store = createStore({ id: 'product', model: workbench() })
    const input = storeInputs('product').setEntityEnabled({ entity: ENT, enabled: false })
    expect(send(store, store.initial, input.type, input.payload).entities[0]?.enabled).toBe(false)
    expect(store.inputs).toContain('product/set-entity-enabled')
  })
})

describe('set-component-enabled', () => {
  const flag = (enabled: unknown = false, component: unknown = C2) => ({ component, enabled })

  it('disables the second of two components of one type, and the first stays the same object', () => {
    const store = createStore({ model: sameType() })
    const next = send(store, store.initial, 'store/set-component-enabled', flag())
    expect(next.entities[0]?.components.map((component) => component.enabled)).toEqual([true, false])
    expect(next.entities[0]?.components[0]).toBe(store.initial.entities[0]?.components[0])
    expect(next.entities[0]?.enabled).toBe(true)
    expect(next.entities[0]?.components[1]?.fields).toEqual(store.initial.entities[0]?.components[1]?.fields)
    expect(frozenDeep(next)).toBe(true)
  })

  it('finds a component of an entity that is not the first', () => {
    const store = createStore({ model: twoEntities() })
    const next = send(store, store.initial, 'store/set-component-enabled', flag(false, C2))
    expect(next.entities[1]?.components[0]?.enabled).toBe(false)
    expect(next.entities[0]).toBe(store.initial.entities[0])
  })

  it.each([true, false])('keeps the same part object for the same value %s', (enabled) => {
    const store = createStore({ model: sameType() })
    const start = enabled ? store.initial : send(store, store.initial, 'store/set-component-enabled', flag(false))
    expect(send(store, start, 'store/set-component-enabled', flag(enabled))).toBe(start)
  })

  it('refuses a component that does not exist, and names the ID', () => {
    const store = createStore({ model: sameType() })
    const error = refusal(() => send(store, store.initial, 'store/set-component-enabled', flag(false, MISSING_C)))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
    expect(error.problems[0]?.message).toContain(MISSING_C)
  })

  it('refuses the ID of an entity', () => {
    const store = createStore({ model: sameType() })
    const error = refusal(() => send(store, store.initial, 'store/set-component-enabled', flag(false, ENT)))
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
  })

  it.each([
    ['a string', 'false'],
    ['a number', 0],
    ['null', null],
  ])('refuses enabled that is %s', (_name, enabled) => {
    const store = createStore({ model: sameType() })
    const error = refusal(() => send(store, store.initial, 'store/set-component-enabled', flag(enabled)))
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'enabled']])
  })

  it.each([
    ['no payload', undefined, [['payload']]],
    ['an empty payload', {}, [['payload', 'component']]],
    ['no enabled', { component: C1 }, [['payload', 'enabled']]],
  ])('refuses %s', (_name, payload, paths) => {
    const store = createStore({ model: sameType() })
    const error = refusal(() => send(store, store.initial, 'store/set-component-enabled', payload))
    expect(error.problems.map((problem) => problem.path)).toEqual(paths)
  })

  it('applies for a store with the ID product', () => {
    const store = createStore({ id: 'product', model: sameType() })
    const input = storeInputs('product').setComponentEnabled({ component: C2, enabled: false })
    expect(send(store, store.initial, input.type, input.payload).entities[0]?.components[1]?.enabled).toBe(false)
    expect(store.inputs).toContain('product/set-component-enabled')
  })
})

describe('set-component-enabled of a disabled entity', () => {
  it('keeps the flag of the entity', () => {
    const model = sameType()
    const disabled: Model = { ...model, entities: [{ ...model.entities[0], enabled: false }] }
    const store = createStore({ model: disabled })
    const next = send(store, store.initial, 'store/set-component-enabled', { component: C2, enabled: false })
    expect(next.entities[0]?.enabled).toBe(false)
    expect(next.entities[0]?.components.map((component) => component.enabled)).toEqual([true, false])
  })
})

describe('add-reference', () => {
  const add = (reference: string, field = FLD5) => ({ component: C1, field, reference })
  const cardsOf = (part: Model) => part.entities[0]?.components[0]?.fields[FLD5]

  it('adds the ID at the end, and each other entity is the same object', () => {
    const store = createStore({ model: listModel([ENT2]) })
    const next = send(store, store.initial, 'store/add-reference', add(ENT3))
    expect(cardsOf(next)).toEqual([ENT2, ENT3])
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.entities[2]).toBe(store.initial.entities[2])
    expect(frozenDeep(next)).toBe(true)
  })

  it('sets a list with the one ID when the component has no value', () => {
    const store = createStore({ model: listModel() })
    expect(cardsOf(send(store, store.initial, 'store/add-reference', add(ENT2)))).toEqual([ENT2])
  })

  it('sets a list with the one ID when the component omits the field', () => {
    const store = createStore({
      model: {
        ...listModel(),
        entities: listModel().entities,
      },
    })
    const next = send(store, store.initial, 'store/add-reference', add(ENT2))
    expect(cardsOf(next)).toEqual([ENT2])
  })

  it('keeps the other fields of the component', () => {
    const store = createStore({ model: typedModel({ [FLD]: 'x', [FLD2]: 3 }) })
    const next = send(store, store.initial, 'store/add-reference', add(ENT2))
    expect(next.entities[0]?.components[0]?.fields).toEqual({ [FLD]: 'x', [FLD2]: 3, [FLD5]: [ENT2] })
  })

  it('accepts an ID that the list holds and gives the same part', () => {
    const store = createStore({ model: listModel([ENT2]) })
    expect(send(store, store.initial, 'store/add-reference', add(ENT2))).toBe(store.initial)
  })

  it('refuses a field of a different type with a problem that names the field and the type', () => {
    const store = createStore({ model: typedModel() })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', add(ENT2, FLD)))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
    expect(error.problems[0]?.message).toContain('text')
    expect(error.problems[0]?.message).toContain('reference-list')
  })

  it('refuses an ID that no entity has and names the ID', () => {
    const store = createStore({ model: listModel([ENT2]) })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', add(MISSING)))
    expect(error.problems[0]?.path).toEqual(['payload', 'reference'])
    expect(error.problems[0]?.message).toContain(MISSING)
  })

  it('refuses a component that does not exist, and names the ID', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() =>
      send(store, store.initial, 'store/add-reference', { ...add(ENT2), component: MISSING_C }),
    )
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
    expect(error.problems[0]?.message).toContain(MISSING_C)
  })

  it('refuses the earlier form of the payload', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() =>
      send(store, store.initial, 'store/add-reference', {
        entity: ENT,
        componentType: CT,
        field: FLD5,
        reference: ENT2,
      }),
    )
    expect(error.problems.map((problem) => problem.path)).toEqual([['payload', 'component']])
    expect(error.problems[0]?.message).toBe('The payload has no string "component" key')
  })

  it('refuses a field that the component type does not have', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', add(ENT2, FLD2)))
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
  })

  it.each([
    ['no reference key', { component: C1, field: FLD5 }, 'reference'],
    ['a reference that is not a string', { component: C1, field: FLD5, reference: 5 }, 'reference'],
    ['a component that is not a string', { component: 5, field: FLD5, reference: ENT2 }, 'component'],
    ['a field that is not a string', { component: C1, field: 5, reference: ENT2 }, 'field'],
  ])('refuses a payload with %s', (_name, payload, key) => {
    const store = createStore({ model: listModel() })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', payload))
    expect(error.problems.map((problem) => problem.path)).toContainEqual(['payload', key])
    expect(error.problems.map((problem) => problem.message)).toContain(`The payload has no string "${key}" key`)
  })

  it('refuses a field of the type reference and names the type', () => {
    const store = createStore({ model: typedModel() })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', add(ENT2, FLD4)))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
    expect(error.problems[0]?.message).toContain('reference-list')
  })

  it('refuses a payload that is not an object', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() => send(store, store.initial, 'store/add-reference', 'x'))
    expect(error.problems[0]?.path).toEqual(['payload'])
  })

  it('applies for a store with the ID product and not for the ID store', () => {
    const store = createStore({ id: 'product', model: listModel() })
    const input = storeInputs('product').addReference(add(ENT2))
    expect(input.type).toBe('product/add-reference')
    expect(cardsOf(send(store, store.initial, input.type, input.payload))).toEqual([ENT2])
    expect(store.inputs).toContain('product/add-reference')
    expect(() => send(store, store.initial, 'store/add-reference', add(ENT2))).toThrow(InputRefusedError)
  })
})

describe('remove-reference', () => {
  const remove = (reference: string, field = FLD5) => ({ component: C1, field, reference })
  const cardsOf = (part: Model) => part.entities[0]?.components[0]?.fields[FLD5]

  it('removes the ID and keeps the order of the others', () => {
    const store = createStore({ model: listModel([ENT2, ENT3, ENT]) })
    const next = send(store, store.initial, 'store/remove-reference', remove(ENT3))
    expect(cardsOf(next)).toEqual([ENT2, ENT])
    expect(next.entities[1]).toBe(store.initial.entities[1])
  })

  it('keeps the other fields of the component', () => {
    const store = createStore({ model: typedModel({ [FLD]: 'x', [FLD5]: [ENT2] }) })
    const next = send(store, store.initial, 'store/remove-reference', remove(ENT2))
    expect(next.entities[0]?.components[0]?.fields).toEqual({ [FLD]: 'x', [FLD5]: [] })
  })

  it('leaves [] after the removal of the last item', () => {
    const store = createStore({ model: listModel([ENT2]) })
    expect(cardsOf(send(store, store.initial, 'store/remove-reference', remove(ENT2)))).toEqual([])
  })

  it('accepts an ID that the list does not hold and gives the same part', () => {
    const store = createStore({ model: listModel([ENT2]) })
    expect(send(store, store.initial, 'store/remove-reference', remove(ENT3))).toBe(store.initial)
  })

  it('accepts a field with no value and gives the same part', () => {
    const store = createStore({ model: listModel() })
    expect(send(store, store.initial, 'store/remove-reference', remove(ENT3))).toBe(store.initial)
  })

  it('accepts an ID that no entity has when the list does not hold it', () => {
    const store = createStore({ model: listModel([ENT2]) })
    expect(send(store, store.initial, 'store/remove-reference', remove(MISSING))).toBe(store.initial)
  })

  it('refuses a field of a different type, also when nothing is to remove', () => {
    const store = createStore({ model: typedModel() })
    const error = refusal(() => send(store, store.initial, 'store/remove-reference', remove(ENT2, FLD)))
    expect(error.problems[0]?.path).toEqual(['payload', 'field'])
    expect(error.problems[0]?.message).toContain('reference-list')
  })

  it('refuses a payload with no reference key', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() => send(store, store.initial, 'store/remove-reference', { component: C1, field: FLD5 }))
    expect(error.problems[0]?.path).toEqual(['payload', 'reference'])
  })

  it('refuses a component that does not exist', () => {
    const store = createStore({ model: listModel() })
    const error = refusal(() =>
      send(store, store.initial, 'store/remove-reference', { ...remove(ENT2), component: MISSING_C }),
    )
    expect(error.problems[0]?.path).toEqual(['payload', 'component'])
    expect(error.problems[0]?.message).toContain(MISSING_C)
  })

  it('makes the removal of the entity possible after the removal of its reference', () => {
    const store = createStore({ model: listModel([ENT2, ENT3]) })
    const removed = send(store, store.initial, 'store/remove-reference', remove(ENT2))
    const next = send(store, removed, 'store/remove-entity', { entity: ENT2 })
    expect(next.entities.map((entity) => entity.id)).toEqual([ENT, ENT3])
    expect(cardsOf(next)).toEqual([ENT3])
  })

  it('applies for a store with the ID product', () => {
    const store = createStore({ id: 'product', model: listModel([ENT2]) })
    const input = storeInputs('product').removeReference(remove(ENT2))
    expect(input.type).toBe('product/remove-reference')
    expect(cardsOf(send(store, store.initial, input.type, input.payload))).toEqual([])
  })
})

describe('a list of references of the caller', () => {
  const cardsOf = (model: Model, index = 0): unknown => model.entities[index]?.components[0]?.fields[FLD5]
  const apply = (store: ModelSubsystem<Model>, type: string, payload: unknown): Model => {
    seq += 1
    return store.apply(store.initial, { seq, source: 'test', type, payload }, { read: () => ({}) })
  }

  it('stays unfrozen after createStore, and the store model has the same IDs', () => {
    const list = [ENT2, ENT3]
    const store = createStore({ model: listModel(list) })
    expect(Object.isFrozen(list)).toBe(false)
    expect(() => list.push(ENT)).not.toThrow()
    expect(cardsOf(store.initial)).toEqual([ENT2, ENT3])
  })

  it('stays unfrozen after replace-model', () => {
    const list = [ENT2, ENT3]
    const store = createStore({ model: listModel() })
    const next = apply(store, 'store/replace-model', { model: listModel(list) })
    expect(Object.isFrozen(list)).toBe(false)
    expect(cardsOf(next)).toEqual([ENT2, ENT3])
    expect(cardsOf(next)).not.toBe(list)
  })

  it('stays unfrozen after set-field', () => {
    const list = [ENT3, ENT2]
    const store = createStore({ model: listModel() })
    const next = apply(store, 'store/set-field', { component: C1, field: FLD5, value: list })
    expect(Object.isFrozen(list)).toBe(false)
    expect(cardsOf(next)).toEqual([ENT3, ENT2])
    expect(cardsOf(next)).not.toBe(list)
  })

  it('stays unfrozen after add-entity', () => {
    const list = [ENT2]
    const store = createStore({ model: listModel() })
    const entity: NewEntity = {
      id: 'e_cccccccc-dddd-4eee-8fff-000000000000',
      components: [{ id: C2, type: CT, fields: { [FLD5]: list } }],
    }
    const next = apply(store, 'store/add-entity', { entity })
    expect(Object.isFrozen(list)).toBe(false)
    expect(cardsOf(next, 3)).toEqual([ENT2])
    expect(cardsOf(next, 3)).not.toBe(list)
  })

  it('add-reference and remove-reference give a new array and keep the earlier one', () => {
    const store = createStore({ model: listModel([ENT2]) })
    const before = cardsOf(store.initial)
    const added = apply(store, 'store/add-reference', { component: C1, field: FLD5, reference: ENT3 })
    expect(cardsOf(added)).toEqual([ENT2, ENT3])
    expect(cardsOf(added)).not.toBe(before)
    expect(before).toEqual([ENT2])
    const removed = apply(store, 'store/remove-reference', { component: C1, field: FLD5, reference: ENT2 })
    expect(cardsOf(removed)).toEqual([])
    expect(cardsOf(removed)).not.toBe(before)
    expect(before).toEqual([ENT2])
  })
})

describe('a store that holds assets', () => {
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CT3 = 'ct_88888888-9999-4aaa-8bbb-cccccccccccc'
  const LINK = 'fld_55555555-6666-4777-8888-999999999999'
  const ENT4 = 'e_cccccccc-dddd-4eee-8fff-000000000000'

  /**
   * An entity with an AppBar, an entity with a deck, and one asset.
   */
  const assetModel = (): Model => ({
    definitions: [
      { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] },
      { id: CT2, label: 'Deck', fields: [{ id: FLD5, label: 'cards', type: 'reference-list' }] },
    ],
    entities: [
      { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }] },
      { id: ENT2, enabled: true, components: [{ id: C2, type: CT2, enabled: true, fields: { [FLD5]: [ENT] } }] },
    ],
    assets: [
      { id: ASSET, enabled: true, components: [{ id: CA, type: CT, enabled: true, fields: { [FLD]: 'ring' } }] },
    ],
  })

  const inputs: [string, (model: Model) => unknown][] = [
    [
      'replace-model',
      (model) => ({ model: { ...model, entities: [{ ...model.entities[0], enabled: false }, model.entities[1]] } }),
    ],
    ['add-entity', () => ({ entity: { id: ENT4, components: [] } })],
    ['remove-entity', () => ({ entity: ENT2 })],
    ['set-field', () => ({ component: C1, field: FLD, value: 'Other' })],
    ['clear-field', () => ({ component: C1, field: FLD })],
    ['add-reference', () => ({ component: C2, field: FLD5, reference: ENT2 })],
    ['remove-reference', () => ({ component: C2, field: FLD5, reference: ENT })],
    ['set-entity-enabled', () => ({ entity: ENT, enabled: false })],
    ['set-component-enabled', () => ({ component: C1, enabled: false })],
  ]

  describe.each(inputs)('%s', (type, payload) => {
    it('keeps the assets of the part', () => {
      const store = createStore({ model: assetModel() })
      const next = send(store, store.initial, `store/${type}`, payload(store.initial))
      expect(next).not.toBe(store.initial)
      expect(next.assets).toEqual(store.initial.assets)
      if (type !== 'replace-model') {
        expect(next.assets).toBe(store.initial.assets)
        expect(next.assets[0]).toBe(store.initial.assets[0])
      }
    })
  })

  it('refuses remove-entity for an entity that a component of an asset refers to', () => {
    const model: Model = {
      definitions: [
        { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] },
        { id: CT3, label: 'Map', fields: [{ id: LINK, label: 'room', type: 'reference' }] },
      ],
      entities: [{ id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: {} }] }],
      assets: [
        { id: ASSET, enabled: true, components: [{ id: CA, type: CT3, enabled: true, fields: { [LINK]: ENT } }] },
      ],
    }
    const store = createStore({ model })
    const error = refusal(() => send(store, store.initial, 'store/remove-entity', { entity: ENT }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toBe(
      `Asset ${ASSET} has the field "room" of "Map", which refers to the entity "${ENT}", and no entity has that ID`,
    )
    expect(error.problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', LINK])
  })

  it('holds the assets of a first model, and gives assets: [] for a first model with none', () => {
    expect(createStore({ model: assetModel() }).initial.assets).toHaveLength(1)
    expect(createStore({ model: { definitions: [], entities: [] } }).initial.assets).toEqual([])
  })

  it('freezes the assets of the first model', () => {
    expect(frozenDeep(createStore({ model: assetModel() }).initial.assets)).toBe(true)
  })
})

describe('the inputs of the assets', () => {
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const PIC = 'ct_99999999-aaaa-4bbb-8ccc-dddddddddddd'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const USE = 'fld_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
  const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const A2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const A3 = 'a_7b2a3f4e-5d6c-4e7f-8a0b-1c2d3e4f5a6b'
  const A4 = 'a_00000000-0000-4000-8000-000000000000'
  const CA1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CA2 = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CA3 = 'c_1f0e9d8c-7b6a-4f5e-8d4c-3b2a1f0e9d8c'
  const CP = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const CQ = 'c_3b2a1f0e-9d8c-4b7a-8f6e-5d4c3b2a1f0e'

  const definitionsOf = () => [
    { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' as const }] },
    { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes' as const, accept: ['image/*'] }] },
    { id: PIC, label: 'Picture', fields: [{ id: USE, label: 'image', type: 'asset' as const, requires: IMG }] },
  ]
  const image = (id: string, hash = H1) => ({ id, type: IMG, enabled: true, fields: { [BYTES]: hash } })
  const appBar = {
    id: ENT,
    enabled: true,
    components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }],
  }
  const withAssets = (assets: Model['assets'], entities: Model['entities'] = [appBar]): Model => ({
    definitions: definitionsOf(),
    entities,
    assets,
  })
  const assetOf = (id: string, component: string, hash = H1) => ({
    id,
    enabled: true,
    components: [image(component, hash)],
  })
  const startWith = (model: Model) => createStore({ model })

  describe('add-asset', () => {
    const newAsset = (id = A1, component = CA1) => ({
      id,
      components: [{ id: component, type: IMG, fields: { [BYTES]: H1 } }],
    })

    it('adds a first asset with the flags true and keeps each entity and the definitions', () => {
      const store = startWith(withAssets([]))
      const next = send(store, store.initial, 'store/add-asset', { asset: newAsset() })
      expect(next.assets).toEqual([assetOf(A1, CA1)])
      expect(next.entities).toBe(store.initial.entities)
      expect(next.definitions).toBe(store.initial.definitions)
      expect(frozenDeep(next)).toBe(true)
      expect(store.initial.assets).toEqual([])
    })

    it('adds an asset with the flags that the input gives', () => {
      const store = startWith(withAssets([]))
      const asset = { id: A1, enabled: false, components: [{ ...image(CA1), enabled: false }] }
      const next = send(store, store.initial, 'store/add-asset', { asset })
      expect(next.assets).toEqual([asset])
    })

    it('adds an asset at the end with no index', () => {
      const store = startWith(withAssets([assetOf(A1, CA1), assetOf(A2, CA2)]))
      const next = send(store, store.initial, 'store/add-asset', { asset: newAsset(A3, CA3) })
      expect(next.assets.map((asset) => asset.id)).toEqual([A1, A2, A3])
    })

    it('adds an asset at the start with the index 0 and keeps the other assets', () => {
      const store = startWith(withAssets([assetOf(A1, CA1), assetOf(A2, CA2)]))
      const next = send(store, store.initial, 'store/add-asset', { asset: newAsset(A3, CA3), index: 0 })
      expect(next.assets.map((asset) => asset.id)).toEqual([A3, A1, A2])
      expect(next.assets[1]).toBe(store.initial.assets[0])
      expect(next.assets[2]).toBe(store.initial.assets[1])
      expect(next.entities).toBe(store.initial.entities)
    })

    it('refuses the ID of an asset that exists', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset: newAsset(A1, CA2) }))
      expect(error.problems).toEqual([{ message: `An asset has the ID "${A1}"`, path: ['payload', 'asset', 'id'] }])
      expect(store.initial.assets).toHaveLength(1)
    })

    it.each([3, -1, 1.5, '1'])('refuses the index %j', (index) => {
      const store = startWith(withAssets([assetOf(A1, CA1), assetOf(A2, CA2)]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset: newAsset(A3, CA3), index }))
      expect(error.problems).toEqual([
        { message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] },
      ])
    })

    it('refuses a payload with no asset', () => {
      const store = startWith(withAssets([]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', {}))
      expect(error.problems).toEqual([{ message: 'The payload has no "asset" object', path: ['payload', 'asset'] }])
    })

    it('refuses an asset with no ID and no components list', () => {
      const store = startWith(withAssets([]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset: {} }))
      expect(error.problems.map((problem) => problem.path)).toEqual([
        ['payload', 'asset', 'id'],
        ['payload', 'asset', 'components'],
      ])
    })

    it('refuses a hash that is not correct and names the field', () => {
      const store = startWith(withAssets([]))
      const asset = { id: A1, components: [{ id: CA1, type: IMG, fields: { [BYTES]: 'abc' } }] }
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset }))
      expect(error.problems).toEqual([
        {
          message: `Asset ${A1} has the value "abc" for the field "bytes" of "Image", which is not "sha256-" and 64 hexadecimal digits in lowercase`,
          path: ['assets', 0, 'components', 0, 'fields', BYTES],
        },
      ])
    })

    it('refuses the ID of a component of an entity', () => {
      const store = startWith(withAssets([]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset: newAsset(A1, C1) }))
      expect(error.problems).toEqual([
        { message: `A component has the ID "${C1}"`, path: ['payload', 'asset', 'components', 0, 'id'] },
      ])
    })

    it('refuses the ID of a component of an asset', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/add-asset', { asset: newAsset(A2, CA1) }))
      expect(error.problems).toEqual([
        { message: `A component has the ID "${CA1}"`, path: ['payload', 'asset', 'components', 0, 'id'] },
      ])
    })

    it('refuses an entity with the ID of a component of an asset', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const entity = {
        id: ENT2,
        components: [{ id: CA1, type: CT, fields: { [FLD]: 'x' } }],
      }
      const error = refusal(() => send(store, store.initial, 'store/add-entity', { entity }))
      expect(error.problems).toEqual([
        { message: `A component has the ID "${CA1}"`, path: ['payload', 'entity', 'components', 0, 'id'] },
      ])
    })
  })

  describe('remove-asset', () => {
    it('removes the first asset and keeps each entity and the other asset', () => {
      const store = startWith(withAssets([assetOf(A1, CA1), assetOf(A2, CA2)]))
      const next = send(store, store.initial, 'store/remove-asset', { asset: A1 })
      expect(next.assets).toEqual([assetOf(A2, CA2)])
      expect(next.assets[0]).toBe(store.initial.assets[1])
      expect(next.entities).toBe(store.initial.entities)
      expect(next.definitions).toBe(store.initial.definitions)
    })

    it('refuses an ID that no asset has', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: A4 }))
      expect(error.problems).toEqual([{ message: `No asset has the ID "${A4}"`, path: ['payload', 'asset'] }])
    })

    it('refuses a payload with no string asset', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: 7 }))
      expect(error.problems).toEqual([{ message: 'The payload has no string "asset" key', path: ['payload', 'asset'] }])
    })

    const user = (asset: string) => ({
      id: ENT2,
      enabled: true,
      components: [{ id: CP, type: PIC, enabled: true, fields: { [USE]: asset } }],
    })

    it('refuses an asset that an entity uses and names the entity, the field, and the ID', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)], [appBar, user(A1)]))
      const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: A1 }))
      expect(error.problems).toEqual([
        {
          message: `Entity ${ENT2} has the field "image" of "Picture", which refers to the asset "${A1}", and no asset has that ID`,
          path: ['entities', 1, 'components', 0, 'fields', USE],
        },
      ])
    })

    it('refuses an asset that a different asset uses', () => {
      const sheet = { id: A2, enabled: true, components: [{ id: CQ, type: PIC, enabled: true, fields: { [USE]: A1 } }] }
      const store = startWith(withAssets([assetOf(A1, CA1), sheet]))
      const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: A1 }))
      expect(error.problems).toEqual([
        {
          message: `Asset ${A2} has the field "image" of "Picture", which refers to the asset "${A1}", and no asset has that ID`,
          path: ['assets', 0, 'components', 0, 'fields', USE],
        },
      ])
    })

    it('removes an asset whose own field names it', () => {
      const self = {
        id: A1,
        enabled: true,
        components: [image(CA1), { id: CQ, type: PIC, enabled: true, fields: { [USE]: A1 } }],
      }
      const store = startWith(withAssets([self]))
      expect(send(store, store.initial, 'store/remove-asset', { asset: A1 }).assets).toEqual([])
    })

    it('removes an asset after the clear of its use', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)], [appBar, user(A1)]))
      const cleared = send(store, store.initial, 'store/clear-field', { component: CP, field: USE })
      expect(send(store, cleared, 'store/remove-asset', { asset: A1 }).assets).toEqual([])
    })
  })

  describe('set-asset-enabled', () => {
    it('disables an asset and keeps the flags of its components', () => {
      const store = startWith(withAssets([assetOf(A1, CA1), assetOf(A2, CA2)]))
      const next = send(store, store.initial, 'store/set-asset-enabled', { asset: A1, enabled: false })
      expect(next.assets[0]?.enabled).toBe(false)
      expect(next.assets[0]?.components.map((component) => component.enabled)).toEqual([true])
      expect(next.assets[0]?.components[0]).toBe(store.initial.assets[0]?.components[0])
      expect(next.assets[1]).toBe(store.initial.assets[1])
      expect(next.entities).toBe(store.initial.entities)
      expect(frozenDeep(next)).toBe(true)
    })

    it('gives the same part for the value that the asset has', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      expect(send(store, store.initial, 'store/set-asset-enabled', { asset: A1, enabled: true })).toBe(store.initial)
    })

    it('refuses an ID that no asset has', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/set-asset-enabled', { asset: A4, enabled: true }))
      expect(error.problems).toEqual([{ message: `No asset has the ID "${A4}"`, path: ['payload', 'asset'] }])
    })

    it('refuses a value that is not a boolean', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() =>
        send(store, store.initial, 'store/set-asset-enabled', { asset: A1, enabled: 'false' }),
      )
      expect(error.problems).toEqual([
        { message: 'The payload has no boolean "enabled" key', path: ['payload', 'enabled'] },
      ])
    })

    it('refuses a payload with no string asset', () => {
      const store = startWith(withAssets([assetOf(A1, CA1)]))
      const error = refusal(() => send(store, store.initial, 'store/set-asset-enabled', { enabled: true }))
      expect(error.problems).toEqual([{ message: 'The payload has no string "asset" key', path: ['payload', 'asset'] }])
    })
  })

  describe('storeInputs', () => {
    it('makes the inputs of the assets', () => {
      const inputs = storeInputs('product')
      const asset = { id: A1, components: [] }
      expect(inputs.addAsset(asset)).toEqual({ type: 'product/add-asset', payload: { asset } })
      expect(inputs.addAsset(asset).payload).not.toHaveProperty('index')
      expect(inputs.addAsset(asset, 0)).toEqual({ type: 'product/add-asset', payload: { asset, index: 0 } })
      expect(inputs.removeAsset(A1)).toEqual({ type: 'product/remove-asset', payload: { asset: A1 } })
      expect(inputs.setAssetEnabled({ asset: A1, enabled: false })).toEqual({
        type: 'product/set-asset-enabled',
        payload: { asset: A1, enabled: false },
      })
    })
  })

  describe('createStore', () => {
    it('lists the three input types of the assets after the nine others', () => {
      expect(createStore().inputs.slice(9, 12)).toEqual([
        'store/add-asset',
        'store/remove-asset',
        'store/set-asset-enabled',
      ])
    })
  })

  describe('the inputs of a component of an asset', () => {
    const LST = 'ct_aaaaaaaa-1111-4222-8333-444444444444'
    const CARDS = 'fld_cccccccc-1111-4222-8333-444444444444'
    const CL = 'c_4c3b2a1f-0e9d-4c8b-9a7f-6e5d4c3b2a1f'
    const user = (asset: string) => ({
      id: ENT2,
      enabled: true,
      components: [{ id: CP, type: PIC, enabled: true, fields: { [USE]: asset } }],
    })
    const modelOf = (): Model => {
      const base = withAssets(
        [
          assetOf(A1, CA1),
          assetOf(A2, CA2, H2),
          { id: A3, enabled: true, components: [{ id: CL, type: LST, enabled: true, fields: {} }] },
        ],
        [appBar, user(A1)],
      )
      return {
        ...base,
        definitions: [
          ...base.definitions,
          { id: LST, label: 'Cards', fields: [{ id: CARDS, label: 'cards', type: 'reference-list' }] },
        ],
      }
    }

    it('sets a new hash and keeps each entity and the other assets', () => {
      const store = startWith(modelOf())
      const next = send(store, store.initial, 'store/set-field', { component: CA1, field: BYTES, value: H2 })
      expect(next.assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
      expect(store.initial.assets[0]?.components[0]?.fields[BYTES]).toBe(H1)
      expect(next.entities).toBe(store.initial.entities)
      expect(next.assets[1]).toBe(store.initial.assets[1])
      expect(next.assets[2]).toBe(store.initial.assets[2])
      expect(frozenDeep(next)).toBe(true)
    })

    it('gives the same part for the hash that the field has', () => {
      const store = startWith(modelOf())
      expect(send(store, store.initial, 'store/set-field', { component: CA1, field: BYTES, value: H1 })).toBe(
        store.initial,
      )
    })

    it('refuses a hash that is not correct', () => {
      const store = startWith(modelOf())
      const error = refusal(() =>
        send(store, store.initial, 'store/set-field', { component: CA1, field: BYTES, value: 'x' }),
      )
      expect(error.problems.map((problem) => problem.path)).toEqual([['assets', 0, 'components', 0, 'fields', BYTES]])
    })

    it('sets the use of a different asset in an entity', () => {
      const store = startWith(modelOf())
      const next = send(store, store.initial, 'store/set-field', { component: CP, field: USE, value: A2 })
      expect(next.entities[1]?.components[0]?.fields[USE]).toBe(A2)
      expect(next.entities[0]).toBe(store.initial.entities[0])
      expect(next.assets).toBe(store.initial.assets)
    })

    it('refuses an asset that does not have the required component type', () => {
      const store = startWith(modelOf())
      const error = refusal(() =>
        send(store, store.initial, 'store/set-field', { component: CP, field: USE, value: A3 }),
      )
      expect(error.problems).toEqual([
        {
          message: `Entity ${ENT2} has the field "image" of "Picture", which refers to the asset "${A3}", which has no component of the type "Image"`,
          path: ['entities', 1, 'components', 0, 'fields', USE],
        },
      ])
    })

    it('clears a hash and keeps the component', () => {
      const store = startWith(modelOf())
      const next = send(store, store.initial, 'store/clear-field', { component: CA1, field: BYTES })
      expect(next.assets[0]?.components).toHaveLength(1)
      expect(next.assets[0]?.components[0]?.fields).toEqual({})
      expect(next.assets[1]).toBe(store.initial.assets[1])
      expect(next.entities).toBe(store.initial.entities)
    })

    it('disables a component of an asset and keeps the flag of the asset', () => {
      const store = startWith(modelOf())
      const next = send(store, store.initial, 'store/set-component-enabled', { component: CA1, enabled: false })
      expect(next.assets[0]?.components[0]?.enabled).toBe(false)
      expect(next.assets[0]?.enabled).toBe(true)
      expect(next.assets[1]).toBe(store.initial.assets[1])
      expect(next.entities).toBe(store.initial.entities)
    })

    it('gives the same part for the flag that the component has', () => {
      const store = startWith(modelOf())
      expect(send(store, store.initial, 'store/set-component-enabled', { component: CA1, enabled: true })).toBe(
        store.initial,
      )
    })

    it('adds a reference to the list of a component of an asset', () => {
      const store = startWith(modelOf())
      const added = send(store, store.initial, 'store/add-reference', { component: CL, field: CARDS, reference: ENT })
      expect(added.assets[2]?.components[0]?.fields[CARDS]).toEqual([ENT])
      const removed = send(store, added, 'store/remove-reference', { component: CL, field: CARDS, reference: ENT })
      expect(removed.assets[2]?.components[0]?.fields[CARDS]).toEqual([])
      expect(added.entities).toBe(store.initial.entities)
    })

    it('refuses a reference to an entity that does not exist', () => {
      const store = startWith(modelOf())
      const error = refusal(() =>
        send(store, store.initial, 'store/add-reference', { component: CL, field: CARDS, reference: MISSING }),
      )
      expect(error.problems).toEqual([{ message: `No entity has the ID "${MISSING}"`, path: ['payload', 'reference'] }])
    })

    it('refuses a component that no entity and no asset has', () => {
      const store = startWith(modelOf())
      const error = refusal(() =>
        send(store, store.initial, 'store/set-component-enabled', { component: MISSING_C, enabled: false }),
      )
      expect(error.problems).toEqual([
        { message: `No component has the ID "${MISSING_C}"`, path: ['payload', 'component'] },
      ])
    })

    it('keeps the second asset and each entity after set-field on the first asset', () => {
      const store = startWith(modelOf())
      const next = send(store, store.initial, 'store/set-field', { component: CA1, field: BYTES, value: H2 })
      expect(next.assets[1]).toBe(store.initial.assets[1])
      expect(next.entities[0]).toBe(store.initial.entities[0])
      expect(next.entities[1]).toBe(store.initial.entities[1])
    })
  })
})

describe('the inputs of the component types, fields, and components', () => {
  const COLOR = 'ct_10000000-0000-4000-8000-000000000001'
  const COUNTER = 'ct_10000000-0000-4000-8000-000000000002'
  const FLICKER = 'ct_10000000-0000-4000-8000-000000000003'
  const IMAGE = 'ct_10000000-0000-4000-8000-000000000004'
  const PICTURE = 'ct_10000000-0000-4000-8000-000000000005'
  const F_COLOR = 'fld_10000000-0000-4000-8000-000000000001'
  const F_COUNT = 'fld_10000000-0000-4000-8000-000000000002'
  const F_RATE = 'fld_10000000-0000-4000-8000-000000000003'
  const F_ON = 'fld_10000000-0000-4000-8000-000000000004'
  const F_ALPHA = 'fld_10000000-0000-4000-8000-000000000005'
  const F_BYTES = 'fld_10000000-0000-4000-8000-000000000006'
  const F_USE = 'fld_10000000-0000-4000-8000-000000000007'
  const F_PICTURE = 'fld_10000000-0000-4000-8000-000000000008'
  const E1 = 'e_10000000-0000-4000-8000-000000000001'
  const E2 = 'e_10000000-0000-4000-8000-000000000002'
  const A1 = 'a_10000000-0000-4000-8000-000000000001'
  const K_COLOR = 'c_10000000-0000-4000-8000-000000000001'
  const K_COUNT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  const K_OTHER = 'c_10000000-0000-4000-8000-000000000003'
  const K_NEW = 'c_10000000-0000-4000-8000-000000000004'
  const K_IMAGE = 'c_10000000-0000-4000-8000-000000000005'
  const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

  const colorType = () => ({
    id: COLOR,
    label: 'Color',
    fields: [{ id: F_COLOR, label: 'color', type: 'string' as const }],
  })
  const counterType = () => ({
    id: COUNTER,
    label: 'Counter',
    fields: [{ id: F_COUNT, label: 'count', type: 'number' as const }],
  })
  const imageType = () => ({
    id: IMAGE,
    label: 'Image',
    fields: [{ id: F_BYTES, label: 'bytes', type: 'bytes' as const, accept: ['image/*'] }],
  })
  const pictureType = () => ({
    id: PICTURE,
    label: 'Picture',
    fields: [{ id: F_USE, label: 'image', type: 'asset' as const, requires: IMAGE }],
  })
  const imageAsset = () => ({
    id: A1,
    enabled: true,
    components: [{ id: K_IMAGE, type: IMAGE, enabled: true, fields: { [F_BYTES]: HASH } }],
  })

  /**
   * The sample entity has a Color and a Counter. A second entity has a Counter.
   */
  const sample = (): Model => ({
    definitions: [colorType(), counterType()],
    entities: [
      {
        id: E1,
        enabled: true,
        components: [
          { id: K_COLOR, type: COLOR, enabled: true, fields: { [F_COLOR]: '#1d4ed8' } },
          { id: K_COUNT, type: COUNTER, enabled: true, fields: { [F_COUNT]: 3 } },
        ],
      },
      {
        id: E2,
        enabled: true,
        components: [{ id: K_OTHER, type: COUNTER, enabled: true, fields: { [F_COUNT]: 7 } }],
      },
    ],
    assets: [],
  })

  const start = (model: Model) => {
    const store = createStore({ model })
    return { store, part: store.initial }
  }

  const problemsOf = (run: () => unknown) => refusal(run).problems

  describe('add-component-type', () => {
    const flicker = () => ({
      id: FLICKER,
      label: 'Flicker',
      fields: [
        { id: F_RATE, label: 'rate', type: 'number' as const },
        { id: F_ON, label: 'on', type: 'boolean' as const },
      ],
    })

    it('adds a component type with two fields at the end and keeps the entities and the assets', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component-type', { componentType: flicker() })
      expect(next.definitions.map((definition) => definition.label)).toEqual(['Color', 'Counter', 'Flicker'])
      expect(next.definitions[2]?.fields.map((field) => field.label)).toEqual(['rate', 'on'])
      expect(next.entities).toBe(part.entities)
      expect(next.assets).toBe(part.assets)
      expect(frozenDeep(next)).toBe(true)
    })

    it('adds a component type at index 0', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component-type', { componentType: flicker(), index: 0 })
      expect(next.definitions.map((definition) => definition.label)).toEqual(['Flicker', 'Color', 'Counter'])
    })

    it('refuses an ID that a component type has', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-component-type', { componentType: { ...flicker(), id: COLOR } }),
      )
      expect(problems.length).toBeGreaterThan(0)
      expect(problems[0]?.message).toContain(COLOR)
    })

    it('refuses a position that is not correct', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-component-type', { componentType: flicker(), index: 3 })),
      ).toEqual([{ message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] }])
    })

    it('refuses a payload with no componentType object', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/add-component-type', {}))).toEqual([
        { message: 'The payload has no "componentType" object', path: ['payload', 'componentType'] },
      ])
    })

    it.each([
      ['null', null],
      ['a string', 'text'],
      ['an array', []],
    ])('refuses a componentType that is %s', (_name, componentType) => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/add-component-type', { componentType }))).toEqual([
        { message: 'The payload has no "componentType" object', path: ['payload', 'componentType'] },
      ])
    })

    it('refuses an index that is null', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-component-type', { componentType: flicker(), index: null })),
      ).toEqual([{ message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] }])
    })

    it('holds the checked component type, with no key that is not in the form', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component-type', { componentType: { ...flicker(), extra: 1 } })
      expect(next.definitions[2]).toEqual(flicker())
    })

    it('refuses a bytes field with no accept', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-component-type', {
          componentType: { id: FLICKER, label: 'Flicker', fields: [{ id: F_BYTES, label: 'data', type: 'bytes' }] },
        }),
      )
      expect(problems[0]?.message).toContain('accept')
    })
  })

  describe('remove-component-type', () => {
    const withFlicker = (): Model => ({
      ...sample(),
      definitions: [...sample().definitions, { id: FLICKER, label: 'Flicker', fields: [] }],
    })

    it('removes a component type that no component has and keeps the entities and the assets', () => {
      const { store, part } = start(withFlicker())
      const next = send(store, part, 'store/remove-component-type', { componentType: FLICKER })
      expect(next.definitions.map((definition) => definition.id)).toEqual([COLOR, COUNTER])
      expect(next.entities).toBe(part.entities)
      expect(next.assets).toBe(part.assets)
    })

    it('refuses a component type that a component has, with one problem for each component', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: COLOR }))).toEqual([
        {
          message: `The component type "Color" cannot be removed, because the component "${K_COLOR}" has that type`,
          path: ['payload', 'componentType'],
        },
      ])
      expect(problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: COUNTER }))).toEqual([
        {
          message: `The component type "Counter" cannot be removed, because the component "${K_COUNT}" has that type`,
          path: ['payload', 'componentType'],
        },
        {
          message: `The component type "Counter" cannot be removed, because the component "${K_OTHER}" has that type`,
          path: ['payload', 'componentType'],
        },
      ])
    })

    it('refuses an ID that no component type has', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: FLICKER }))).toEqual([
        { message: `No component type has the ID "${FLICKER}"`, path: ['payload', 'componentType'] },
      ])
    })

    it('refuses a component type that a field requires', () => {
      const model: Model = { definitions: [imageType(), pictureType()], entities: [], assets: [] }
      const { store, part } = start(model)
      const problems = problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: IMAGE }))
      expect(problems).toEqual([
        {
          message: `Field "image" of Component type "Picture" requires the component type "${IMAGE}", which is not defined`,
          path: ['definitions', 0, 'fields', 0, 'requires'],
        },
      ])
    })

    it('refuses a component type that only an asset has', () => {
      const { store, part } = start({ definitions: [imageType()], entities: [], assets: [imageAsset()] })
      expect(problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: IMAGE }))).toEqual([
        {
          message: `The component type "Image" cannot be removed, because the component "${K_IMAGE}" has that type`,
          path: ['payload', 'componentType'],
        },
      ])
    })

    it('refuses a component type that an entity and an asset have, the entity first', () => {
      const K_ASSET_COLOR = 'c_10000000-0000-4000-8000-000000000006'
      const model: Model = {
        ...sample(),
        assets: [
          {
            id: A1,
            enabled: true,
            components: [{ id: K_ASSET_COLOR, type: COLOR, enabled: true, fields: { [F_COLOR]: '#000000' } }],
          },
        ],
      }
      const { store, part } = start(model)
      expect(problemsOf(() => send(store, part, 'store/remove-component-type', { componentType: COLOR }))).toEqual([
        {
          message: `The component type "Color" cannot be removed, because the component "${K_COLOR}" has that type`,
          path: ['payload', 'componentType'],
        },
        {
          message: `The component type "Color" cannot be removed, because the component "${K_ASSET_COLOR}" has that type`,
          path: ['payload', 'componentType'],
        },
      ])
    })
  })

  describe('add-field', () => {
    const alpha = () => ({ id: F_ALPHA, label: 'alpha', type: 'number' as const })

    it('adds a field at the end and sets no value', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-field', { componentType: COLOR, field: alpha() })
      expect(next.definitions[0]?.fields.map((field) => field.id)).toEqual([F_COLOR, F_ALPHA])
      expect(next.definitions[1]).toBe(part.definitions[1])
      expect(next.entities).toBe(part.entities)
      expect(next.entities[0]?.components[0]?.fields).toEqual({ [F_COLOR]: '#1d4ed8' })
      expect(next.assets).toBe(part.assets)
    })

    it('adds a field at index 0', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-field', { componentType: COLOR, field: alpha(), index: 0 })
      expect(next.definitions[0]?.fields.map((field) => field.id)).toEqual([F_ALPHA, F_COLOR])
    })

    it('refuses a position that is not correct', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-field', { componentType: COLOR, field: alpha(), index: 2 })),
      ).toEqual([{ message: 'The index is not an integer from 0 to 1', path: ['payload', 'index'] }])
    })

    it.each([
      ['null', null],
      ['a string', 'text'],
      ['an array', []],
    ])('refuses a field that is %s', (_name, field) => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/add-field', { componentType: COLOR, field }))).toEqual([
        { message: 'The payload has no "field" object', path: ['payload', 'field'] },
      ])
    })

    it('adds a field to the second component type and keeps the first', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-field', { componentType: COUNTER, field: alpha() })
      expect(next.definitions[1]?.fields.map((field) => field.id)).toEqual([F_COUNT, F_ALPHA])
      expect(next.definitions[0]).toBe(part.definitions[0])
    })

    it('holds the checked field, with no key that is not in the form', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-field', { componentType: COLOR, field: { ...alpha(), extra: 1 } })
      expect(next.definitions[0]?.fields[1]).toEqual(alpha())
    })

    it('refuses an index that is null', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-field', { componentType: COLOR, field: alpha(), index: null })),
      ).toEqual([{ message: 'The index is not an integer from 0 to 1', path: ['payload', 'index'] }])
    })

    it('refuses a field ID that the type has', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-field', { componentType: COLOR, field: { ...alpha(), id: F_COLOR } }),
      )
      expect(problems[0]?.message).toContain(F_COLOR)
    })

    it('refuses a component type that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-field', { componentType: FLICKER, field: alpha() })),
      ).toEqual([{ message: `No component type has the ID "${FLICKER}"`, path: ['payload', 'componentType'] }])
    })

    it('adds a bytes field with accept', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-field', {
        componentType: COLOR,
        field: { id: F_PICTURE, label: 'picture', type: 'bytes', accept: ['image/*'] },
      })
      expect(next.definitions[0]?.fields[1]).toEqual({
        id: F_PICTURE,
        label: 'picture',
        type: 'bytes',
        accept: ['image/*'],
      })
    })

    it('refuses a bytes field with no accept', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-field', {
          componentType: COLOR,
          field: { id: F_PICTURE, label: 'picture', type: 'bytes' },
        }),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.message).toContain('`accept`')
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 1, 'accept'])
    })
  })

  describe('remove-field', () => {
    it('removes the field and its values and keeps the other components', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/remove-field', { componentType: COLOR, field: F_COLOR })
      expect(next.definitions[0]?.fields).toEqual([])
      expect(next.definitions[1]).toBe(part.definitions[1])
      expect(next.entities[0]?.components[0]?.fields).toEqual({})
      expect(next.entities[0]?.components[1]).toBe(part.entities[0]?.components[1])
      expect(next.entities[1]).toBe(part.entities[1])
      expect(next.assets).toBe(part.assets)
      expect(frozenDeep(next)).toBe(true)
    })

    it('removes the values from each component of the type', () => {
      const { store, part } = start(sameType())
      const next = send(store, part, 'store/remove-field', { componentType: CT, field: FLD })
      expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{}, {}])
    })

    it('keeps the value of a component of another type with the same field ID', () => {
      const model: Model = {
        assets: [],
        definitions: [
          { id: CT, label: 'Color', fields: [{ id: FLD, label: 'color', type: 'string' }] },
          { id: CT2, label: 'Tint', fields: [{ id: FLD, label: 'tint', type: 'string' }] },
        ],
        entities: [
          {
            id: ENT,
            enabled: true,
            components: [
              { id: C1, type: CT, enabled: true, fields: { [FLD]: 'a' } },
              { id: C2, type: CT2, enabled: true, fields: { [FLD]: 'b' } },
            ],
          },
        ],
      }
      const { store, part } = start(model)
      const next = send(store, part, 'store/remove-field', { componentType: CT, field: FLD })
      expect(next.entities[0]?.components.map((component) => component.fields)).toEqual([{}, { [FLD]: 'b' }])
    })

    it('removes a field that has no value', () => {
      const { store, part } = start(sample())
      const added = send(store, part, 'store/add-field', {
        componentType: COLOR,
        field: { id: F_ALPHA, label: 'alpha', type: 'number' },
      })
      const next = send(store, added, 'store/remove-field', { componentType: COLOR, field: F_ALPHA })
      expect(next.definitions[0]?.fields.map((field) => field.id)).toEqual([F_COLOR])
      expect(next.entities).toBe(added.entities)
    })

    it('refuses a field that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/remove-field', { componentType: COLOR, field: F_ALPHA })),
      ).toEqual([
        { message: `The component type "Color" has no field with the ID "${F_ALPHA}"`, path: ['payload', 'field'] },
      ])
    })

    it('refuses a component type that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/remove-field', { componentType: FLICKER, field: F_ALPHA })),
      ).toEqual([{ message: `No component type has the ID "${FLICKER}"`, path: ['payload', 'componentType'] }])
    })

    it('removes the value from a component of an asset and keeps the other owners', () => {
      const other = { id: 'a_10000000-0000-4000-8000-000000000002', enabled: true, components: [] }
      const { store, part } = start({
        definitions: [imageType()],
        entities: [{ id: E1, enabled: true, components: [] }],
        assets: [imageAsset(), other],
      })
      const next = send(store, part, 'store/remove-field', { componentType: IMAGE, field: F_BYTES })
      expect(next.definitions[0]?.fields).toEqual([])
      expect(next.assets[0]?.components[0]?.fields).toEqual({})
      expect(next.assets[1]).toBe(part.assets[1])
      expect(next.entities).toBe(part.entities)
      expect(frozenDeep(next)).toBe(true)
    })

    it('keeps the list of the assets when no asset has a value of the field', () => {
      const { store, part } = start({
        definitions: [imageType()],
        entities: [],
        assets: [{ id: A1, enabled: true, components: [{ id: K_IMAGE, type: IMAGE, enabled: true, fields: {} }] }],
      })
      const next = send(store, part, 'store/remove-field', { componentType: IMAGE, field: F_BYTES })
      expect(next.assets).toBe(part.assets)
    })
  })

  describe('add-component', () => {
    const newColor = () => ({ id: K_NEW, type: COLOR, fields: { [F_COLOR]: '#b91c1c' } })

    it('adds a second component of one type at the end with enabled true', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component', { entity: E1, component: newColor() })
      expect(next.entities[0]?.components.map((component) => component.id)).toEqual([K_COLOR, K_COUNT, K_NEW])
      expect(next.entities[0]?.components[2]).toEqual({ ...newColor(), enabled: true })
      expect(next.entities[1]).toBe(part.entities[1])
      expect(next.assets).toBe(part.assets)
      expect(next.definitions).toBe(part.definitions)
      expect(frozenDeep(next)).toBe(true)
    })

    it('keeps enabled false', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component', {
        entity: E1,
        component: { ...newColor(), enabled: false },
      })
      expect(next.entities[0]?.components[2]?.enabled).toBe(false)
    })

    it('adds a component at index 0', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/add-component', { entity: E1, component: newColor(), index: 0 })
      expect(next.entities[0]?.components.map((component) => component.id)).toEqual([K_NEW, K_COLOR, K_COUNT])
    })

    it('refuses an index that is not correct', () => {
      const { store, part } = start(sample())
      const refused = [{ message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] }]
      expect(
        problemsOf(() => send(store, part, 'store/add-component', { entity: E1, component: newColor(), index: 3 })),
      ).toEqual(refused)
      expect(
        problemsOf(() => send(store, part, 'store/add-component', { entity: E1, component: newColor(), index: -1 })),
      ).toEqual(refused)
    })

    it('refuses an index that is null', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-component', { entity: E1, component: newColor(), index: null })),
      ).toEqual([{ message: 'The index is not an integer from 0 to 2', path: ['payload', 'index'] }])
    })

    it('refuses a component ID that a component has', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() =>
          send(store, part, 'store/add-component', { entity: E1, component: { ...newColor(), id: K_COUNT } }),
        ),
      ).toEqual([{ message: `A component has the ID "${K_COUNT}"`, path: ['payload', 'component', 'id'] }])
    })

    it('refuses a component ID that a component of an asset has', () => {
      const model: Model = {
        definitions: [imageType(), colorType()],
        entities: [{ id: E1, enabled: true, components: [] }],
        assets: [imageAsset()],
      }
      const { store, part } = start(model)
      expect(
        problemsOf(() =>
          send(store, part, 'store/add-component', { entity: E1, component: { ...newColor(), id: K_IMAGE } }),
        ),
      ).toEqual([{ message: `A component has the ID "${K_IMAGE}"`, path: ['payload', 'component', 'id'] }])
    })

    it('refuses an entity that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/add-component', { entity: MISSING, component: newColor() })),
      ).toEqual([{ message: `No entity has the ID "${MISSING}"`, path: ['payload', 'entity'] }])
    })

    it('refuses a component type that is not defined', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-component', { entity: E1, component: { ...newColor(), type: FLICKER } }),
      )
      expect(problems[0]?.message).toContain(FLICKER)
    })

    it('refuses a payload with no component object', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/add-component', { entity: E1 }))).toEqual([
        { message: 'The payload has no "component" object', path: ['payload', 'component'] },
      ])
    })

    describe('with an asset', () => {
      const K_PIVOT = 'c_10000000-0000-4000-8000-000000000007'
      const withAsset = (): Model => ({
        definitions: [imageType(), colorType()],
        entities: [{ id: E1, enabled: true, components: [] }],
        assets: [imageAsset(), { id: 'a_10000000-0000-4000-8000-000000000002', enabled: true, components: [] }],
      })
      const newImage = () => ({ id: K_NEW, type: IMAGE, fields: {} })

      it('adds a second component at the end with enabled true', () => {
        const { store, part } = start(withAsset())
        const next = send(store, part, 'store/add-component', { asset: A1, component: newImage() })
        expect(next.assets[0]?.components.map((component) => component.id)).toEqual([K_IMAGE, K_NEW])
        expect(next.assets[0]?.components[1]).toEqual({ ...newImage(), enabled: true })
        expect(next.assets[1]).toBe(part.assets[1])
        expect(next.entities).toBe(part.entities)
        expect(next.definitions).toBe(part.definitions)
        expect(frozenDeep(next)).toBe(true)
      })

      it('adds a component at index 0', () => {
        const { store, part } = start(withAsset())
        const next = send(store, part, 'store/add-component', { asset: A1, component: newImage(), index: 0 })
        expect(next.assets[0]?.components.map((component) => component.id)).toEqual([K_NEW, K_IMAGE])
      })

      it('refuses an index that is not correct', () => {
        const { store, part } = start(withAsset())
        expect(
          problemsOf(() => send(store, part, 'store/add-component', { asset: A1, component: newImage(), index: 2 })),
        ).toEqual([{ message: 'The index is not an integer from 0 to 1', path: ['payload', 'index'] }])
      })

      it('refuses an asset that does not exist', () => {
        const { store, part } = start(withAsset())
        expect(
          problemsOf(() => send(store, part, 'store/add-component', { asset: MISSING, component: newImage() })),
        ).toEqual([{ message: `No asset has the ID "${MISSING}"`, path: ['payload', 'asset'] }])
      })

      it('refuses an asset that is not a string', () => {
        const { store, part } = start(withAsset())
        expect(problemsOf(() => send(store, part, 'store/add-component', { asset: 5, component: newImage() }))).toEqual(
          [{ message: 'The payload has no string "asset" key', path: ['payload', 'asset'] }],
        )
      })

      it('refuses the keys entity and asset together', () => {
        const { store, part } = start(withAsset())
        const refused = [
          {
            message: 'The payload has the keys "entity" and "asset", and only one of them is allowed',
            path: ['payload'],
          },
        ]
        expect(
          problemsOf(() => send(store, part, 'store/add-component', { entity: E1, asset: A1, component: newImage() })),
        ).toEqual(refused)
        expect(
          problemsOf(() => send(store, part, 'store/add-component', { entity: E1, asset: 5, component: newImage() })),
        ).toEqual(refused)
      })

      it('refuses a component ID that a component of an entity has', () => {
        const { store, part } = start({
          ...withAsset(),
          entities: [{ id: E1, enabled: true, components: [{ id: K_PIVOT, type: COLOR, enabled: true, fields: {} }] }],
        })
        expect(
          problemsOf(() =>
            send(store, part, 'store/add-component', { asset: A1, component: { ...newImage(), id: K_PIVOT } }),
          ),
        ).toEqual([{ message: `A component has the ID "${K_PIVOT}"`, path: ['payload', 'component', 'id'] }])
      })

      it('refuses a component type that is not defined', () => {
        const { store, part } = start(withAsset())
        const problems = problemsOf(() =>
          send(store, part, 'store/add-component', { asset: A1, component: { ...newImage(), type: FLICKER } }),
        )
        expect(problems[0]?.message).toContain(FLICKER)
      })
    })
  })

  describe('remove-component', () => {
    it('removes the component and keeps the order of the others', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/remove-component', { component: K_COUNT })
      expect(next.entities[0]?.components.map((component) => component.id)).toEqual([K_COLOR])
      expect(next.entities[0]?.components[0]).toBe(part.entities[0]?.components[0])
      expect(next.entities[1]).toBe(part.entities[1])
      expect(next.assets).toBe(part.assets)
      expect(next.definitions).toBe(part.definitions)
    })

    it('refuses a component that does not exist', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/remove-component', { component: MISSING_C }))).toEqual([
        { message: `No component has the ID "${MISSING_C}"`, path: ['payload', 'component'] },
      ])
    })

    it('freezes the part', () => {
      const { store, part } = start(sample())
      expect(frozenDeep(send(store, part, 'store/remove-component', { component: K_COUNT }))).toBe(true)
    })

    describe('with an asset', () => {
      const K_PIVOT = 'c_10000000-0000-4000-8000-000000000007'
      const twoComponents = (): Model => ({
        definitions: [imageType(), colorType()],
        entities: [{ id: E1, enabled: true, components: [] }],
        assets: [
          {
            id: A1,
            enabled: true,
            components: [
              { id: K_IMAGE, type: IMAGE, enabled: true, fields: { [F_BYTES]: HASH } },
              { id: K_PIVOT, type: COLOR, enabled: true, fields: {} },
            ],
          },
          { id: 'a_10000000-0000-4000-8000-000000000002', enabled: true, components: [] },
        ],
      })

      it('removes a component of an asset and keeps the other owners', () => {
        const { store, part } = start(twoComponents())
        const next = send(store, part, 'store/remove-component', { component: K_IMAGE })
        expect(next.assets[0]?.components.map((component) => component.id)).toEqual([K_PIVOT])
        expect(next.assets[0]?.components[0]).toBe(part.assets[0]?.components[1])
        expect(next.assets[1]).toBe(part.assets[1])
        expect(next.entities).toBe(part.entities)
        expect(frozenDeep(next)).toBe(true)
      })

      it('refuses a component that a use requires', () => {
        const model: Model = {
          definitions: [imageType(), pictureType()],
          entities: [
            {
              id: E1,
              enabled: true,
              components: [{ id: K_COLOR, type: PICTURE, enabled: true, fields: { [F_USE]: A1 } }],
            },
          ],
          assets: [imageAsset()],
        }
        const { store, part } = start(model)
        expect(problemsOf(() => send(store, part, 'store/remove-component', { component: K_IMAGE }))).toEqual([
          {
            message: `Entity ${E1} has the field "image" of "Picture", which refers to the asset "${A1}", which has no component of the type "Image"`,
            path: ['entities', 0, 'components', 0, 'fields', F_USE],
          },
        ])
      })
    })
  })

  describe('replace-definitions', () => {
    const SPEED = 'ct_10000000-0000-4000-8000-0000000000aa'
    const F_STEP = 'fld_10000000-0000-4000-8000-0000000000bb'
    const replace = (store: ReturnType<typeof createStore>, part: Model, definitions: unknown) =>
      send(store, part, 'store/replace-definitions', { definitions })

    it('keeps each value and each owner with a new label', () => {
      const { store, part } = start(sample())
      const next = replace(store, part, [{ ...counterType(), label: 'Ticks' }, colorType()])
      expect(next.definitions.map((definition) => definition.label)).toEqual(['Ticks', 'Color'])
      expect(next.entities).toBe(part.entities)
      expect(next.assets).toBe(part.assets)
      expect(next.entities[0]?.components[1]?.fields[F_COUNT]).toBe(3)
      expect(frozenDeep(next)).toBe(true)
    })

    it('adds a field and a type and keeps the entities', () => {
      const { store, part } = start(sample())
      const counter = {
        ...counterType(),
        fields: [...counterType().fields, { id: F_STEP, label: 'step', type: 'number' as const }],
      }
      const next = replace(store, part, [colorType(), counter, { id: SPEED, label: 'Speed', fields: [] }])
      expect(next.definitions[1]?.fields.map((field) => field.label)).toEqual(['count', 'step'])
      expect(next.definitions[2]?.label).toBe('Speed')
      expect(next.entities).toBe(part.entities)
      expect(next.entities[0]?.components[1]?.fields).toEqual({ [F_COUNT]: 3 })
    })

    it('keeps the values when a field becomes smooth', () => {
      const { store, part } = start(sample())
      const smooth = { ...counterType(), fields: [{ ...counterType().fields[0], smooth: true }] }
      const next = replace(store, part, [colorType(), smooth])
      expect(next.definitions[1]?.fields[0]).toEqual({ id: F_COUNT, label: 'count', type: 'number', smooth: true })
      expect(next.entities[0]?.components[1]?.fields[F_COUNT]).toBe(3)
      expect(next.entities).toBe(part.entities)
    })

    it('keeps the values when a field stops being smooth', () => {
      const smooth = { ...counterType(), fields: [{ ...counterType().fields[0], smooth: true }] }
      const model = { ...sample(), definitions: [colorType(), smooth] }
      const { store, part } = start(model)
      const next = replace(store, part, [colorType(), counterType()])
      expect(next.definitions[1]?.fields[0]).toEqual({ id: F_COUNT, label: 'count', type: 'number' })
      expect(next.entities[0]?.components[1]?.fields[F_COUNT]).toBe(3)
    })

    it('refuses add-field with smooth on a string field', () => {
      const { store, part } = start(sample())
      const problems = problemsOf(() =>
        send(store, part, 'store/add-field', {
          componentType: COLOR,
          field: { id: F_ALPHA, label: 'alpha', type: 'string', smooth: true },
        }),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.message).toContain('`smooth`')
      expect(problems[0]?.message).toContain('"number"')
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 1, 'smooth'])
    })

    it('returns the same part for equal definitions', () => {
      const { store, part } = start(sample())
      expect(replace(store, part, sample().definitions)).toBe(part)
    })

    it('removes the value of a removed field and keeps the other component', () => {
      const { store, part } = start(sample())
      const next = replace(store, part, [{ ...colorType(), fields: [] }, counterType()])
      expect(next.entities[0]?.components[0]?.fields).toEqual({})
      expect(next.entities[0]?.components[1]).toBe(part.entities[0]?.components[1])
      expect(next.entities[1]).toBe(part.entities[1])
    })

    it('removes the value of a field with a new type', () => {
      const { store, part } = start(sample())
      const counter = { ...counterType(), fields: [{ id: F_COUNT, label: 'count', type: 'string' as const }] }
      const next = replace(store, part, [colorType(), counter])
      expect(next.entities[0]?.components[1]?.fields).toEqual({})
      expect(next.entities[1]?.components[0]?.fields).toEqual({})
      expect(next.entities[0]?.components[0]).toBe(part.entities[0]?.components[0])
    })

    it('removes the value of a field with a new accept list in an asset', () => {
      const model: Model = {
        definitions: [imageType()],
        entities: sample().entities.slice(0, 0),
        assets: [imageAsset()],
      }
      const { store, part } = start(model)
      const image = { ...imageType(), fields: [{ ...imageType().fields[0], accept: ['audio/*'] }] }
      const next = replace(store, part, [image])
      expect(next.assets[0]?.components[0]?.fields).toEqual({})
      expect(next.entities).toBe(part.entities)
    })

    it('removes the value of a field with a new requires', () => {
      const model: Model = {
        definitions: [imageType(), pictureType()],
        entities: [
          {
            id: E1,
            enabled: true,
            components: [{ id: K_COLOR, type: PICTURE, enabled: true, fields: { [F_USE]: A1 } }],
          },
        ],
        assets: [imageAsset()],
      }
      const { store, part } = start(model)
      const other = { ...pictureType(), fields: [{ ...pictureType().fields[0], requires: PICTURE }] }
      const next = replace(store, part, [imageType(), other])
      expect(next.entities[0]?.components[0]?.fields).toEqual({})
    })

    it('checks 2000 values against 2000 fields with work that grows linearly', () => {
      const size = 2000
      const ids = Array.from(
        { length: size },
        (_, index) => `fld_20000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      )
      const wide = {
        id: COUNTER,
        label: 'Wide',
        fields: ids.map((id) => ({ id, label: 'f', type: 'number' as const })),
      }
      const model: Model = {
        definitions: [wide],
        entities: [
          {
            id: E1,
            enabled: true,
            components: [
              {
                id: K_COUNT,
                type: COUNTER,
                enabled: true,
                fields: Object.fromEntries(ids.map((id, index) => [id, index])),
              },
            ],
          },
        ],
        assets: [],
      }
      const { store, part } = start(model)
      // Counts the elements that array searches scan outside the model check; a scan for each field would count size squared.
      const scanned = (run: () => void): number => {
        const names = ['find', 'findIndex', 'some', 'every', 'filter', 'includes', 'indexOf', 'lastIndexOf']
        const proto = Array.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
        const originals = names.map((name) => proto[name])
        let total = 0
        names.forEach((name, at) => {
          proto[name] = function (this: unknown[], ...args: unknown[]) {
            if (!gate.checking) {
              total += this.length
            }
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
      let next: Model | undefined
      const total = scanned(() => {
        next = replace(store, part, [{ ...wide, label: 'Wider' }])
      })
      expect(total).toBeLessThan(size * 10)
      expect(Object.keys(next?.entities[0]?.components[0]?.fields ?? {})).toHaveLength(size)
    })

    it('refuses a payload that is not an object', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => send(store, part, 'store/replace-definitions', 5))).toEqual([
        { message: 'The payload is not an object', path: ['payload'] },
      ])
    })

    it('refuses a payload with no list', () => {
      const { store, part } = start(sample())
      for (const payload of [{}, { definitions: 'x' }]) {
        expect(problemsOf(() => send(store, part, 'store/replace-definitions', payload))).toEqual([
          { message: 'The payload has no "definitions" list', path: ['payload', 'definitions'] },
        ])
      }
    })

    it('refuses a list with no type that a component has', () => {
      const { store, part } = start(sample())
      expect(problemsOf(() => replace(store, part, [counterType()]))).toEqual([
        {
          message: `Component ${K_COLOR} of Entity ${E1} has the type "${COLOR}", which is not defined`,
          path: ['entities', 0, 'components', 0, 'type'],
        },
      ])
    })
  })

  describe('set-component-type-label', () => {
    it('gives the type the new label and keeps the fields, the entities, and the assets', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/set-component-type-label', { componentType: COLOR, label: 'Tint' })
      expect(next.definitions[0]).toEqual({ ...colorType(), label: 'Tint' })
      expect(next.definitions[0]?.fields).toEqual(part.definitions[0]?.fields)
      expect(next.definitions[1]).toBe(part.definitions[1])
      expect(next.entities).toBe(part.entities)
      expect(next.assets).toBe(part.assets)
      expect(frozenDeep(next)).toBe(true)
    })

    it('keeps the part for the same label', () => {
      const { store, part } = start(sample())
      expect(send(store, part, 'store/set-component-type-label', { componentType: COLOR, label: 'Color' })).toBe(part)
    })

    it('applies a label that another type has, and the validation warns', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/set-component-type-label', { componentType: COLOR, label: 'Counter' })
      expect(next.definitions[0]?.label).toBe('Counter')
      const result = validateModel(next)
      expect(result.ok).toBe(true)
      expect(result.ok ? result.warnings : []).toEqual([
        {
          severity: 'warning',
          message: `Component types ${COLOR} and ${COUNTER} have the same label "Counter"`,
          path: ['definitions', 1, 'label'],
        },
      ])
    })

    it('refuses an empty label', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/set-component-type-label', { componentType: COLOR, label: '' })),
      ).not.toEqual([])
    })

    it('refuses a type that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/set-component-type-label', { componentType: FLICKER, label: 'x' })),
      ).toEqual([{ message: `No component type has the ID "${FLICKER}"`, path: ['payload', 'componentType'] }])
    })

    it('refuses a label that is not a string', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() => send(store, part, 'store/set-component-type-label', { componentType: COLOR, label: 5 })),
      ).toEqual([{ message: 'The payload has no string "label" key', path: ['payload', 'label'] }])
    })
  })

  describe('set-field-label', () => {
    it('gives the field the new label and keeps the value', () => {
      const { store, part } = start(sample())
      const next = send(store, part, 'store/set-field-label', { componentType: COLOR, field: F_COLOR, label: 'tint' })
      expect(next.definitions[0]?.fields).toEqual([{ id: F_COLOR, label: 'tint', type: 'string' }])
      expect(next.definitions[0]?.label).toBe('Color')
      expect(next.definitions[1]).toBe(part.definitions[1])
      expect(next.entities).toBe(part.entities)
      expect(next.entities[0]?.components[0]?.fields).toEqual({ [F_COLOR]: '#1d4ed8' })
      expect(frozenDeep(next)).toBe(true)
    })

    it('keeps the position and the other keys of the field', () => {
      const { store, part } = start({
        definitions: [imageType(), colorType()],
        entities: [],
        assets: [],
      })
      const next = send(store, part, 'store/set-field-label', { componentType: IMAGE, field: F_BYTES, label: 'pixels' })
      expect(next.definitions[0]?.fields[0]).toEqual({ ...imageType().fields[0], label: 'pixels' })
      const added = send(store, part, 'store/add-field', {
        componentType: COLOR,
        field: { id: F_ALPHA, label: 'alpha', type: 'number' },
        index: 0,
      })
      const renamed = send(store, added, 'store/set-field-label', {
        componentType: COLOR,
        field: F_COLOR,
        label: 'tint',
      })
      expect(renamed.definitions[1]?.fields.map((field) => field.id)).toEqual([F_ALPHA, F_COLOR])
    })

    it('keeps the part for the same label', () => {
      const { store, part } = start(sample())
      expect(send(store, part, 'store/set-field-label', { componentType: COLOR, field: F_COLOR, label: 'color' })).toBe(
        part,
      )
    })

    it('refuses a field that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() =>
          send(store, part, 'store/set-field-label', { componentType: COLOR, field: F_ALPHA, label: 'x' }),
        ),
      ).toEqual([
        { message: `The component type "Color" has no field with the ID "${F_ALPHA}"`, path: ['payload', 'field'] },
      ])
    })

    it('refuses a type that does not exist', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() =>
          send(store, part, 'store/set-field-label', { componentType: FLICKER, field: F_COLOR, label: 'x' }),
        ),
      ).toEqual([{ message: `No component type has the ID "${FLICKER}"`, path: ['payload', 'componentType'] }])
    })

    it('refuses a label that is not a string', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() =>
          send(store, part, 'store/set-field-label', { componentType: COLOR, field: F_COLOR, label: null }),
        ),
      ).toEqual([{ message: 'The payload has no string "label" key', path: ['payload', 'label'] }])
    })

    it('refuses an empty label', () => {
      const { store, part } = start(sample())
      expect(
        problemsOf(() =>
          send(store, part, 'store/set-field-label', { componentType: COLOR, field: F_COLOR, label: '' }),
        ),
      ).not.toEqual([])
    })

    it('applies a label that a requirement names, and the validation warns', () => {
      const GEN = 'ct_20000000-0000-4000-8000-000000000001'
      const SPRITE = 'ct_20000000-0000-4000-8000-000000000002'
      const TARGET = 'fld_20000000-0000-4000-8000-000000000001'
      const TINT = 'fld_20000000-0000-4000-8000-000000000002'
      const HOLDER = 'c_20000000-0000-4000-8000-000000000001'
      const TARGET_C = 'c_20000000-0000-4000-8000-000000000002'
      const { store, part } = start({
        definitions: [
          {
            id: GEN,
            label: 'Generator',
            fields: [{ id: TARGET, label: 'target', type: 'component', requires: [{ name: 'tint', type: 'string' }] }],
          },
          { id: SPRITE, label: 'Sprite', fields: [{ id: TINT, label: 'tint', type: 'string' }] },
        ],
        entities: [
          {
            id: E1,
            enabled: true,
            components: [
              { id: HOLDER, type: GEN, enabled: true, fields: { [TARGET]: TARGET_C } },
              { id: TARGET_C, type: SPRITE, enabled: true, fields: {} },
            ],
          },
        ],
        assets: [],
      })
      expect(validateModel(part)).toMatchObject({ ok: true, warnings: [] })
      const next = send(store, part, 'store/set-field-label', { componentType: SPRITE, field: TINT, label: 'hue' })
      expect(next.definitions[1]?.fields[0]?.label).toBe('hue')
      const result = validateModel(next)
      expect(result.ok).toBe(true)
      expect(result.ok ? result.warnings.map((warning) => warning.message) : []).toEqual([
        expect.stringContaining('which has no field'),
      ])
    })
  })

  describe('storeInputs', () => {
    it('makes the label inputs', () => {
      const inputs = storeInputs('product')
      expect(inputs.setComponentTypeLabel({ componentType: COLOR, label: 'Tint' })).toEqual({
        type: 'product/set-component-type-label',
        payload: { componentType: COLOR, label: 'Tint' },
      })
      expect(inputs.setFieldLabel({ componentType: COLOR, field: F_COLOR, label: 'tint' })).toEqual({
        type: 'product/set-field-label',
        payload: { componentType: COLOR, field: F_COLOR, label: 'tint' },
      })
    })
  })

  describe('storeInputs', () => {
    it('makes the input replace-definitions', () => {
      expect(storeInputs('product').replaceDefinitions({ definitions: [colorType()] })).toEqual({
        type: 'product/replace-definitions',
        payload: { definitions: [colorType()] },
      })
    })

    it('makes the six inputs', () => {
      const inputs = storeInputs('product')
      expect(inputs.removeComponentType({ componentType: COLOR })).toEqual({
        type: 'product/remove-component-type',
        payload: { componentType: COLOR },
      })
      expect(inputs.removeField({ componentType: COLOR, field: F_COLOR }).type).toBe('product/remove-field')
      expect(inputs.removeComponent({ component: K_COLOR }).type).toBe('product/remove-component')
      expect(inputs.addComponentType({ componentType: colorType() }).type).toBe('product/add-component-type')
      expect(inputs.addField({ componentType: COLOR, field: { id: F_ALPHA, label: 'a', type: 'number' } }).type).toBe(
        'product/add-field',
      )
      expect(inputs.addComponent({ entity: E1, component: { id: K_NEW, type: COLOR, fields: {} } }).type).toBe(
        'product/add-component',
      )
    })
  })
})

describe('the inputs that change a component reference', () => {
  const GEN = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
  const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
  const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const HOLDER = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
  const SPRITE_C = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const OTHER_C = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const OTHER_ASSET = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'

  const reference = (): Model => ({
    definitions: [
      {
        id: GEN,
        label: 'Generator',
        fields: [{ id: TARGET, label: 'target', type: 'component', requires: [{ name: 'image', type: 'bytes' }] }],
      },
      { id: SPRITE, label: 'Sprite', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
    ],
    entities: [
      {
        id: ENT,
        enabled: true,
        components: [{ id: HOLDER, type: GEN, enabled: true, fields: { [TARGET]: SPRITE_C } }],
      },
    ],
    assets: [
      { id: ASSET, enabled: true, components: [{ id: SPRITE_C, type: SPRITE, enabled: true, fields: {} }] },
      { id: OTHER_ASSET, enabled: true, components: [{ id: OTHER_C, type: SPRITE, enabled: true, fields: {} }] },
    ],
  })
  const value = (part: Model) => part.entities[0]?.components[0]?.fields[TARGET]

  describe('the store accepts a reference that is not valid', () => {
    it('accepts a set-field to a component that no model has, and holds the value', () => {
      const store = createStore({ model: reference() })
      const next = send(store, store.initial, 'store/set-field', { component: HOLDER, field: TARGET, value: MISSING_C })
      expect(value(next)).toBe(MISSING_C)
    })

    it('refuses a set-field to the ID of an entity, with the prefix', () => {
      const store = createStore({ model: reference() })
      const error = refusal(() =>
        send(store, store.initial, 'store/set-field', { component: HOLDER, field: TARGET, value: ENT }),
      )
      expect(error.problems).toHaveLength(1)
      expect(error.problems[0]?.message).toContain('the prefix "c_" is necessary')
    })

    it('accepts a clear-field, and the component has no value', () => {
      const store = createStore({ model: reference() })
      const next = send(store, store.initial, 'store/clear-field', { component: HOLDER, field: TARGET })
      expect(TARGET in (next.entities[0]?.components[0]?.fields ?? {})).toBe(false)
    })
  })

  describe('a removal does not depend on a component reference', () => {
    it('accepts the removal of the target component, and the field keeps its value', () => {
      const model = reference()
      const asEntity: Model = {
        ...model,
        entities: [
          ...model.entities,
          { id: ENT2, enabled: true, components: [{ id: SPRITE_C, type: SPRITE, enabled: true, fields: {} }] },
        ],
        assets: [model.assets[1]],
      }
      const store = createStore({ model: asEntity })
      const next = send(store, store.initial, 'store/remove-component', { component: SPRITE_C })
      expect(value(next)).toBe(SPRITE_C)
      expect(next.entities[1]?.components).toEqual([])
    })

    it('accepts the removal of the asset of the target, and the field keeps its value', () => {
      const store = createStore({ model: reference() })
      const next = send(store, store.initial, 'store/remove-asset', { asset: ASSET })
      expect(next.assets.map((asset) => asset.id)).toEqual([OTHER_ASSET])
      expect(value(next)).toBe(SPRITE_C)
    })

    it('accepts the removal of a required field, and the field keeps its value', () => {
      const store = createStore({ model: reference() })
      const next = send(store, store.initial, 'store/remove-field', { componentType: SPRITE, field: IMAGE })
      expect(next.definitions[1]?.fields).toEqual([])
      expect(value(next)).toBe(SPRITE_C)
    })
  })
})

describe('createStore with a byte index', () => {
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const H3 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  const NONE = `sha256-${'0'.repeat(64)}`
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const NAME = 'fld_77777777-8888-4999-8aaa-bbbbbbbbbbbb'
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const ASSET2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CE = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CNEW = 'c_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const RING = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
  const RING2 = { mediaType: 'image/png', size: 70, width: 3, height: 1 }
  const WAV = { mediaType: 'audio/wav', size: 10 }

  const image = (id: string, hash: string) => ({ id, type: IMG, enabled: true, fields: { [BYTES]: hash } })
  const imageDefinitions = () => [
    {
      id: IMG,
      label: 'Image',
      fields: [
        { id: BYTES, label: 'bytes', type: 'bytes' as const, accept: ['image/*'] },
        { id: NAME, label: 'name', type: 'string' as const },
      ],
    },
  ]
  const asset = (id: string, component: string, hash: string) => ({
    id,
    enabled: true,
    components: [image(component, hash)],
  })
  /**
   * An asset and an entity that hold `H1`.
   */
  const firstModel = (): Model => ({
    definitions: imageDefinitions(),
    entities: [{ id: ENT, enabled: true, components: [image(CE, H1)] }],
    assets: [asset(ASSET, CA, H1)],
  })

  const start = (options: { byteIndex?: string; entries?: Record<string, ByteEntry>; index?: boolean } = {}) => {
    const entries = options.entries ?? { [H1]: RING, [H2]: RING2, [H3]: WAV }
    const subsystems: ModelSubsystem[] = [
      ...(options.index === false ? [] : [createByteIndex({ id: 'bytes', entries })]),
      createStore({
        model: firstModel(),
        ...(options.byteIndex === undefined ? {} : { byteIndex: options.byteIndex }),
      }),
    ]
    const hub = createHub({ subsystems })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()
    return { hub, form }
  }
  const gated = () => start({ byteIndex: 'bytes' })
  const onlyH1 = () => start({ byteIndex: 'bytes', entries: { [H1]: RING } })
  const store = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model

  const missing = (owner: string, hash: string) =>
    `${owner} has the value "${hash}" for the field "bytes" of "Image", and the byte index "bytes" has no bytes with that hash`

  const problemsOf = (result: {
    ok: boolean
    problems?: { message: string; path?: readonly (string | number)[] }[]
  }) => {
    expect(result.ok).toBe(false)
    return result.problems ?? []
  }

  it('accepts a hash with no entry when the store has no byte index', async () => {
    const { form } = start()
    const result = await form.submit(storeInputs().setField({ component: CA, field: BYTES, value: NONE }))
    expect(result).toMatchObject({ ok: true })
  })

  it('accepts a set-field to a hash with an entry', async () => {
    const { hub, form } = gated()
    expect(await form.submit(storeInputs().setField({ component: CA, field: BYTES, value: H2 }))).toMatchObject({
      ok: true,
    })
    expect(store(hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
  })

  it('refuses a set-field of an asset to a hash with no entry', async () => {
    const { hub, form } = gated()
    const before = store(hub)
    const result = await form.submit(storeInputs().setField({ component: CA, field: BYTES, value: NONE }))
    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [
        {
          message: missing(`Asset ${ASSET}`, NONE),
          path: ['assets', 0, 'components', 0, 'fields', BYTES],
        },
      ],
    })
    expect(store(hub)).toBe(before)
  })

  it('accepts an add of the entry and then the set-field, in this order', async () => {
    const { hub, form } = onlyH1()
    expect(await form.submit(byteIndexInputs('bytes').add({ hash: H2, ...RING2 }))).toMatchObject({ ok: true })
    expect(await form.submit(storeInputs().setField({ component: CA, field: BYTES, value: H2 }))).toMatchObject({
      ok: true,
    })
    expect(store(hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
  })

  it('refuses a set-field of an entity to a hash with no entry', async () => {
    const { form } = onlyH1()
    const problems = problemsOf(await form.submit(storeInputs().setField({ component: CE, field: BYTES, value: H2 })))
    expect(problems).toEqual([
      { message: missing(`Entity ${ENT}`, H2), path: ['entities', 0, 'components', 0, 'fields', BYTES] },
    ])
  })

  it('refuses a replace-model with a hash that has no entry', async () => {
    const { form } = onlyH1()
    const model = firstModel()
    model.entities[0] = { id: ENT, enabled: true, components: [image(CE, H2)] }
    const problems = problemsOf(await form.submit(storeInputs().replaceModel(model)))
    expect(problems[0]?.message).toBe(missing(`Entity ${ENT}`, H2))
    expect(problems[0]?.path?.[0]).toBe('entities')
  })

  it('accepts a replace-model with hashes that have entries', async () => {
    const { form } = gated()
    const model = firstModel()
    model.entities[0] = { id: ENT, enabled: true, components: [image(CE, H2)] }
    expect(await form.submit(storeInputs().replaceModel(model))).toMatchObject({ ok: true })
  })

  it('refuses an add-asset with a hash that has no entry', async () => {
    const { form } = onlyH1()
    const problems = problemsOf(await form.submit(storeInputs().addAsset(asset(ASSET2, CNEW, H2))))
    expect(problems).toEqual([
      { message: missing(`Asset ${ASSET2}`, H2), path: ['assets', 1, 'components', 0, 'fields', BYTES] },
    ])
  })

  it('refuses an add-component with a hash that has no entry', async () => {
    const { form } = onlyH1()
    const problems = problemsOf(
      await form.submit(storeInputs().addComponent({ entity: ENT, component: image(CNEW, H2) })),
    )
    expect(problems[0]?.message).toBe(missing(`Entity ${ENT}`, H2))
    expect(problems[0]?.path).toEqual(['entities', 0, 'components', 1, 'fields', BYTES])
  })

  it('refuses an add-entity with a hash that has no entry', async () => {
    const { form } = onlyH1()
    const problems = problemsOf(await form.submit(storeInputs().addEntity({ id: ENT2, components: [image(CNEW, H2)] })))
    expect(problems).toEqual([
      { message: missing(`Entity ${ENT2}`, H2), path: ['entities', 1, 'components', 0, 'fields', BYTES] },
    ])
  })

  it('accepts a set-field of a string field', async () => {
    const { hub, form } = gated()
    expect(await form.submit(storeInputs().setField({ component: CE, field: NAME, value: 'ring' }))).toMatchObject({
      ok: true,
    })
    expect(store(hub).entities[0]?.components[0]?.fields[NAME]).toBe('ring')
  })

  it('refuses a media type that the field does not accept', async () => {
    const { hub, form } = gated()
    const before = store(hub)
    const problems = problemsOf(await form.submit(storeInputs().setField({ component: CA, field: BYTES, value: H3 })))
    expect(problems[0]?.message).toBe(
      `Asset ${ASSET} has the value "${H3}" for the field "bytes" of "Image", which is bytes of the media type "audio/wav", and the field accepts only "image/*"`,
    )
    expect(store(hub)).toBe(before)
  })

  it('refuses each input when the joined state has no part with the ID of the byte index', async () => {
    const { form } = start({ byteIndex: 'bytes', index: false })
    const problems = problemsOf(
      await form.submit(storeInputs().setField({ component: CE, field: NAME, value: 'ring' })),
    )
    expect(problems[0]?.message).toBe('The byte index "bytes" of the store "store" is not a part of the joined state')
  })
})

describe('the list inputs on an asset-list field', () => {
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const GEN = 'ct_99999999-aaaa-4bbb-8ccc-dddddddddddd'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const OUTPUTS = 'fld_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const FIRST = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SECOND = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const THIRD = 'a_7b2a3f4e-5d6c-4e7f-8a0b-1c2d3e4f5a6b'
  const BARE = 'a_8c3b4a5f-6e7d-4f80-9b1c-2d3e4f5a6b7c'
  const NONE = 'a_00000000-0000-4000-8000-000000000000'
  const CG = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const CI1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CI2 = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CI3 = 'c_1f0e9d8c-7b6a-4f5e-8d4c-3b2a1f0e9d8c'

  const imageAsset = (id: string, component: string) => ({
    id,
    enabled: true,
    components: [{ id: component, type: IMG, enabled: true, fields: { [BYTES]: H1 } }],
  })
  const listModel = (outputs?: string[], requires?: string): Model => ({
    definitions: [
      { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      {
        id: GEN,
        label: 'Generator',
        fields: [
          { id: OUTPUTS, label: 'outputs', type: 'asset-list', ...(requires === undefined ? {} : { requires }) },
        ],
      },
    ],
    entities: [
      {
        id: ENT,
        enabled: true,
        components: [{ id: CG, type: GEN, enabled: true, fields: outputs === undefined ? {} : { [OUTPUTS]: outputs } }],
      },
    ],
    assets: [
      imageAsset(FIRST, CI1),
      imageAsset(SECOND, CI2),
      imageAsset(THIRD, CI3),
      { id: BARE, enabled: true, components: [] },
    ],
  })
  const body = (reference: string) => ({ component: CG, field: OUTPUTS, reference })
  const outputsOf = (part: Model) => part.entities[0]?.components[0]?.fields[OUTPUTS]
  const problemsOf = (run: () => unknown) => refusal(run).problems

  it('adds an asset at the end and keeps each asset as the same object', () => {
    const store = createStore({ model: listModel([FIRST]) })
    const next = send(store, store.initial, 'store/add-reference', body(SECOND))
    expect(outputsOf(next)).toEqual([FIRST, SECOND])
    expect(next.assets).toBe(store.initial.assets)
    expect(frozenDeep(next)).toBe(true)
  })

  it('sets a list with the one ID when the field has no value', () => {
    const store = createStore({ model: listModel() })
    expect(outputsOf(send(store, store.initial, 'store/add-reference', body(FIRST)))).toEqual([FIRST])
  })

  it('accepts an ID that the list holds and gives the same part', () => {
    const store = createStore({ model: listModel([FIRST, SECOND]) })
    expect(send(store, store.initial, 'store/add-reference', body(FIRST))).toBe(store.initial)
  })

  it('refuses an asset with no required component and keeps the part', () => {
    const store = createStore({ model: listModel([FIRST], IMG) })
    const problems = problemsOf(() => send(store, store.initial, 'store/add-reference', body(BARE)))
    expect(problems).toHaveLength(1)
    expect(problems[0]?.message).toBe(
      `Entity ${ENT} has the field "outputs" of "Generator", which has an item at the index 1 that refers to the asset "${BARE}", which has no component of the type "Image"`,
    )
    expect(outputsOf(store.initial)).toEqual([FIRST])
  })

  it('refuses an ID that no asset has and names the ID', () => {
    const store = createStore({ model: listModel([FIRST]) })
    expect(problemsOf(() => send(store, store.initial, 'store/add-reference', body(NONE)))).toEqual([
      { message: `No asset has the ID "${NONE}"`, path: ['payload', 'reference'] },
    ])
  })

  it('refuses the ID of an entity with a problem at payload.reference', () => {
    const store = createStore({ model: listModel([FIRST]) })
    expect(problemsOf(() => send(store, store.initial, 'store/add-reference', body(ENT)))).toEqual([
      { message: `No asset has the ID "${ENT}"`, path: ['payload', 'reference'] },
    ])
  })

  it('removes an asset, keeps the order, and keeps the asset in the model', () => {
    const store = createStore({ model: listModel([FIRST, SECOND, THIRD]) })
    const next = send(store, store.initial, 'store/remove-reference', body(SECOND))
    expect(outputsOf(next)).toEqual([FIRST, THIRD])
    expect(next.assets).toBe(store.initial.assets)
  })

  it('keeps [] after the last removal', () => {
    const store = createStore({ model: listModel([FIRST]) })
    expect(outputsOf(send(store, store.initial, 'store/remove-reference', body(FIRST)))).toEqual([])
  })

  it('accepts a removal of an ID that the list does not hold and gives the same part', () => {
    const store = createStore({ model: listModel([FIRST]) })
    expect(send(store, store.initial, 'store/remove-reference', body(SECOND))).toBe(store.initial)
  })

  it('names both list types for a field of a different type', () => {
    const store = createStore({ model: workbench() })
    const problems = problemsOf(() =>
      send(store, store.initial, 'store/add-reference', { component: C1, field: FLD, reference: ENT }),
    )
    expect(problems).toEqual([
      {
        message: 'The field "title" does not have the type "reference-list" or "asset-list"',
        path: ['payload', 'field'],
      },
    ])
  })

  it('refuses remove-asset of an asset in a list, and accepts it after the removal from the list', () => {
    const store = createStore({ model: listModel([FIRST]) })
    const problems = problemsOf(() => send(store, store.initial, 'store/remove-asset', { asset: FIRST }))
    expect(problems).toEqual([
      {
        message: `Entity ${ENT} has the field "outputs" of "Generator", which has an item at the index 0 that refers to the asset "${FIRST}", and no asset has that ID`,
        path: ['entities', 0, 'components', 0, 'fields', OUTPUTS, 0],
      },
    ])
    const emptied = send(store, store.initial, 'store/remove-reference', body(FIRST))
    expect(send(store, emptied, 'store/remove-asset', { asset: FIRST }).assets.map((asset) => asset.id)).toEqual([
      SECOND,
      THIRD,
      BARE,
    ])
  })

  it('refuses remove-component of the only required component of a listed asset', () => {
    const store = createStore({ model: listModel([FIRST], IMG) })
    const problems = problemsOf(() => send(store, store.initial, 'store/remove-component', { component: CI1 }))
    expect(problems).toEqual([
      {
        message: `Entity ${ENT} has the field "outputs" of "Generator", which has an item at the index 0 that refers to the asset "${FIRST}", which has no component of the type "Image"`,
        path: ['entities', 0, 'components', 0, 'fields', OUTPUTS, 0],
      },
    ])
  })
})

describe('the inputs on an image-list field', () => {
  const STEP = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const LABEL = 'fld_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const H3 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  const H4 = 'sha256-0000000000000000000000000000000000000000000000000000000000000004'
  const FIRST = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SECOND = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CS = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const RING = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
  const WAV = { mediaType: 'audio/wav', size: 10 }

  const item = (image: string, extra: Record<string, unknown> = {}) => ({ image, notes: {}, ...extra })
  const model = (images: unknown[] = [item(H1, { candidate: FIRST }), item(H2)]): Model =>
    ({
      definitions: [
        {
          id: STEP,
          label: 'Step',
          fields: [
            { id: IMAGES, label: 'images', type: 'image-list' },
            { id: LABEL, label: 'label', type: 'string' },
          ],
        },
      ],
      entities: [
        { id: ENT, enabled: true, components: [{ id: CS, type: STEP, enabled: true, fields: { [IMAGES]: images } }] },
      ],
      assets: [
        { id: FIRST, enabled: true, components: [] },
        { id: SECOND, enabled: true, components: [] },
      ],
    }) as Model
  const imagesOf = (part: Model) => part.entities[0]?.components[0]?.fields[IMAGES]
  const set = (value: unknown) => ({ component: CS, field: IMAGES, value: value as FieldValue })

  it('replaces the whole list with the list of the payload', () => {
    const store = createStore({ model: model() })
    const next = send(store, store.initial, 'store/set-field', set([item(H3)]))
    expect(imagesOf(next)).toEqual([item(H3)])
    expect(frozenDeep(next)).toBe(true)
  })

  it('sets an empty list and clears the field', () => {
    const store = createStore({ model: model() })
    const empty = send(store, store.initial, 'store/set-field', set([]))
    expect(imagesOf(empty)).toEqual([])
    const cleared = send(store, store.initial, 'store/clear-field', { component: CS, field: IMAGES })
    expect(cleared.entities[0]?.components[0]?.fields).toEqual({})
  })

  it('refuses an item with a different key, names the index and the key, and keeps the part', () => {
    const store = createStore({ model: model() })
    const error = refusal(() =>
      send(store, store.initial, 'store/set-field', set([item(H1), item(H2, { reason: 'x' })])),
    )
    expect(error.problems).toEqual([
      {
        message: `Entity ${ENT} has the field "images" of "Step", which has an item at the index 1 that has the key "reason", but an item has only "image", "candidate", and "notes"`,
        path: ['entities', 0, 'components', 0, 'fields', IMAGES, 1],
      },
    ])
  })

  it('keeps the part for an equal list with notes in a different key order', () => {
    const store = createStore({ model: model([item(H1, { notes: { a: 1, b: 2 } })]) })
    const next = send(store, store.initial, 'store/set-field', set([item(H1, { notes: { b: 2, a: 1 } })]))
    expect(next).toBe(store.initial)
  })

  it('refuses add-reference and remove-reference for the field', () => {
    const store = createStore({ model: model() })
    for (const operation of ['add-reference', 'remove-reference']) {
      const error = refusal(() =>
        send(store, store.initial, `store/${operation}`, { component: CS, field: IMAGES, reference: FIRST }),
      )
      expect(error.problems).toEqual([
        {
          message: 'The field "images" does not have the type "reference-list" or "asset-list"',
          path: ['payload', 'field'],
        },
      ])
    }
  })

  it('refuses remove-asset of a candidate and names the item and the ID', () => {
    const store = createStore({ model: model() })
    const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: FIRST }))
    expect(error.problems).toEqual([
      {
        message: `Entity ${ENT} has the field "images" of "Step", which has an item at the index 0 that has a candidate that refers to the asset "${FIRST}", and no asset has that ID`,
        path: ['entities', 0, 'components', 0, 'fields', IMAGES, 0, 'candidate'],
      },
    ])
  })

  it('removes an asset that no item names', () => {
    const store = createStore({ model: model() })
    expect(send(store, store.initial, 'store/remove-asset', { asset: SECOND }).assets.map((asset) => asset.id)).toEqual(
      [FIRST],
    )
  })

  describe('with a byte index', () => {
    const start = (entries: Record<string, ByteEntry>, images?: unknown[]) => {
      const hub = createHub({
        subsystems: [
          createByteIndex({ id: 'bytes', entries }),
          createStore({ model: model(images), byteIndex: 'bytes' }),
        ],
      })
      const form = hub.attach({ id: 'form', kind: 'input' })
      hub.start()
      return { hub, form }
    }
    const partOf = (hub: { read: () => Record<string, unknown> }) => hub.read().store as Model

    it('refuses an item image with no entry and names the field, the index, and the hash', async () => {
      const { hub, form } = start({ [H1]: RING }, [item(H1)])
      const before = partOf(hub)
      const result = await form.submit(storeInputs().setField(set([item(H1), item(H2)])))
      expect(result).toEqual({
        ok: false,
        reason: 'invalid',
        problems: [
          {
            message: `Entity ${ENT} has the image "${H2}" at the index 1 of the field "images" of "Step", and the byte index "bytes" has no bytes with that hash`,
            path: ['entities', 0, 'components', 0, 'fields', IMAGES, 1, 'image'],
          },
        ],
      })
      expect(partOf(hub)).toBe(before)
    })

    it('refuses audio in a list of images and names both media types', async () => {
      const { form } = start({ [H1]: RING, [H3]: WAV }, [item(H1)])
      const result = await form.submit(storeInputs().setField(set([item(H3)])))
      expect(result.ok).toBe(false)
      const message = result.ok ? '' : (result.problems[0]?.message ?? '')
      expect(message).toContain('"audio/wav"')
      expect(message).toContain('"image/*"')
    })

    it('accepts a PNG in a list of images', async () => {
      const { hub, form } = start({ [H1]: RING, [H2]: RING }, [item(H1)])
      expect(await form.submit(storeInputs().setField(set([item(H2)])))).toMatchObject({ ok: true })
      expect(imagesOf(partOf(hub))).toEqual([item(H2)])
    })

    it('accepts an input when the part already holds an item image with no entry', async () => {
      const { hub, form } = start({ [H1]: RING }, [item(H4)])
      expect(await form.submit(storeInputs().setField({ component: CS, field: LABEL, value: 'next' }))).toMatchObject({
        ok: true,
      })
      expect(await form.submit(storeInputs().setField(set([item(H4)])))).toMatchObject({ ok: true })
      expect(await form.submit(storeInputs().setField(set([item(H4), item(H1)])))).toMatchObject({ ok: true })
      expect(imagesOf(partOf(hub))).toEqual([item(H4), item(H1)])
    })

    it('refuses a new image with no entry next to an image that the part holds', async () => {
      const { form } = start({ [H1]: RING }, [item(H4)])
      const result = await form.submit(storeInputs().setField(set([item(H4), item(H2)])))
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    })
  })
})

describe('write-fields', () => {
  const CT_M = 'ct_20000000-0000-4000-8000-000000000001'
  const X = 'fld_20000000-0000-4000-8000-000000000001'
  const Y = 'fld_20000000-0000-4000-8000-000000000002'
  const NEXT = 'fld_20000000-0000-4000-8000-000000000003'
  const HERO = 'c_20000000-0000-4000-8000-000000000001'
  const BAG = 'c_20000000-0000-4000-8000-000000000002'
  const OTHER = 'c_20000000-0000-4000-8000-000000000003'

  const mover = (id: string) => ({ id, type: CT_M, enabled: true, fields: { [X]: 101, [Y]: 33 } })
  const movers = (): Model => ({
    assets: [],
    definitions: [
      {
        id: CT_M,
        label: 'Mover',
        fields: [
          { id: X, label: 'x', type: 'number' },
          { id: Y, label: 'y', type: 'number' },
          { id: NEXT, label: 'next', type: 'reference' },
        ],
      },
    ],
    entities: [
      { id: ENT, enabled: true, components: [mover(HERO), mover(BAG)] },
      { id: ENT2, enabled: true, components: [mover(OTHER)] },
    ],
  })

  const set = (component: string, field: string, value: unknown) => ({
    type: 'set-field',
    payload: { component, field, value },
  })
  const clear = (component: string, field: string) => ({ type: 'clear-field', payload: { component, field } })

  const start = () => createStore({ model: movers() })
  const write = (store: ModelSubsystem<Model>, writes: unknown[]) =>
    send(store, store.initial, 'store/write-fields', { writes })
  const fieldsOf = (part: Model, index = 0) => part.entities[0]?.components[index]?.fields

  it('makes the input with the ID of the store', () => {
    const writes = [{ type: 'set-field' as const, payload: { component: HERO, field: X, value: 1 } }]
    expect(storeInputs('product').writeFields({ writes })).toEqual({
      type: 'product/write-fields',
      payload: { writes },
    })
  })

  it('applies two writes', () => {
    expect(fieldsOf(write(start(), [set(HERO, X, 12), set(HERO, Y, 34)]))).toEqual({ [X]: 12, [Y]: 34 })
  })

  it('gives the last value of two writes of one field', () => {
    expect(fieldsOf(write(start(), [set(HERO, X, 1), set(HERO, X, 2)]))).toMatchObject({ [X]: 2 })
  })

  it('gives no value after a set and then a clear', () => {
    expect(fieldsOf(write(start(), [set(HERO, X, 1), clear(HERO, X)]))).toEqual({ [Y]: 33 })
  })

  it('keeps the part when no write changes a value', () => {
    const store = start()
    expect(write(store, [set(HERO, X, 101), set(BAG, Y, 33), clear(HERO, NEXT)])).toBe(store.initial)
  })

  it('keeps the part for an empty list', () => {
    const store = start()
    expect(write(store, [])).toBe(store.initial)
  })

  it('keeps the earlier part, and each entity and component that no write changes', () => {
    const store = start()
    const next = write(store, [set(HERO, X, 1), set(BAG, X, 2)])
    expect(store.initial).toEqual(movers())
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.assets).toBe(store.initial.assets)
    expect(next.definitions).toBe(store.initial.definitions)
    expect(frozenDeep(next)).toBe(true)
    expect(write(store, [set(BAG, X, 2)]).entities[0]?.components[0]).toBe(store.initial.entities[0]?.components[0])
  })

  it('gives the part of the same writes as single inputs, with writes that are not scalar', () => {
    const writes = [set(HERO, NEXT, ENT2), set(HERO, X, 5), set(OTHER, NEXT, ENT), clear(HERO, NEXT), set(BAG, Y, 6)]
    const store = start()
    const single = writes.reduce((part, item) => send(store, part, `store/${item.type}`, item.payload), store.initial)
    const listed = write(store, writes)
    expect(listed).toEqual(single)
    expect(frozenDeep(listed)).toBe(true)
    expect(store.initial).toEqual(movers())
  })

  it('refuses the whole list with the problems of the first refused write at the path of the model', () => {
    const store = start()
    const error = refusal(() => write(store, [set(HERO, X, 56), set(HERO, Y, 'far'), set(HERO, X, 'near')]))
    expect(error.problems).toEqual([
      {
        message: `Entity ${ENT} has the value "far" for the field "y" of "Mover", but the type of the field is "number"`,
        path: ['entities', 0, 'components', 0, 'fields', Y],
      },
    ])
    expect(store.initial).toEqual(movers())
  })

  it('puts the index of the write in the path for a component that does not exist', () => {
    const error = refusal(() => write(start(), [set(HERO, X, 56), set(MISSING_C, X, 1)]))
    expect(error.problems).toEqual([
      { message: `No component has the ID "${MISSING_C}"`, path: ['payload', 'writes', 1, 'payload', 'component'] },
    ])
  })

  it('puts the index of the write in each path of a write with two problems', () => {
    const error = refusal(() => write(start(), [{ type: 'clear-field', payload: {} }]))
    expect(error.problems.map((problem) => problem.path)).toEqual([
      ['payload', 'writes', 0, 'payload', 'component'],
      ['payload', 'writes', 0, 'payload', 'field'],
    ])
  })

  it.each([
    ['no payload', { type: 'set-field' }],
    ['a payload that is not an object', { type: 'clear-field', payload: 7 }],
  ])('refuses an item with %s', (_name, item) => {
    const error = refusal(() => write(start(), [item]))
    expect(error.problems).toEqual([
      { message: 'The payload is not an object', path: ['payload', 'writes', 0, 'payload'] },
    ])
  })

  it.each([
    ['no list', {}],
    ['a list that is not an array', { writes: 'x' }],
  ])('refuses a payload with %s', (_name, payload) => {
    const store = start()
    const error = refusal(() => send(store, store.initial, 'store/write-fields', payload))
    expect(error.problems).toEqual([{ message: 'The payload has no "writes" list', path: ['payload', 'writes'] }])
  })

  it('refuses a payload that is not an object', () => {
    const store = start()
    const error = refusal(() => send(store, store.initial, 'store/write-fields', 7))
    expect(error.problems).toEqual([{ message: 'The payload is not an object', path: ['payload'] }])
  })

  it.each([
    ['the type add-entity', { type: 'add-entity', payload: {} }],
    ['no type', { payload: {} }],
    ['the value null', null],
  ])('refuses an item with %s', (_name, item) => {
    const error = refusal(() => write(start(), [set(HERO, X, 1), item]))
    expect(error.problems).toEqual([
      {
        message: 'The write does not have the type "set-field" or "clear-field"',
        path: ['payload', 'writes', 1, 'type'],
      },
    ])
  })

  describe('with a byte index', () => {
    const CT_I = 'ct_30000000-0000-4000-8000-000000000001'
    const BYTES = 'fld_30000000-0000-4000-8000-000000000001'
    const SIZE = 'fld_30000000-0000-4000-8000-000000000002'
    const IMAGES = 'fld_30000000-0000-4000-8000-000000000003'
    const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
    const NONE = `sha256-${'0'.repeat(64)}`
    const RING = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
    const TEXT = `sha256-${'1'.repeat(64)}`

    const imageModel = (fields: Record<string, FieldValue>): Model => ({
      assets: [],
      definitions: [
        {
          id: CT_I,
          label: 'Image',
          fields: [
            { id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] },
            { id: SIZE, label: 'size', type: 'number' },
            { id: IMAGES, label: 'images', type: 'image-list' },
          ],
        },
      ],
      entities: [{ id: ENT, enabled: true, components: [{ id: HERO, type: CT_I, enabled: true, fields }] }],
    })
    const startImages = (fields: Record<string, FieldValue>) => {
      const store = createStore({ model: imageModel(fields), byteIndex: 'bytes' })
      const context = { read: () => ({ bytes: { [H1]: RING, [TEXT]: { mediaType: 'text/plain', size: 1 } } }) }
      return (type: string, payload: unknown) =>
        store.apply(store.initial, { seq: 1, source: 'test', type, payload }, context)
    }
    const noBytes = {
      message: `Entity ${ENT} has the value "${NONE}" for the field "bytes" of "Image", and the byte index "bytes" has no bytes with that hash`,
      path: ['entities', 0, 'components', 0, 'fields', BYTES],
    }

    it('refuses scalar writes in a model with a hash that the index lacks, as it refuses each single input', () => {
      const run = startImages({ [BYTES]: NONE })
      const writes = [set(HERO, SIZE, 1), set(HERO, SIZE, 2)]
      for (const item of writes) {
        expect(refusal(() => run('store/set-field', item.payload)).problems).toEqual([noBytes])
      }
      expect(refusal(() => run('store/write-fields', { writes })).problems).toEqual([noBytes])
    })

    it.each([
      ['lacks a hash of the model', { bytes: {} }],
      ['is not in the joined state', {}],
    ])('keeps the part for an empty list when the index %s', (_name, joined) => {
      const store = createStore({ model: imageModel({ [BYTES]: NONE }), byteIndex: 'bytes' })
      const input = { seq: 1, source: 'test', type: 'store/write-fields', payload: { writes: [] } }
      expect(store.apply(store.initial, input, { read: () => joined })).toBe(store.initial)
    })

    it.each([
      ['bytes', { [BYTES]: NONE }, BYTES, ['fields', BYTES]],
      ['image-list', { [IMAGES]: [{ image: TEXT, notes: {} }] }, IMAGES, ['fields', IMAGES, 0, 'image']],
    ])('checks the index before a later clear of the %s field', (_name, fields, field, end) => {
      const run = startImages(fields)
      const paths = [['entities', 0, 'components', 0, ...end]]
      const first = set(HERO, SIZE, 1)
      expect(refusal(() => run('store/set-field', first.payload)).problems.map((problem) => problem.path)).toEqual(
        paths,
      )
      const writes = [first, clear(HERO, field)]
      expect(refusal(() => run('store/write-fields', { writes })).problems.map((problem) => problem.path)).toEqual(
        paths,
      )
    })

    it('refuses a hash that the index lacks, also when a later write replaces it', () => {
      const run = startImages({ [BYTES]: H1 })
      const writes = [set(HERO, BYTES, NONE), set(HERO, BYTES, H1)]
      expect(refusal(() => run('store/write-fields', { writes })).problems).toEqual([noBytes])
    })

    it('checks each write against the images of the model before that write', () => {
      const run = startImages({ [IMAGES]: [{ image: NONE, notes: {} }] })
      const writes = [set(HERO, IMAGES, []), set(HERO, IMAGES, [{ image: NONE, notes: {} }])]
      expect(refusal(() => run('store/write-fields', { writes })).problems.map((problem) => problem.path)).toEqual([
        ['entities', 0, 'components', 0, 'fields', IMAGES, 0, 'image'],
      ])
    })
  })
})

describe('set-asset-name', () => {
  const IMG = 'ct_30000000-0000-4000-8000-0000000000a1'
  const LABEL = 'ct_30000000-0000-4000-8000-0000000000a2'
  const NAME_T = 'ct_30000000-0000-4000-8000-0000000000a3'
  const NUM_T = 'ct_30000000-0000-4000-8000-0000000000a4'
  const F_BYTES = 'fld_30000000-0000-4000-8000-0000000000b1'
  const F_NAME = 'fld_30000000-0000-4000-8000-0000000000b2'
  const F_NAME2 = 'fld_30000000-0000-4000-8000-0000000000b3'
  const F_NUM = 'fld_30000000-0000-4000-8000-0000000000b4'
  const NEW_T = 'ct_30000000-0000-4000-8000-0000000000e1'
  const NEW_F = 'fld_30000000-0000-4000-8000-0000000000e2'
  const NEW_C = 'c_30000000-0000-4000-8000-0000000000e3'
  const RING = 'a_30000000-0000-4000-8000-0000000000c1'
  const GEM = 'a_30000000-0000-4000-8000-0000000000c2'
  const CI = 'c_30000000-0000-4000-8000-0000000000d1'
  const CL = 'c_30000000-0000-4000-8000-0000000000d2'
  const CL2 = 'c_30000000-0000-4000-8000-0000000000d3'
  const CG = 'c_30000000-0000-4000-8000-0000000000d4'
  const CE = 'c_30000000-0000-4000-8000-0000000000d5'
  const MISSING_A = 'a_00000000-0000-4000-8000-000000000000'
  const ALL_IDS = { componentType: NEW_T, field: NEW_F, component: NEW_C }

  const imageDef = { id: IMG, label: 'Image', fields: [{ id: F_BYTES, label: 'bytes', type: 'string' as const }] }
  const labelDef = { id: LABEL, label: 'Label', fields: [{ id: F_NAME, label: 'Name', type: 'string' as const }] }
  const nameDef = { id: NAME_T, label: ' name ', fields: [{ id: F_NAME2, label: 'NAME', type: 'string' as const }] }
  const comp = (id: string, type: string, fields: Record<string, string> = {}, enabled = true) => ({
    id,
    type,
    enabled,
    fields,
  })

  const build = (
    ring: ReturnType<typeof comp>[],
    options: { definitions?: Model['definitions']; enabled?: boolean } = {},
  ): Model => ({
    definitions: options.definitions ?? [imageDef, labelDef],
    entities: [{ id: ENT, enabled: true, components: [comp(CE, IMG, { [F_BYTES]: 'x' })] }],
    assets: [
      { id: RING, enabled: options.enabled ?? true, components: ring },
      { id: GEM, enabled: true, components: [comp(CG, IMG, { [F_BYTES]: 'y' })] },
    ],
  })
  const rename = (model: Model, payload: unknown): Model => {
    const store = createStore({ model })
    return send(store, store.initial, 'store/set-asset-name', payload)
  }
  const refusedBy = (model: Model, payload: unknown) => {
    const store = createStore({ model })
    const refused = refusal(() => send(store, store.initial, 'store/set-asset-name', payload))
    return refused.problems
  }
  const ringOf = (part: Model) => part.assets[0]
  const labeled = (name: string) => build([comp(CI, IMG), comp(CL, LABEL, { [F_NAME]: name })])

  it('makes the input with the ID of the store', () => {
    const payload = { asset: RING, name: 'Gold ring', ids: ALL_IDS }
    expect(storeInputs().setAssetName(payload)).toEqual({ type: 'store/set-asset-name', payload })
    expect(storeInputs('product').setAssetName({ asset: RING, name: 'x' })).toEqual({
      type: 'product/set-asset-name',
      payload: { asset: RING, name: 'x' },
    })
  })

  it('renames and keeps the components, the definitions, and the other owners', () => {
    const before = labeled('Ring')
    const store = createStore({ model: before })
    const next = send(store, store.initial, 'store/set-asset-name', { asset: RING, name: 'Gold ring' })
    expect(ringOf(next).components.map((component) => component.id)).toEqual([CI, CL])
    expect(ringOf(next).components[1]?.fields).toEqual({ [F_NAME]: 'Gold ring' })
    expect(next.definitions).toBe(store.initial.definitions)
    expect(next.entities).toBe(store.initial.entities)
    expect(next.assets[1]).toBe(store.initial.assets[1])
    expect(ringOf(next).components[0]).toBe(store.initial.assets[0]?.components[0])
  })

  it('trims the spaces at the ends of the name', () => {
    expect(ringOf(rename(labeled('Ring'), { asset: RING, name: '  Gold ring  ' })).components[1]?.fields).toEqual({
      [F_NAME]: 'Gold ring',
    })
  })

  it('writes to the only Name field when it holds only spaces, and adds no component', () => {
    const next = rename(labeled('   '), { asset: RING, name: 'Gold ring' })
    expect(ringOf(next).components).toHaveLength(2)
    expect(ringOf(next).components[1]?.fields).toEqual({ [F_NAME]: 'Gold ring' })
  })

  it('writes to the name field, which is the second field with a Name label', () => {
    const model = build([comp(CL, LABEL, { [F_NAME]: ' ' }), comp(CL2, NAME_T, { [F_NAME2]: 'Old' })], {
      definitions: [imageDef, labelDef, nameDef],
    })
    const next = rename(model, { asset: RING, name: 'New' })
    expect(ringOf(next).components[0]?.fields).toEqual({ [F_NAME]: ' ' })
    expect(ringOf(next).components[1]?.fields).toEqual({ [F_NAME2]: 'New' })
  })

  it('writes to the first Name field when none holds a value', () => {
    const model = build([comp(CL2, NAME_T), comp(CL, LABEL)], { definitions: [imageDef, labelDef, nameDef] })
    const next = rename(model, { asset: RING, name: 'New' })
    expect(ringOf(next).components[0]?.fields).toEqual({ [F_NAME2]: 'New' })
    expect(ringOf(next).components[1]?.fields).toEqual({})
  })

  it('gives the same part for the same name', () => {
    const store = createStore({ model: labeled('Gold ring') })
    expect(send(store, store.initial, 'store/set-asset-name', { asset: RING, name: 'Gold ring' })).toBe(store.initial)
    expect(send(store, store.initial, 'store/set-asset-name', { asset: RING, name: ' Gold ring ' })).toBe(store.initial)
  })

  it('renames a disabled asset and keeps the flag', () => {
    const model = build([comp(CI, IMG), comp(CL, LABEL, { [F_NAME]: 'Ring' })], { enabled: false })
    const next = rename(model, { asset: RING, name: 'Gold ring' })
    expect(ringOf(next).enabled).toBe(false)
    expect(ringOf(next).components[1]?.fields).toEqual({ [F_NAME]: 'Gold ring' })
  })

  it('adds the type Name and a component when the model has no such type', () => {
    const before = build([comp(CI, IMG)], { definitions: [imageDef] })
    const store = createStore({ model: before })
    const next = send(store, store.initial, 'store/set-asset-name', { asset: RING, name: 'Gold ring', ids: ALL_IDS })
    expect(next.definitions).toEqual([
      imageDef,
      { id: NEW_T, label: 'Name', fields: [{ id: NEW_F, label: 'Name', type: 'string' }] },
    ])
    expect(next.definitions[0]).toBe(store.initial.definitions[0])
    expect(ringOf(next).components).toEqual([
      comp(CI, IMG),
      { id: NEW_C, type: NEW_T, enabled: true, fields: { [NEW_F]: 'Gold ring' } },
    ])
    expect(next.entities).toBe(store.initial.entities)
    expect(next.assets[1]).toBe(store.initial.assets[1])
    expect(frozenDeep(next)).toBe(true)
  })

  it('uses the type that exists and adds only a component', () => {
    const store = createStore({ model: build([comp(CI, IMG)], { definitions: [imageDef, nameDef] }) })
    const next = send(store, store.initial, 'store/set-asset-name', {
      asset: RING,
      name: 'Red gem',
      ids: { component: NEW_C },
    })
    expect(next.definitions).toBe(store.initial.definitions)
    expect(ringOf(next).components[1]).toEqual({
      id: NEW_C,
      type: NAME_T,
      enabled: true,
      fields: { [F_NAME2]: 'Red gem' },
    })
  })

  it('uses the first Name field of the type that exists', () => {
    const wide = {
      id: NAME_T,
      label: 'Name',
      fields: [{ id: F_NUM, label: 'Name', type: 'number' as const }, ...nameDef.fields],
    }
    const next = rename(build([comp(CI, IMG)], { definitions: [imageDef, wide] }), {
      asset: RING,
      name: 'X',
      ids: { component: NEW_C },
    })
    expect(ringOf(next).components[1]?.fields).toEqual({ [F_NAME2]: 'X' })
  })

  it('uses none of the ids when the asset has a Name field', () => {
    const before = labeled('Ring')
    const next = rename(before, { asset: RING, name: 'Gold ring', ids: ALL_IDS })
    expect(ringOf(next).components).toHaveLength(2)
    expect(next.definitions).toHaveLength(2)
  })

  it('clears the value and keeps the component', () => {
    const next = rename(labeled('Gold ring'), { asset: RING, name: '  ' })
    expect(ringOf(next).components.map((component) => component.id)).toEqual([CI, CL])
    expect(ringOf(next).components[1]?.fields).toEqual({})
    expect(next.definitions).toHaveLength(2)
  })

  it('clears each Name value', () => {
    const model = build([comp(CL, LABEL, { [F_NAME]: 'Ring' }), comp(CL2, NAME_T, { [F_NAME2]: 'Gold ring' })], {
      definitions: [imageDef, labelDef, nameDef],
    })
    const next = rename(model, { asset: RING, name: '' })
    expect(ringOf(next).components.map((component) => component.fields)).toEqual([{}, {}])
  })

  it('clears a Name value of spaces and gives a new part', () => {
    const store = createStore({ model: labeled('   ') })
    const next = send(store, store.initial, 'store/set-asset-name', { asset: RING, name: '' })
    expect(next).not.toBe(store.initial)
    expect(ringOf(next).components[1]?.fields).toEqual({})
  })

  it('gives the same part when there is no name to clear', () => {
    const store = createStore({ model: build([comp(CI, IMG)]) })
    expect(send(store, store.initial, 'store/set-asset-name', { asset: RING, name: '' })).toBe(store.initial)
    const empty = createStore({ model: build([comp(CI, IMG), comp(CL, LABEL)]) })
    expect(send(empty, empty.initial, 'store/set-asset-name', { asset: RING, name: '' })).toBe(empty.initial)
  })

  it('refuses a payload that is not an object', () => {
    expect(refusedBy(build([]), 5)).toEqual([{ message: 'The payload is not an object', path: ['payload'] }])
  })

  it('refuses an asset that is not a string', () => {
    expect(refusedBy(build([]), { asset: 3, name: 'x' })).toEqual([
      { message: 'The payload has no string "asset" key', path: ['payload', 'asset'] },
    ])
  })

  it('refuses an asset that does not exist', () => {
    expect(refusedBy(build([]), { asset: MISSING_A, name: 'x' })).toEqual([
      { message: `No asset has the ID "${MISSING_A}"`, path: ['payload', 'asset'] },
    ])
  })

  it('refuses a name that is not a string', () => {
    expect(refusedBy(build([]), { asset: RING, name: 5 })).toEqual([
      { message: 'The payload has no string "name" key', path: ['payload', 'name'] },
    ])
  })

  it('refuses ids that is not an object', () => {
    expect(refusedBy(build([]), { asset: RING, name: 'x', ids: 'no' })).toEqual([
      { message: 'The payload has an "ids" key that is not an object', path: ['payload', 'ids'] },
    ])
  })

  it('refuses a missing ID for the type, the field, and the component', () => {
    const model = build([comp(CI, IMG)], { definitions: [imageDef] })
    expect(refusedBy(model, { asset: RING, name: 'x', ids: { component: NEW_C } })).toEqual([
      { message: 'The payload has no string "componentType" key in "ids"', path: ['payload', 'ids', 'componentType'] },
    ])
    expect(refusedBy(model, { asset: RING, name: 'x', ids: { componentType: NEW_T, component: NEW_C } })).toEqual([
      { message: 'The payload has no string "field" key in "ids"', path: ['payload', 'ids', 'field'] },
    ])
    expect(refusedBy(model, { asset: RING, name: 'x', ids: { componentType: NEW_T, field: NEW_F } })).toEqual([
      { message: 'The payload has no string "component" key in "ids"', path: ['payload', 'ids', 'component'] },
    ])
    expect(refusedBy(model, { asset: RING, name: 'x' })).toEqual([
      { message: 'The payload has no string "componentType" key in "ids"', path: ['payload', 'ids', 'componentType'] },
    ])
  })

  it('refuses a type Name that has no string Name field, and the part stays the same', () => {
    const numeric = { id: NUM_T, label: 'Name', fields: [{ id: F_NUM, label: 'count', type: 'number' as const }] }
    const model = build([comp(CI, IMG)], { definitions: [imageDef, numeric] })
    expect(refusedBy(model, { asset: RING, name: 'x', ids: ALL_IDS })).toEqual([
      { message: 'The component type "Name" has no string field "Name"', path: ['payload', 'asset'] },
    ])
  })

  it('writes the label of the type as the definition writes it in the refusal', () => {
    const numeric = { id: NUM_T, label: ' name ', fields: [{ id: F_NUM, label: 'count', type: 'number' as const }] }
    const model = build([comp(CI, IMG)], { definitions: [imageDef, numeric] })
    expect(refusedBy(model, { asset: RING, name: 'x', ids: ALL_IDS })[0]?.message).toBe(
      'The component type " name " has no string field "Name"',
    )
  })

  it('refuses an ID of a component that exists', () => {
    const model = build([comp(CI, IMG)], { definitions: [imageDef, nameDef] })
    expect(refusedBy(model, { asset: RING, name: 'x', ids: { component: CG } })).toEqual([
      { message: `A component has the ID "${CG}"`, path: ['payload', 'ids', 'component'] },
    ])
  })

  it('refuses an ID of the wrong form with a problem that names the prefix', () => {
    const model = build([comp(CI, IMG)], { definitions: [imageDef] })
    const problems = refusedBy(model, { asset: RING, name: 'x', ids: { ...ALL_IDS, componentType: 'Name' } })
    expect(problems.length).toBeGreaterThan(0)
    expect(problems.some((problem) => problem.message.includes('ct_'))).toBe(true)
  })

  it('refuses an ID of a type that exists', () => {
    const model = build([comp(CI, IMG)], { definitions: [imageDef] })
    const store = createStore({ model })
    const refused = refusal(() =>
      send(store, store.initial, 'store/set-asset-name', {
        asset: RING,
        name: 'x',
        ids: { ...ALL_IDS, componentType: IMG },
      }),
    )
    expect(refused.problems).toEqual([
      { message: `A component type has the ID "${IMG}"`, path: ['payload', 'ids', 'componentType'] },
    ])
    expect(store.initial).toEqual(model)
  })

  it('refuses a missing component ID before the check of a type ID that exists', () => {
    const model = build([comp(CI, IMG)], { definitions: [imageDef] })
    expect(refusedBy(model, { asset: RING, name: 'x', ids: { componentType: IMG, field: NEW_F } })).toEqual([
      { message: 'The payload has no string "component" key in "ids"', path: ['payload', 'ids', 'component'] },
    ])
  })
})

describe('set-entity-name', () => {
  const IMG = 'ct_31000000-0000-4000-8000-0000000000a1'
  const LABEL = 'ct_31000000-0000-4000-8000-0000000000a2'
  const NUM_T = 'ct_31000000-0000-4000-8000-0000000000a4'
  const F_BYTES = 'fld_31000000-0000-4000-8000-0000000000b1'
  const F_NAME = 'fld_31000000-0000-4000-8000-0000000000b2'
  const F_NUM = 'fld_31000000-0000-4000-8000-0000000000b4'
  const T = 'ct_31000000-0000-4000-8000-0000000000e1'
  const F = 'fld_31000000-0000-4000-8000-0000000000e2'
  const C = 'c_31000000-0000-4000-8000-0000000000e3'
  const COIN = 'e_31000000-0000-4000-8000-0000000000c1'
  const DOOR = 'e_31000000-0000-4000-8000-0000000000c2'
  const RING = 'a_31000000-0000-4000-8000-0000000000c3'
  const CC = 'c_31000000-0000-4000-8000-0000000000d1'
  const CL = 'c_31000000-0000-4000-8000-0000000000d2'
  const CD = 'c_31000000-0000-4000-8000-0000000000d3'
  const CR = 'c_31000000-0000-4000-8000-0000000000d4'
  const MISSING = 'e_00000000-0000-4000-8000-000000000000'
  const ALL_IDS = { componentType: T, field: F, component: C }

  const coinDef = { id: IMG, label: 'Coin', fields: [{ id: F_BYTES, label: 'bytes', type: 'string' as const }] }
  const labelDef = { id: LABEL, label: 'Label', fields: [{ id: F_NAME, label: 'Name', type: 'string' as const }] }
  const comp = (id: string, type: string, fields: Record<string, string> = {}) => ({
    id,
    type,
    enabled: true,
    fields,
  })
  const build = (
    coin: ReturnType<typeof comp>[],
    options: { definitions?: Model['definitions']; enabled?: boolean } = {},
  ): Model => ({
    definitions: options.definitions ?? [coinDef, labelDef],
    entities: [
      { id: COIN, enabled: options.enabled ?? true, components: coin },
      { id: DOOR, enabled: true, components: [comp(CD, IMG, { [F_BYTES]: 'd' })] },
    ],
    assets: [{ id: RING, enabled: true, components: [comp(CR, IMG, { [F_BYTES]: 'r' })] }],
  })
  const labeled = (name: string) => build([comp(CC, IMG), comp(CL, LABEL, { [F_NAME]: name })])
  const rename = (model: Model, payload: unknown): Model => {
    const store = createStore({ model })
    return send(store, store.initial, 'store/set-entity-name', payload)
  }
  const refusedBy = (model: Model, payload: unknown) => {
    const store = createStore({ model })
    const refused = refusal(() => send(store, store.initial, 'store/set-entity-name', payload))
    expect(store.initial).toEqual(model)
    return refused.problems
  }
  const coinOf = (part: Model) => part.entities[0]

  it('makes the input with the ID of the store', () => {
    const payload = { entity: COIN, name: 'Gold coin', ids: ALL_IDS }
    expect(storeInputs().setEntityName(payload)).toEqual({ type: 'store/set-entity-name', payload })
    expect(storeInputs('product').setEntityName({ entity: COIN, name: 'x' }).type).toBe('product/set-entity-name')
  })

  it('renames and keeps the components, the definitions, and the other owners', () => {
    const store = createStore({ model: labeled('Coin') })
    const next = send(store, store.initial, 'store/set-entity-name', { entity: COIN, name: 'Gold coin' })
    expect(coinOf(next).components.map((component) => component.id)).toEqual([CC, CL])
    expect(coinOf(next).components[1]?.fields).toEqual({ [F_NAME]: 'Gold coin' })
    expect(next.definitions).toBe(store.initial.definitions)
    expect(next.assets).toBe(store.initial.assets)
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(coinOf(next).components[0]).toBe(store.initial.entities[0]?.components[0])
  })

  it('trims the spaces at the ends of the name', () => {
    expect(coinOf(rename(labeled('Coin'), { entity: COIN, name: '  Gold coin  ' })).components[1]?.fields).toEqual({
      [F_NAME]: 'Gold coin',
    })
  })

  it('gives the same part for the same name', () => {
    const store = createStore({ model: labeled('Gold coin') })
    expect(send(store, store.initial, 'store/set-entity-name', { entity: COIN, name: 'Gold coin' })).toBe(store.initial)
    expect(send(store, store.initial, 'store/set-entity-name', { entity: COIN, name: ' Gold coin ' })).toBe(
      store.initial,
    )
  })

  it('renames a disabled entity and keeps the flag', () => {
    const model = build([comp(CC, IMG), comp(CL, LABEL, { [F_NAME]: 'Coin' })], { enabled: false })
    const next = rename(model, { entity: COIN, name: 'Gold coin' })
    expect(coinOf(next).enabled).toBe(false)
    expect(coinOf(next).components[1]?.fields).toEqual({ [F_NAME]: 'Gold coin' })
  })

  it('adds the type Name and a component when the model has no such type', () => {
    const store = createStore({ model: build([comp(CC, IMG)], { definitions: [coinDef] }) })
    const next = send(store, store.initial, 'store/set-entity-name', { entity: COIN, name: 'Gold coin', ids: ALL_IDS })
    expect(next.definitions).toEqual([
      coinDef,
      { id: T, label: 'Name', fields: [{ id: F, label: 'Name', type: 'string' }] },
    ])
    expect(coinOf(next).components).toEqual([
      comp(CC, IMG),
      { id: C, type: T, enabled: true, fields: { [F]: 'Gold coin' } },
    ])
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.assets).toBe(store.initial.assets)
    expect(frozenDeep(next)).toBe(true)
  })

  it('uses a type Name that an asset made and adds only a component', () => {
    const store = createStore({ model: build([comp(CC, IMG)], { definitions: [coinDef, labelDef] }) })
    const named = { ...labelDef, label: 'Name' }
    const withType = createStore({ model: { ...store.initial, definitions: [coinDef, named] } })
    const next = send(withType, withType.initial, 'store/set-entity-name', {
      entity: COIN,
      name: 'Gold coin',
      ids: { component: C },
    })
    expect(next.definitions).toBe(withType.initial.definitions)
    expect(coinOf(next).components[1]).toEqual({
      id: C,
      type: LABEL,
      enabled: true,
      fields: { [F_NAME]: 'Gold coin' },
    })
  })

  it('clears the value and keeps the component', () => {
    const next = rename(labeled('Gold coin'), { entity: COIN, name: '  ' })
    expect(coinOf(next).components.map((component) => component.id)).toEqual([CC, CL])
    expect(coinOf(next).components[1]?.fields).toEqual({})
    expect(next.definitions).toHaveLength(2)
  })

  it('gives the same part when there is no name to clear', () => {
    const store = createStore({ model: build([comp(CC, IMG)]) })
    expect(send(store, store.initial, 'store/set-entity-name', { entity: COIN, name: '' })).toBe(store.initial)
  })

  it('refuses an entity that does not exist', () => {
    expect(refusedBy(build([]), { entity: MISSING, name: 'x' })).toEqual([
      { message: `No entity has the ID "${MISSING}"`, path: ['payload', 'entity'] },
    ])
  })

  it('refuses the ID of an asset', () => {
    expect(refusedBy(build([]), { entity: RING, name: 'x' })).toEqual([
      { message: `No entity has the ID "${RING}"`, path: ['payload', 'entity'] },
    ])
  })

  it('refuses a missing ID for the component type', () => {
    const model = build([comp(CC, IMG)], { definitions: [coinDef] })
    expect(refusedBy(model, { entity: COIN, name: 'Gold coin', ids: { component: C } })).toEqual([
      { message: 'The payload has no string "componentType" key in "ids"', path: ['payload', 'ids', 'componentType'] },
    ])
  })

  it('refuses a type Name that has no string Name field', () => {
    const numeric = { id: NUM_T, label: 'Name', fields: [{ id: F_NUM, label: 'count', type: 'number' as const }] }
    const model = build([comp(CC, IMG)], { definitions: [coinDef, numeric] })
    expect(refusedBy(model, { entity: COIN, name: 'x', ids: ALL_IDS })).toEqual([
      { message: 'The component type "Name" has no string field "Name"', path: ['payload', 'entity'] },
    ])
  })
})

describe('remove-asset with clear', () => {
  const IMG = 'ct_44444444-5555-4666-8777-888888888888'
  const USER = 'ct_99999999-aaaa-4bbb-8ccc-dddddddddddd'
  const STEP = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
  const PICK = 'fld_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
  const BAG = 'fld_cccccccc-1111-4222-8333-444444444444'
  const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const TITLE = 'fld_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const RING = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const GEM = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const SHEET = 'a_7b2a3f4e-5d6c-4e7f-8a0b-1c2d3e4f5a6b'
  const HERO = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
  const DOOR = 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const CR = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CG = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CH = 'c_2a1f0e9d-8c7b-4a6f-9e5d-4c3b2a1f0e9d'
  const CH2 = 'c_3b2a1f0e-9d8c-4b7a-8f6e-5d4c3b2a1f0e'
  const CS = 'c_1f0e9d8c-7b6a-4f5e-8d4c-3b2a1f0e9d8c'
  const CD = 'c_4c3b2a1f-0e9d-4c8b-9a7f-6e5d4c3b2a1f'
  const NOTES = { mood: 'calm' }

  const ring = { id: RING, enabled: true, components: [{ id: CR, type: IMG, enabled: true, fields: { [BYTES]: H1 } }] }
  const gem = { id: GEM, enabled: true, components: [{ id: CG, type: IMG, enabled: true, fields: { [BYTES]: H1 } }] }
  const definitions = (): Model['definitions'] => [
    { id: IMG, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    {
      id: USER,
      label: 'User',
      fields: [
        { id: PICK, label: 'pick', type: 'asset' },
        { id: BAG, label: 'bag', type: 'asset-list' },
      ],
    },
    {
      id: STEP,
      label: 'Step',
      fields: [
        { id: IMAGES, label: 'images', type: 'image-list' },
        { id: TITLE, label: 'title', type: 'string' },
      ],
    },
  ]
  const heroUse = { id: CH, type: USER, enabled: true, fields: { [PICK]: RING, [BAG]: [RING, GEM] } }
  const hero: Model['entities'][number] = {
    id: HERO,
    enabled: true,
    components: [
      heroUse,
      {
        id: CH2,
        type: STEP,
        enabled: true,
        fields: { [IMAGES]: [{ image: H1, candidate: RING, notes: NOTES }], [TITLE]: 'x' },
      },
    ],
  }
  const model = (entities: Model['entities'] = [hero], assets: Model['assets'] = [ring, gem]): Model => ({
    definitions: definitions(),
    entities,
    assets,
  })
  const fieldsOf = (part: Model, owner = 0, component = 0) => part.entities[owner]?.components[component]?.fields

  it('clears an asset field, a list item, and a candidate and keeps the image and the notes', () => {
    const store = createStore({ model: model() })
    const next = send(store, store.initial, 'store/remove-asset', { asset: RING, clear: true })
    expect(next.assets.map((asset) => asset.id)).toEqual([GEM])
    expect(fieldsOf(next)).toEqual({ [BAG]: [GEM] })
    expect(fieldsOf(next, 0, 1)).toEqual({ [IMAGES]: [{ image: H1, notes: NOTES }], [TITLE]: 'x' })
    expect(frozenDeep(next)).toBe(true)
  })

  it('clears the use in a different asset and keeps its components', () => {
    const sheet = {
      id: SHEET,
      enabled: true,
      components: [{ id: CS, type: USER, enabled: true, fields: { [PICK]: GEM } }],
    }
    const store = createStore({ model: model([hero], [ring, gem, sheet]) })
    const next = send(store, store.initial, 'store/remove-asset', { asset: GEM, clear: true })
    expect(next.assets.map((asset) => asset.id)).toEqual([RING, SHEET])
    expect(next.assets[1]?.components).toHaveLength(1)
    expect(next.assets[1]?.components[0]?.fields).toEqual({})
  })

  it('clears the use in a disabled component', () => {
    const off = { ...hero, components: [{ ...heroUse, enabled: false }] }
    const store = createStore({ model: model([off]) })
    const next = send(store, store.initial, 'store/remove-asset', { asset: RING, clear: true })
    expect(fieldsOf(next)).toEqual({ [BAG]: [GEM] })
    expect(next.entities[0]?.components[0]?.enabled).toBe(false)
  })

  it('keeps [] for the last item of a list', () => {
    const only = { ...hero, components: [{ ...heroUse, fields: { [BAG]: [RING] } }] }
    const store = createStore({ model: model([only]) })
    const next = send(store, store.initial, 'store/remove-asset', { asset: RING, clear: true })
    expect(fieldsOf(next)).toEqual({ [BAG]: [] })
  })

  it('keeps an owner with no use as the same object', () => {
    const door = {
      id: DOOR,
      enabled: true,
      components: [{ id: CD, type: USER, enabled: true, fields: { [PICK]: GEM } }],
    }
    const store = createStore({ model: model([hero, door]) })
    const next = send(store, store.initial, 'store/remove-asset', { asset: RING, clear: true })
    expect(next.entities[1]).toBe(store.initial.entities[1])
    expect(next.entities[0]).not.toBe(store.initial.entities[0])
    expect(next.assets[0]).toBe(store.initial.assets[1])
  })

  it('removes an asset with no use and keeps each owner as the same object', () => {
    const door = {
      id: DOOR,
      enabled: true,
      components: [{ id: CD, type: USER, enabled: true, fields: { [PICK]: RING } }],
    }
    const store = createStore({ model: model([door], [ring, gem]) })
    const next = send(store, store.initial, 'store/remove-asset', { asset: GEM, clear: true })
    expect(next.assets).toEqual([ring])
    expect(next.entities).toEqual(store.initial.entities)
    expect(next.entities[0]).toBe(store.initial.entities[0])
    expect(next.assets[0]).toBe(store.initial.assets[0])
  })

  it('keeps the value of a component field', () => {
    const withReference = {
      ...model(),
      definitions: [
        ...definitions(),
        {
          id: 'ct_5d4c3b2a-1f0e-4d9c-8b8a-7f6e5d4c3b2a',
          label: 'Link',
          fields: [{ id: 'fld_6e5d4c3b-2a1f-4e0d-9c9b-8a7f6e5d4c3b', label: 'to', type: 'component' }],
        },
      ],
      entities: [
        {
          id: DOOR,
          enabled: true,
          components: [
            {
              id: CD,
              type: 'ct_5d4c3b2a-1f0e-4d9c-8b8a-7f6e5d4c3b2a',
              enabled: true,
              fields: { 'fld_6e5d4c3b-2a1f-4e0d-9c9b-8a7f6e5d4c3b': CR },
            },
          ],
        },
      ],
    } as Model
    const store = createStore({ model: withReference })
    const next = send(store, store.initial, 'store/remove-asset', { asset: RING, clear: true })
    expect(next.assets.map((asset) => asset.id)).toEqual([GEM])
    expect(next.entities[0]).toBe(store.initial.entities[0])
  })

  it('refuses a clear that is not a boolean, before the check of the asset ID', () => {
    const store = createStore({ model: model() })
    const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: 7, clear: 'yes' }))
    expect(error.problems).toEqual([{ message: 'The payload has no boolean "clear" key', path: ['payload', 'clear'] }])
  })

  it('refuses a use with clear false and names the entity, the field, and the ID', () => {
    const store = createStore({ model: model() })
    const error = refusal(() => send(store, store.initial, 'store/remove-asset', { asset: RING, clear: false }))
    expect(error.problems).toHaveLength(3)
    expect(error.problems[0]?.message).toContain(`Entity ${HERO} has the field "pick" of "User"`)
    expect(error.problems[0]?.message).toContain(`"${RING}"`)
  })

  it('makes the input with and without options', () => {
    const inputs = storeInputs('product')
    expect(inputs.removeAsset(RING)).toEqual({ type: 'product/remove-asset', payload: { asset: RING } })
    expect(inputs.removeAsset(RING).payload).not.toHaveProperty('clear')
    expect(inputs.removeAsset(RING, {})).toEqual({ type: 'product/remove-asset', payload: { asset: RING } })
    expect(inputs.removeAsset(RING, { clear: true })).toEqual({
      type: 'product/remove-asset',
      payload: { asset: RING, clear: true },
    })
    expect(inputs.removeAsset(RING, { clear: false })).toEqual({
      type: 'product/remove-asset',
      payload: { asset: RING, clear: false },
    })
  })
})

describe('the store and a component-list value', () => {
  const PIPELINE = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const STAGES = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
  const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
  const CP = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

  const model = (value: string[]): Model => ({
    assets: [],
    definitions: [
      { id: PIPELINE, label: 'Pipeline', fields: [{ id: STAGES, label: 'stages', type: 'component-list' }] },
    ],
    entities: [
      {
        id: E,
        enabled: true,
        components: [
          { id: CP, type: PIPELINE, enabled: true, fields: { [STAGES]: value } },
          { id: CA, type: PIPELINE, enabled: true, fields: {} },
        ],
      },
    ],
  })
  const stages = (part: Model) => part.entities[0]?.components[0]?.fields[STAGES]

  it('accepts a correct list in set-field', () => {
    const store = createStore({ model: model([]) })
    const next = send(store, store.initial, 'store/set-field', { component: CP, field: STAGES, value: [CA, CP] })
    expect(stages(next)).toEqual([CA, CP])
  })

  it('applies a removal of a named component, and keeps the value', () => {
    const store = createStore({ model: model([CA]) })
    const next = send(store, store.initial, 'store/remove-component', { component: CA })
    expect(next.entities[0]?.components.map((component) => component.id)).toEqual([CP])
    expect(stages(next)).toEqual([CA])
  })

  it.each([
    ['one ID two times', [CA, CA]],
    ['not a list', CA],
  ])('refuses a set-field with a value that is %s', (_name, value) => {
    const store = createStore({ model: model([]) })
    const error = refusal(() => send(store, store.initial, 'store/set-field', { component: CP, field: STAGES, value }))
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.message).toContain('"stages"')
  })
})
