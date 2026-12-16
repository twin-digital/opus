import { describe, expect, it } from 'vitest'
import { modelProblemThing } from './problem-thing.js'

const CT = 'ct_00000000-0000-4000-8000-000000000001'
const F1 = 'fld_00000000-0000-4000-8000-000000000001'
const F2 = 'fld_00000000-0000-4000-8000-000000000002'
const E = 'e_00000000-0000-4000-8000-000000000001'
const A = 'a_00000000-0000-4000-8000-000000000001'
const C = 'c_00000000-0000-4000-8000-000000000001'
const C2 = 'c_00000000-0000-4000-8000-000000000002'

const data = {
  definitions: [
    {
      id: CT,
      label: 'Health',
      fields: [
        { id: F1, label: 'Max', type: 'number' },
        { id: F2, type: 'number' },
      ],
    },
    { id: 'ct_nolabel-xxxxxxxx', fields: [] },
  ],
  entities: [
    {
      id: E,
      enabled: true,
      components: [
        { id: C, type: CT, enabled: true, fields: { [F1]: 'x' } },
        { id: C2, type: 'ct_00000000-0000-4000-8000-000000000009', enabled: true, fields: {} },
      ],
    },
  ],
  assets: [{ id: A, enabled: true, components: [{ id: C, type: CT, enabled: true, fields: { [F1]: 'x' } }] }],
}

describe('modelProblemThing', () => {
  it('gives an entity', () => {
    expect(modelProblemThing(data, ['entities', 0, 'enabled'])).toEqual({
      kind: 'entity',
      entity: E,
      label: 'Entity e_00000000',
    })
    expect(modelProblemThing(data, ['entities', 0])).toMatchObject({ kind: 'entity' })
    expect(modelProblemThing(data, ['entities', 0, 'components'])).toMatchObject({ kind: 'entity' })
  })

  it('gives the second owner for the path of a duplicate ID', () => {
    const E2 = 'e_22222222-0000-4000-8000-000000000002'
    const A2 = 'a_22222222-0000-4000-8000-000000000002'
    const two = {
      ...data,
      entities: [...data.entities, { id: E2, enabled: true, components: [] }],
      assets: [...data.assets, { id: A2, enabled: true, components: [] }],
    }
    expect(modelProblemThing(two, ['entities', 1])).toEqual({ kind: 'entity', entity: E2, label: 'Entity e_22222222' })
    expect(modelProblemThing(two, ['assets', 1])).toEqual({ kind: 'asset', asset: A2, label: 'Asset a_22222222' })
  })

  it('gives a component with the label of its component type', () => {
    expect(modelProblemThing(data, ['entities', 0, 'components', 0, 'enabled'])).toEqual({
      kind: 'component',
      entity: E,
      component: C,
      componentType: CT,
      label: 'Entity e_00000000 · Health',
    })
  })

  it('gives a field with the label of its field', () => {
    expect(modelProblemThing(data, ['entities', 0, 'components', 0, 'fields', F1])).toEqual({
      kind: 'field',
      entity: E,
      component: C,
      componentType: CT,
      field: F1,
      label: 'Entity e_00000000 · Health · Max',
    })
  })

  it('gives the short ID for a label that is missing', () => {
    expect(modelProblemThing(data, ['entities', 0, 'components', 0, 'fields', F2])).toMatchObject({
      label: 'Entity e_00000000 · Health · fld_000000',
    })
    expect(modelProblemThing(data, ['entities', 0, 'components', 1, 'type'])).toMatchObject({
      kind: 'component',
      label: 'Entity e_00000000 · ct_0000000',
    })
    expect(modelProblemThing(data, ['entities', 0, 'components', 0, 'fields', 'unknown-field-id'])).toMatchObject({
      kind: 'field',
      field: 'unknown-field-id',
      label: 'Entity e_00000000 · Health · unknown-fi',
    })
  })

  it('gives a component type, and a component type with a field', () => {
    expect(modelProblemThing(data, ['definitions', 0, 'label'])).toEqual({
      kind: 'component-type',
      componentType: CT,
      label: 'Health',
    })
    expect(modelProblemThing(data, ['definitions', 0, 'fields', 0, 'type'])).toEqual({
      kind: 'component-type',
      componentType: CT,
      field: F1,
      label: 'Health · Max',
    })
    expect(modelProblemThing(data, ['definitions', 0, 'fields', 1])).toMatchObject({
      field: F2,
      label: 'Health · fld_000000',
    })
    expect(modelProblemThing(data, ['definitions', 1])).toEqual({
      kind: 'component-type',
      componentType: 'ct_nolabel-xxxxxxxx',
      label: 'ct_nolabel',
    })
  })

  it('gives an asset, with a component, and with a field', () => {
    expect(modelProblemThing(data, ['assets', 0, 'id'])).toEqual({ kind: 'asset', asset: A, label: 'Asset a_00000000' })
    expect(modelProblemThing(data, ['assets', 0, 'components', 0, 'enabled'])).toEqual({
      kind: 'asset',
      asset: A,
      component: C,
      componentType: CT,
      label: 'Asset a_00000000 · Health',
    })
    expect(modelProblemThing(data, ['assets', 0, 'components', 0, 'fields', F1])).toEqual({
      kind: 'asset',
      asset: A,
      component: C,
      componentType: CT,
      field: F1,
      label: 'Asset a_00000000 · Health · Max',
    })
  })

  it.each([
    ['an empty path', []],
    ['a path that names no ID', ['x']],
    ['a key of the model that is not a list', ['foo', 0]],
    ['an index that is not a number', ['entities', 'a']],
    ['an index past the end', ['entities', 5]],
    ['a negative index', ['entities', -1]],
    ['a component index past the end', ['entities', 0, 'components', 7]],
    ['a definition index past the end', ['definitions', 9]],
    ['a field index past the end', ['definitions', 0, 'fields', 9]],
    ['a path that stops at the list', ['entities']],
  ])('gives no thing for %s', (_name, path) => {
    expect(modelProblemThing(data, path)).toBeUndefined()
  })

  it.each([
    ['null', null],
    ['a text', 'x'],
    ['a list', []],
    ['a number', 3],
    ['an object with a list that is not a list', { entities: 5 }],
    ['a list with an item that is not an object', { entities: [3] }],
    ['an entity with no ID', { entities: [{ components: [] }] }],
    ['an entity with an ID that is not a text', { entities: [{ id: 7 }] }],
    ['an entity with an empty ID', { entities: [{ id: '' }] }],
  ])('gives no thing when the data is %s', (_name, raw) => {
    expect(modelProblemThing(raw, ['entities', 0])).toBeUndefined()
  })

  it('gives no thing for a component that is not an object, and gives the entity for no components list', () => {
    expect(
      modelProblemThing({ entities: [{ id: E, components: [4] }] }, ['entities', 0, 'components', 0]),
    ).toBeUndefined()
    expect(
      modelProblemThing({ entities: [{ id: E, components: 5 }] }, ['entities', 0, 'components', 0]),
    ).toBeUndefined()
    expect(modelProblemThing({ entities: [{ id: E }] }, ['entities', 0, 'components'])).toMatchObject({
      kind: 'entity',
    })
  })

  it('works when definitions are missing or damaged', () => {
    const raw = { entities: [{ id: E, components: [{ id: C, type: CT, fields: { [F1]: 1 } }] }] }
    expect(modelProblemThing(raw, ['entities', 0, 'components', 0, 'fields', F1])).toMatchObject({
      label: 'Entity e_00000000 · ct_0000000 · fld_000000',
    })
    const odd = { definitions: [3, { id: CT, label: 5, fields: 'x' }], ...raw }
    expect(modelProblemThing(odd, ['entities', 0, 'components', 0])).toMatchObject({
      label: 'Entity e_00000000 · ct_0000000',
    })
  })

  it('gives a component with no component type when the type is not an ID', () => {
    const raw = { entities: [{ id: E, components: [{ id: C, type: 5 }] }] }
    expect(modelProblemThing(raw, ['entities', 0, 'components', 0])).toEqual({
      kind: 'component',
      entity: E,
      component: C,
      label: 'Entity e_00000000',
    })
  })

  it('gives a component type with no field for a field with no ID', () => {
    const raw = { definitions: [{ id: CT, label: 'H', fields: [{ label: 'x' }] }] }
    expect(modelProblemThing(raw, ['definitions', 0, 'fields', 0, 'id'])).toEqual({
      kind: 'component-type',
      componentType: CT,
      label: 'H',
    })
  })

  it('cuts a label to 300 characters', () => {
    const raw = { definitions: [{ id: CT, label: 'L'.repeat(400), fields: [] }] }
    const thing = modelProblemThing(raw, ['definitions', 0])
    expect(thing?.label).toHaveLength(300)
    expect(thing?.label.endsWith('…')).toBe(true)
  })

  it('gives no thing for an ID of more than 200 characters', () => {
    expect(modelProblemThing({ entities: [{ id: 'e'.repeat(201) }] }, ['entities', 0])).toBeUndefined()
  })

  it('does not read a member that the prototype gives', () => {
    expect(modelProblemThing({}, ['constructor', 0])).toBeUndefined()
  })
})

describe('modelProblemThing with a named entity', () => {
  const NT = 'ct_00000000-0000-4000-8000-0000000000aa'
  const NF = 'fld_00000000-0000-4000-8000-0000000000aa'
  const withName = (value: unknown, extra: Record<string, unknown> = {}) => ({
    definitions: [...data.definitions, { id: NT, label: 'Name', fields: [{ id: NF, label: 'Name', type: 'string' }] }],
    entities: [
      {
        id: E,
        enabled: true,
        components: [
          { id: C, type: CT, enabled: true, fields: { [F1]: 'x' } },
          { id: C2, type: NT, enabled: true, fields: { [NF]: value } },
        ],
      },
    ],
    assets: data.assets,
    ...extra,
  })

  it('starts the label of a field with the name and the short ID', () => {
    expect(modelProblemThing(withName('Gold coin'), ['entities', 0, 'components', 0, 'fields', F1])).toEqual({
      kind: 'field',
      entity: E,
      component: C,
      componentType: CT,
      field: F1,
      label: 'Gold coin (e_00000000) · Health · Max',
    })
  })

  it('names the entity and the component', () => {
    expect(modelProblemThing(withName(' Gold coin '), ['entities', 0])?.label).toBe('Gold coin (e_00000000)')
    expect(modelProblemThing(withName('Gold coin'), ['entities', 0, 'components', 0, 'type'])?.label).toBe(
      'Gold coin (e_00000000) · Health',
    )
  })

  it('keeps Entity <short ID> for an entity with no Name field', () => {
    expect(modelProblemThing(data, ['entities', 0, 'components', 0, 'fields', F1])?.label).toBe(
      'Entity e_00000000 · Health · Max',
    )
  })

  it.each([5, '   ', null, true, { a: 1 }, ['x']])('gives no name for the Name value %j', (value) => {
    expect(modelProblemThing(withName(value), ['entities', 0])?.label).toBe('Entity e_00000000')
  })

  it('gives no name when components is not a list', () => {
    const raw = withName('Gold coin')
    expect(modelProblemThing({ ...raw, entities: [{ id: E, components: 'x' }] }, ['entities', 0])?.label).toBe(
      'Entity e_00000000',
    )
    expect(modelProblemThing({ ...raw, entities: [{ id: E, components: { 0: {} } }] }, ['entities', 0])?.label).toBe(
      'Entity e_00000000',
    )
  })

  it('gives no name when definitions is not a list', () => {
    const raw = withName('Gold coin')
    expect(modelProblemThing({ ...raw, definitions: 'x' }, ['entities', 0])?.label).toBe('Entity e_00000000')
    expect(modelProblemThing({ ...raw, definitions: { 0: {} } }, ['entities', 0])?.label).toBe('Entity e_00000000')
  })

  it('gives no name for a type with fields that is not a list or an item that is not an object', () => {
    const raw = withName('Gold coin')
    const bad = [null, 'x', { id: NT, label: 'Name', fields: 'x' }]
    expect(modelProblemThing({ ...raw, definitions: bad }, ['entities', 0])?.label).toBe('Entity e_00000000')
    const parts = { ...raw, entities: [{ id: E, components: [null, 'x', { type: NT, fields: 'x' }] }] }
    expect(modelProblemThing(parts, ['entities', 0])?.label).toBe('Entity e_00000000')
  })

  it('cuts a long name with the label limit', () => {
    const thing = modelProblemThing(withName('N'.repeat(400)), ['entities', 0])
    expect(thing?.label).toHaveLength(300)
    expect(thing?.label.endsWith('…')).toBe(true)
  })

  it('does not change the label of an asset', () => {
    const raw = withName('Gold coin', {
      assets: [{ id: A, enabled: true, components: [{ id: C2, type: NT, enabled: true, fields: { [NF]: 'Gold' } }] }],
    })
    expect(modelProblemThing(raw, ['assets', 0])?.label).toBe('Asset a_00000000')
  })
})
