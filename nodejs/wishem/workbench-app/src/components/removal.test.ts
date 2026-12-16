import type { Component, ComponentOwner, ComponentTypeDefinition, Model, ReferenceScope } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { assetRemoval, componentRemoval, entityRemoval, hasImpact } from './removal.js'

const NAME = 'fld_00000000-0000-4000-8000-000000000001'
const TO = 'fld_00000000-0000-4000-8000-000000000002'
const LIST = 'fld_00000000-0000-4000-8000-000000000003'
const TARGET = 'fld_00000000-0000-4000-8000-000000000004'
const LINK = 'ct_00000000-0000-4000-8000-000000000011'
const GEN = 'ct_00000000-0000-4000-8000-000000000012'

const E1 = 'e_00000000-0000-4000-8000-000000000101'
const E2 = 'e_00000000-0000-4000-8000-000000000102'
const E3 = 'e_00000000-0000-4000-8000-000000000103'
const A1 = 'a_00000000-0000-4000-8000-000000000201'
const C1 = 'c_00000000-0000-4000-8000-000000000301'
const C2 = 'c_00000000-0000-4000-8000-000000000302'
const C3 = 'c_00000000-0000-4000-8000-000000000303'
const C4 = 'c_00000000-0000-4000-8000-000000000304'
const C5 = 'c_00000000-0000-4000-8000-000000000305'

const definitions: ComponentTypeDefinition[] = [
  {
    id: LINK,
    label: 'Link',
    fields: [
      { id: NAME, label: 'name', type: 'string' },
      { id: TO, label: 'to', type: 'reference' },
      { id: LIST, label: 'all', type: 'reference-list' },
    ],
  },
  { id: GEN, label: 'Gen', fields: [{ id: TARGET, label: 'target', type: 'component' }] },
]

const component = (id: string, type: string, fields: Component['fields']): Component => ({
  id,
  type,
  enabled: true,
  fields,
})
const owner = (id: string, components: Component[]): ComponentOwner => ({ id, enabled: true, components })
const model = (entities: ComponentOwner[], assets: ComponentOwner[] = []): Model => ({
  definitions,
  entities,
  assets,
})
const scopeOf = (product: Model, workbench?: Model): ReferenceScope => [
  { store: 'product', model: product },
  ...(workbench === undefined ? [] : [{ store: 'store', model: workbench }]),
]

describe('entityRemoval', () => {
  it('counts each own key of the fields of each component of the entity', () => {
    const product = model([
      owner(E1, [component(C1, LINK, { [NAME]: 'one', [TO]: E2 }), component(C2, GEN, {})]),
      owner(E2, [component(C3, LINK, { [NAME]: 'two' })]),
    ])
    const impact = entityRemoval(scopeOf(product), 'product', E1)
    expect(impact).toEqual({ values: 2, blocking: [], broken: [], cleared: [] })
    expect(hasImpact(impact)).toBe(true)
  })

  it('has no impact for an entity with no value', () => {
    const impact = entityRemoval(scopeOf(model([owner(E1, [component(C1, GEN, {})])])), 'product', E1)
    expect(impact).toEqual({ values: 0, blocking: [], broken: [], cleared: [] })
    expect(hasImpact(impact)).toBe(false)
  })

  it('has no impact for an unknown entity', () => {
    expect(hasImpact(entityRemoval(scopeOf(model([])), 'product', E1))).toBe(false)
  })

  it('blocks on a reference value of a different entity', () => {
    const product = model([
      owner(E1, [component(C1, LINK, { [NAME]: 'one' })]),
      owner(E2, [component(C2, LINK, { [NAME]: 'two', [TO]: E1 })]),
    ])
    const impact = entityRemoval(scopeOf(product), 'product', E1)
    expect(impact.blocking).toEqual([
      {
        store: 'product',
        ownerKind: 'entity',
        owner: E2,
        ownerText: 'two · e_00000000',
        component: C2,
        field: TO,
        fieldLabel: 'to',
      },
    ])
    expect(hasImpact(impact)).toBe(true)
  })

  it('numbers the holder text of entities with no name', () => {
    const product = model([
      owner(E1, []),
      owner(E2, [component(C2, LINK, { [TO]: E1 })]),
      owner(E3, [component(C3, LINK, { [TO]: E1 })]),
    ])
    const { blocking } = entityRemoval(scopeOf(product), 'product', E1)
    expect(blocking.map(({ ownerText }) => ownerText)).toEqual(['Link · e_00000000', 'Link 2 · e_00000000'])
  })

  it('blocks once on each item of a reference-list that names the entity', () => {
    const product = model([
      owner(E1, []),
      owner(E2, [component(C2, LINK, { [LIST]: [E3, E1] })]),
      owner(E3, [component(C3, LINK, { [LIST]: [E1] })]),
    ])
    const impact = entityRemoval(scopeOf(product), 'product', E1)
    expect(impact.blocking.map(({ owner: o, field }) => [o, field])).toEqual([
      [E2, LIST],
      [E3, LIST],
    ])
  })

  it('does not block on a value of the entity itself', () => {
    const product = model([owner(E1, [component(C1, LINK, { [TO]: E1, [LIST]: [E1] })])])
    const impact = entityRemoval(scopeOf(product), 'product', E1)
    expect(impact).toEqual({ values: 2, blocking: [], broken: [], cleared: [] })
  })

  it('does not block on a reference in the other model', () => {
    const product = model([owner(E1, [])])
    const workbench = model([owner(E2, [component(C2, LINK, { [TO]: E1 })])])
    expect(entityRemoval(scopeOf(product, workbench), 'product', E1).blocking).toEqual([])
  })

  it('names an asset that holds a reference with its asset text', () => {
    const product = model([owner(E1, [])], [owner(A1, [component(C4, LINK, { [NAME]: 'ring', [TO]: E1 })])])
    const [holder] = entityRemoval(scopeOf(product), 'product', E1).blocking
    expect(holder).toMatchObject({ ownerKind: 'asset', owner: A1, ownerText: 'ring · a_00000000' })
  })

  it('lists a component value of the other model as broken', () => {
    const product = model([owner(E1, [component(C1, LINK, {})])])
    const workbench = model([owner(E2, [component(C2, GEN, { [TARGET]: C1 })])])
    const impact = entityRemoval(scopeOf(product, workbench), 'product', E1)
    expect(impact.broken).toEqual([
      {
        store: 'store',
        ownerKind: 'entity',
        owner: E2,
        ownerText: 'Gen · e_00000000',
        component: C2,
        field: TARGET,
        fieldLabel: 'target',
      },
    ])
    expect(impact.values).toBe(0)
  })

  it('does not list a component value in a removed component as broken', () => {
    const product = model([owner(E1, [component(C1, LINK, {}), component(C2, GEN, { [TARGET]: C1 })])])
    expect(entityRemoval(scopeOf(product), 'product', E1)).toEqual({ values: 1, blocking: [], broken: [], cleared: [] })
  })

  it('lists a broken value in the same model for a different entity', () => {
    const product = model([owner(E1, [component(C1, LINK, {})]), owner(E2, [component(C2, GEN, { [TARGET]: C1 })])])
    expect(entityRemoval(scopeOf(product), 'product', E1).broken.map(({ owner: o }) => o)).toEqual([E2])
  })
})

describe('componentRemoval', () => {
  it('counts the values of the component only', () => {
    const product = model([
      owner(E1, [component(C1, LINK, { [NAME]: 'one', [TO]: E2 }), component(C2, LINK, { [NAME]: 'x' })]),
    ])
    expect(componentRemoval(scopeOf(product), 'product', C1)).toEqual({
      values: 2,
      blocking: [],
      broken: [],
      cleared: [],
    })
  })

  it('has no blocking field, even for a reference to its entity', () => {
    const product = model([owner(E1, [component(C1, LINK, {}), component(C2, LINK, { [TO]: E1 })])])
    expect(componentRemoval(scopeOf(product), 'product', C1).blocking).toEqual([])
  })

  it('lists a component value of the other model as broken, and one of the same component as not', () => {
    const product = model([owner(E1, [component(C1, GEN, { [TARGET]: C1 })])])
    const workbench = model([owner(E2, [component(C2, GEN, { [TARGET]: C1 })])])
    const impact = componentRemoval(scopeOf(product, workbench), 'product', C1)
    expect(impact.broken.map(({ component: c, store }) => [c, store])).toEqual([[C2, 'store']])
  })

  it('does not count a component value under a field that the definition lacks', () => {
    const workbench = model([owner(E2, [component(C2, GEN, { [NAME]: C1 })])])
    const product = model([owner(E1, [component(C1, LINK, {})])])
    expect(componentRemoval(scopeOf(product, workbench), 'product', C1).broken).toEqual([])
  })

  it('uses the store of the removed component, and has no impact for an unknown component', () => {
    const product = model([owner(E1, [component(C1, LINK, { [NAME]: 'a' })])])
    expect(componentRemoval(scopeOf(product), 'store', C1)).toEqual({
      values: 0,
      blocking: [],
      broken: [],
      cleared: [],
    })
    expect(hasImpact(componentRemoval(scopeOf(product), 'product', C5))).toBe(false)
  })

  it('uses the owner of a component in an asset for the count', () => {
    const product = model([], [owner(A1, [component(C4, LINK, { [NAME]: 'a', [TO]: E1 })])])
    expect(componentRemoval(scopeOf(product), 'product', C4).values).toBe(2)
  })
})

const PIC = 'fld_00000000-0000-4000-8000-000000000005'
const PICS = 'fld_00000000-0000-4000-8000-000000000006'
const CAND = 'fld_00000000-0000-4000-8000-000000000007'
const USER = 'ct_00000000-0000-4000-8000-000000000013'
const A2 = 'a_00000000-0000-4000-8000-000000000202'
const userDefinitions: ComponentTypeDefinition[] = [
  ...definitions,
  {
    id: USER,
    label: 'User',
    fields: [
      { id: PIC, label: 'sprite', type: 'asset' },
      { id: PICS, label: 'sprites', type: 'asset-list' },
      { id: CAND, label: 'images', type: 'image-list' },
    ],
  },
]
const withUsers = (entities: ComponentOwner[], assets: ComponentOwner[] = []): Model => ({
  definitions: userDefinitions,
  entities,
  assets,
})

describe('assetRemoval', () => {
  it('has no use for an asset that nothing names', () => {
    const product = withUsers([owner(E1, [component(C1, USER, {})])], [owner(A1, [component(C4, USER, {})])])
    const impact = assetRemoval(scopeOf(product), 'product', A1)
    expect(impact.cleared).toEqual([])
    expect(impact.blocking).toEqual([])
  })

  it('lists one holder for each asset value', () => {
    const product = withUsers(
      [owner(E1, [component(C1, USER, { [PIC]: A1 })]), owner(E2, [component(C2, USER, { [PIC]: A1 })])],
      [owner(A1, [component(C4, GEN, {})])],
    )
    const impact = assetRemoval(scopeOf(product), 'product', A1)
    expect(impact.cleared.map(({ owner: o, field }) => [o, field])).toEqual([
      [E1, PIC],
      [E2, PIC],
    ])
    expect(impact.cleared[0]).toMatchObject({ ownerKind: 'entity', fieldLabel: 'sprite', store: 'product' })
  })

  it('lists one holder for each item of an asset-list, also a repeated item', () => {
    const product = withUsers(
      [owner(E1, [component(C1, USER, { [PICS]: [A1, A2, A1] })])],
      [owner(A1, []), owner(A2, [])],
    )
    expect(assetRemoval(scopeOf(product), 'product', A1).cleared).toHaveLength(2)
  })

  it('lists an image-list item by its candidate', () => {
    const product = withUsers(
      [
        owner(E1, [
          component(C1, USER, {
            [CAND]: [
              { image: 'sha256-1', candidate: A1, notes: {} },
              { image: 'sha256-2', candidate: A2, notes: {} },
            ],
          }),
        ]),
      ],
      [owner(A1, []), owner(A2, [])],
    )
    const impact = assetRemoval(scopeOf(product), 'product', A1)
    expect(impact.cleared.map(({ field }) => field)).toEqual([CAND])
  })

  it('lists a use in an asset with the owner kind asset', () => {
    const product = withUsers([], [owner(A1, []), owner(A2, [component(C5, USER, { [PIC]: A1 })])])
    const [holder] = assetRemoval(scopeOf(product), 'product', A1).cleared
    expect(holder).toMatchObject({ ownerKind: 'asset', owner: A2 })
  })

  it('lists a component value of the other store that names a component of the asset as broken', () => {
    const product = withUsers([], [owner(A1, [component(C4, GEN, {})])])
    const workbench = model([owner(E2, [component(C2, GEN, { [TARGET]: C4 })])])
    const impact = assetRemoval(scopeOf(product, workbench), 'product', A1)
    expect(impact.broken.map(({ store, component: c }) => [store, c])).toEqual([['store', C2]])
    expect(impact.cleared).toEqual([])
  })

  it('has an empty cleared list for an entity and a component removal', () => {
    const product = model([owner(E1, [component(C1, GEN, {})])])
    expect(entityRemoval(scopeOf(product), 'product', E1).cleared).toEqual([])
    expect(componentRemoval(scopeOf(product), 'product', C1).cleared).toEqual([])
  })
})
