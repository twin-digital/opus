import type { Component, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import type { CollectedView, ViewTable } from './collect-views.js'
import { findHolds } from './hold.js'

const CT_LIST = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const CT_PLAIN = 'ct_bbbbbbbb-0000-4000-8000-000000000002'
const FLD_FIRST = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const FLD_PLAIN_NEXT = 'fld_bbbbbbbb-0000-4000-8000-000000000012'
const A = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const B = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const C = 'e_aaaaaaaa-0000-4000-8000-000000000023'

const componentIds = new Map<string, string>()

/**
 * A stable component ID for one component type of one entity.
 */
const cid = (entity: string, type: string): string => {
  const key = `${entity}|${type}`
  const known = componentIds.get(key)
  if (known !== undefined) {
    return known
  }
  const id = `c_00000000-0000-4000-8000-${String(componentIds.size + 1).padStart(12, '0')}`
  componentIds.set(key, id)
  return id
}

const comp = (entity: string, type: string, fields: Component['fields'] = {}): Component => ({
  id: cid(entity, type),
  type,
  enabled: true,
  fields,
})

const entry = (sidecar: string, componentType: string, props: Record<string, string> = {}): CollectedView => ({
  sidecar,
  componentType,
  props,
  view: () => null,
})
const views = (...items: CollectedView[]): ViewTable => new Map(items.map((item) => [item.componentType, item]))
const withView = views(
  entry('List.view.json', CT_LIST, { first: FLD_FIRST, cards: 'fld_aaaaaaaa-0000-4000-8000-000000000031' }),
)

/**
 * Each entity has a `List` component that names the entity given for it, or no field.
 */
const model = (refs: Record<string, string | undefined>): Model => ({
  assets: [],
  definitions: [
    { id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'reference' }] },
    { id: CT_PLAIN, label: 'Plain', fields: [{ id: FLD_PLAIN_NEXT, label: 'next', type: 'reference' }] },
  ],
  entities: Object.entries(refs).map(([id, ref]) => ({
    id,
    enabled: true,
    components: [comp(id, CT_LIST, ref === undefined ? {} : { [FLD_FIRST]: ref })],
  })),
})

describe('findHolds', () => {
  describe('the prop map', () => {
    it('holds the entity of a field that the map names under a name that is not its label', () => {
      const named = views(entry('List.view.json', CT_LIST, { child: FLD_FIRST }))

      expect([...findHolds(named, model({ [A]: B, [B]: undefined })).held]).toEqual([B])
    })

    it('holds nothing for a reference field that the map does not name', () => {
      const unnamed = views(entry('List.view.json', CT_LIST, {}))

      expect([...findHolds(unnamed, model({ [A]: B, [B]: undefined })).held]).toEqual([])
    })

    it('holds nothing for a name whose field the definition does not have', () => {
      const ghost = views(entry('List.view.json', CT_LIST, { child: 'fld_aaaaaaaa-0000-4000-8000-0000000000ff' }))

      expect([...findHolds(ghost, model({ [A]: B, [B]: undefined })).held]).toEqual([])
    })

    it('gives one cycle for two names of one field', () => {
      const twice = views(entry('List.view.json', CT_LIST, { first: FLD_FIRST, again: FLD_FIRST }))

      expect(findHolds(twice, model({ [A]: A })).cycles).toHaveLength(1)
    })

    it('keeps the holds after a new label', () => {
      const named = views(entry('List.view.json', CT_LIST, { first: FLD_FIRST }))
      const relabeled: Model = {
        ...model({ [A]: B, [B]: undefined }),
        definitions: [{ id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: '???', type: 'reference' }] }],
      }

      expect([...findHolds(named, relabeled).held]).toEqual([B])
    })
  })

  it('holds the entity that a reference of a component with a view names', () => {
    const { held, cycles } = findHolds(withView, model({ [A]: B, [B]: undefined }))
    expect([...held]).toEqual([B])
    expect(cycles).toEqual([])
  })

  it('holds no entity for a reference in a component type with no view', () => {
    const plain: Model = {
      ...model({ [A]: undefined, [B]: undefined }),
      entities: [
        { id: A, enabled: true, components: [comp(A, CT_PLAIN, { [FLD_PLAIN_NEXT]: B })] },
        { id: B, enabled: true, components: [comp(B, CT_LIST)] },
      ],
    }
    expect([...findHolds(withView, plain).held]).toEqual([])
  })

  it('holds no entity for a reference in a component type that has a view and no definition', () => {
    const noDefinition: Model = { ...model({ [A]: B, [B]: undefined }), definitions: [] }
    expect([...findHolds(withView, noDefinition).held]).toEqual([])
  })

  it('holds no entity for a model with no references', () => {
    expect([...findHolds(withView, model({ [A]: undefined, [B]: undefined })).held]).toEqual([])
  })

  it('gives a cycle and no held entity for an entity that names itself', () => {
    const { held, cycles } = findHolds(withView, model({ [A]: A }))
    expect([...held]).toEqual([])
    expect(cycles).toEqual([
      { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_FIRST, holder: A, entity: A },
    ])
  })

  it('holds an entity once for two holders', () => {
    const { held, cycles } = findHolds(withView, model({ [A]: C, [B]: C, [C]: undefined }))
    expect([...held]).toEqual([C])
    expect(cycles).toEqual([])
  })

  it('gives the reference that closes a cycle under a root', () => {
    const { held, cycles } = findHolds(withView, model({ [C]: A, [A]: B, [B]: A }))
    expect([...held].sort()).toEqual([A, B])
    expect(cycles).toEqual([
      { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_FIRST, holder: B, entity: A },
    ])
  })

  it('gives one cycle for two entities that hold each other with no root', () => {
    const { held, cycles } = findHolds(withView, model({ [A]: B, [B]: A }))
    expect([...held].sort()).toEqual([A, B])
    expect(cycles).toEqual([
      { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_FIRST, holder: B, entity: A },
    ])
  })

  it('holds no entity for a field that is not a reference and has the ID of an entity', () => {
    const text: Model = {
      assets: [],
      definitions: [{ id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'string' }] }],
      entities: [
        { id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] },
        { id: B, enabled: true, components: [comp(B, CT_LIST)] },
      ],
    }
    expect([...findHolds(withView, text).held]).toEqual([])
  })

  it('holds no entity for an asset field that has the ID of an entity', () => {
    const asset: Model = {
      assets: [],
      definitions: [{ id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'asset' }] }],
      entities: [
        { id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] },
        { id: B, enabled: true, components: [comp(B, CT_LIST)] },
      ],
    }
    const { held, cycles } = findHolds(withView, asset)
    expect([...held]).toEqual([])
    expect(cycles).toEqual([])
  })

  it('holds no entity for a component field', () => {
    const target: Model = {
      assets: [],
      definitions: [{ id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'component' }] }],
      entities: [
        { id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] },
        { id: B, enabled: true, components: [comp(B, CT_LIST)] },
      ],
    }
    const { held, cycles } = findHolds(withView, target)
    expect([...held]).toEqual([])
    expect(cycles).toEqual([])
  })

  it('holds no entity for a bytes field', () => {
    const bytes: Model = {
      assets: [],
      definitions: [{ id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'bytes' }] }],
      entities: [{ id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] }],
    }
    expect([...findHolds(withView, bytes).held]).toEqual([])
  })

  it('holds no entity for a reference of a component of an asset', () => {
    const base = model({ [A]: undefined, [B]: undefined })
    const withAsset: Model = {
      ...base,
      assets: [
        {
          id: 'a_11111111-1111-4111-8111-111111111111',
          enabled: true,
          components: [comp('x', CT_LIST, { [FLD_FIRST]: B })],
        },
      ],
    }
    const { held, cycles } = findHolds(withView, withAsset)
    expect([...held]).toEqual([])
    expect(cycles).toEqual([])
  })

  it('gives one cycle when two paths reach the same cycle', () => {
    const FLD_SECOND = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
    const D = 'e_aaaaaaaa-0000-4000-8000-000000000024'
    const refs = (holder: string, first: string, second?: string): Component[] => [
      comp(holder, CT_LIST, { [FLD_FIRST]: first, ...(second === undefined ? {} : { [FLD_SECOND]: second }) }),
    ]
    const diamond: Model = {
      assets: [],
      definitions: [
        {
          id: CT_LIST,
          label: 'List',
          fields: [
            { id: FLD_FIRST, label: 'first', type: 'reference' },
            { id: FLD_SECOND, label: 'second', type: 'reference' },
          ],
        },
      ],
      entities: [
        { id: A, enabled: true, components: refs(A, B, C) },
        { id: B, enabled: true, components: refs(B, D) },
        { id: C, enabled: true, components: refs(C, D) },
        { id: D, enabled: true, components: refs(D, B) },
      ],
    }

    expect(findHolds(withView, diamond).cycles).toEqual([
      { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_FIRST, holder: D, entity: B },
    ])
  })

  it('starts at an entity that is not held, also when it comes after the cycle in the model', () => {
    const { cycles } = findHolds(withView, model({ [B]: A, [A]: B, [C]: A }))
    expect(cycles).toEqual([
      { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_FIRST, holder: B, entity: A },
    ])
  })

  it('gives the cycles in the order of the entities', () => {
    const { cycles } = findHolds(withView, model({ [A]: A, [B]: B }))
    expect(cycles.map((cycle) => cycle.holder)).toEqual([A, B])
  })

  it('ignores a reference to an entity that the model does not have', () => {
    const { held, cycles } = findHolds(withView, model({ [A]: B }))
    expect([...held]).toEqual([])
    expect(cycles).toEqual([])
  })

  describe('a reference-list field', () => {
    const FLD_CARDS = 'fld_aaaaaaaa-0000-4000-8000-000000000031'
    const deck = (cards: string[] | undefined, componentType = CT_LIST): Model => ({
      assets: [],
      definitions: [
        { id: componentType, label: 'Deck', fields: [{ id: FLD_CARDS, label: 'cards', type: 'reference-list' }] },
      ],
      entities: [
        {
          id: A,
          enabled: true,
          components: [comp(A, componentType, cards === undefined ? {} : { [FLD_CARDS]: cards })],
        },
        { id: B, enabled: true, components: [] },
        { id: C, enabled: true, components: [] },
      ],
    })

    it('holds each item of a list', () => {
      const { held, cycles } = findHolds(withView, deck([B, C]))
      expect([...held].sort()).toEqual([B, C])
      expect(cycles).toEqual([])
    })

    it('holds nothing for an empty list or an omitted field', () => {
      expect([...findHolds(withView, deck([])).held]).toEqual([])
      expect([...findHolds(withView, deck(undefined)).held]).toEqual([])
    })

    it('gives a cycle, and no hold of the holder, for a list that names its holder', () => {
      const { held, cycles } = findHolds(withView, deck([B, A]))
      expect([...held]).toEqual([B])
      expect(cycles).toEqual([
        { sidecar: 'List.view.json', componentType: CT_LIST, field: FLD_CARDS, holder: A, entity: A },
      ])
    })

    it('holds nothing for a list in a component type with no view', () => {
      expect([...findHolds(withView, deck([B, C], CT_PLAIN)).held]).toEqual([])
    })
  })

  describe('two components of one type', () => {
    const second = (ref?: string): Component => ({
      id: 'c_00000000-0000-4000-8000-0000000000b2',
      type: CT_LIST,
      enabled: true,
      fields: ref === undefined ? {} : { [FLD_FIRST]: ref },
    })
    const twin = (extra: Component): Model => ({
      ...model({ [A]: B, [B]: undefined }),
      entities: [
        { id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] },
        { id: B, enabled: true, components: [comp(B, CT_LIST), extra] },
        { id: C, enabled: true, components: [] },
      ],
    })

    it('holds the entity that the second component names', () => {
      expect([...findHolds(withView, twin(second(C))).held].sort()).toEqual([B, C])
    })

    it('gives one cycle for each component that closes a cycle', () => {
      const cyclic: Model = {
        ...model({}),
        entities: [
          { id: A, enabled: true, components: [comp(A, CT_LIST, { [FLD_FIRST]: B })] },
          {
            id: B,
            enabled: true,
            components: [comp(B, CT_LIST, { [FLD_FIRST]: A }), second(A)],
          },
        ],
      }
      const { cycles } = findHolds(withView, cyclic)
      expect(cycles).toHaveLength(2)
      expect(cycles.every(({ holder, entity }) => holder === B && entity === A)).toBe(true)
    })
  })
})
