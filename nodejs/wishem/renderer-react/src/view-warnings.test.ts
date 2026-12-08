import type { Component, ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import type { CollectedView, ViewTable } from './collect-views.js'
import { describeWarning, holdWarnings, viewWarnings } from './view-warnings.js'

const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const HEADER = 'ct_9d1e5b72-4c08-4a3f-8e26-7b1d0c9a5e43'
const FIELD_A = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FIELD_B = 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03'

const definition = (id: string, ...labels: string[]): ComponentTypeDefinition => ({
  id,
  label: 'Type',
  fields: labels.map((label, index) => ({ id: index === 0 ? FIELD_A : FIELD_B, label, type: 'string' })),
})

const GHOST = 'fld_00000000-0000-4000-8000-000000000000'

const entry = (sidecar: string, componentType: string, props: Record<string, string> = {}): CollectedView => ({
  sidecar,
  componentType,
  props,
  view: () => null,
})

const tableOf = (...entries: CollectedView[]): ViewTable => new Map(entries.map((item) => [item.componentType, item]))

describe('viewWarnings', () => {
  it('gives no warning for a view that agrees with its definition', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR))

    expect(viewWarnings(views, [definition(APP_BAR, 'title')])).toEqual([])
  })

  it('gives no warning for no views', () => {
    expect(viewWarnings(new Map(), [definition(APP_BAR, 'title')])).toEqual([])
  })

  it('gives one warning for a component type that has no definition', () => {
    const views = tableOf(entry('Header.view.json', HEADER))

    expect(viewWarnings(views, [definition(APP_BAR, 'title')])).toEqual([
      { kind: 'component-type-not-defined', sidecar: 'Header.view.json', componentType: HEADER },
    ])
  })

  it('gives no warning for two labels that give one name', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { maxHealth: FIELD_A }))

    expect(viewWarnings(views, [definition(APP_BAR, 'Max health', 'max-health')])).toEqual([])
  })

  it('gives no warning for a label that gives an empty name, or a reserved name, or a digit', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { title: FIELD_A, other: FIELD_B }))

    expect(viewWarnings(views, [definition(APP_BAR, '???', 'Wishem')])).toEqual([])
    expect(viewWarnings(views, [definition(APP_BAR, '1st', 'Key')])).toEqual([])
  })

  it('gives no warning for a field that the map does not name', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { title: FIELD_A }))

    expect(viewWarnings(views, [definition(APP_BAR, 'title', 'subtitle')])).toEqual([])
  })

  it('gives one warning for a name whose field the definition does not have', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { title: FIELD_A, subtitle: GHOST }))

    expect(viewWarnings(views, [definition(APP_BAR, 'title')])).toEqual([
      {
        kind: 'field-not-defined',
        sidecar: 'AppBar.view.json',
        componentType: APP_BAR,
        name: 'subtitle',
        fields: [GHOST],
      },
    ])
  })

  it('gives one warning for each reserved name of the map', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { wishem: FIELD_A, key: FIELD_A }))

    expect(viewWarnings(views, [definition(APP_BAR, 'title')])).toEqual([
      { kind: 'reserved-name', sidecar: 'AppBar.view.json', componentType: APP_BAR, name: 'key' },
      { kind: 'reserved-name', sidecar: 'AppBar.view.json', componentType: APP_BAR, name: 'wishem' },
    ])
  })

  it('gives no warning about the map for a component type that has no definition', () => {
    const views = tableOf(entry('Header.view.json', HEADER, { title: GHOST }))

    expect(viewWarnings(views, []).map((warning) => warning.kind)).toEqual(['component-type-not-defined'])
  })

  it('sorts the result by sidecar, so that the order is stable', () => {
    const forward = tableOf(entry('AppBar.view.json', APP_BAR), entry('Header.view.json', HEADER))
    const backward = tableOf(entry('Header.view.json', HEADER), entry('AppBar.view.json', APP_BAR))
    const definitions = [definition(APP_BAR, 'a', 'A'), definition(HEADER, 'b', 'B')]
    for (const table of [forward, backward]) {
      for (const item of table.values()) {
        item.props = { x: GHOST }
      }
    }

    const result = viewWarnings(forward, definitions)

    expect(result.map((warning) => warning.sidecar)).toEqual(['AppBar.view.json', 'Header.view.json'])
    expect(viewWarnings(backward, definitions)).toEqual(result)
  })

  it('sorts the result by sidecar before the component type', () => {
    const views = tableOf(entry('B.view.json', APP_BAR), entry('A.view.json', HEADER))

    expect(viewWarnings(views, []).map((warning) => warning.sidecar)).toEqual(['A.view.json', 'B.view.json'])
  })

  it('sorts the warnings of one sidecar name by component type', () => {
    const views = tableOf(entry('Same.view.json', HEADER), entry('Same.view.json', APP_BAR))

    expect(viewWarnings(views, []).map((warning) => warning.componentType)).toEqual([APP_BAR, HEADER])
  })

  it('sorts the warnings of one sidecar by name', () => {
    const views = tableOf(entry('AppBar.view.json', APP_BAR, { b: GHOST, a: GHOST }))

    const result = viewWarnings(views, [definition(APP_BAR, 'title')])

    expect(result.map((warning) => warning.name)).toEqual(['a', 'b'])
  })
})

const LIST = 'ct_5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d'
const FIELD_FIRST = 'fld_7c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f'
const E_A = 'e_11111111-0000-4000-8000-000000000001'
const E_B = 'e_11111111-0000-4000-8000-000000000002'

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

const listModel = (refs: Record<string, string>): Model => ({
  assets: [],
  definitions: [{ id: LIST, label: 'List', fields: [{ id: FIELD_FIRST, label: 'first', type: 'reference' }] }],
  entities: Object.entries(refs).map(([id, ref]) => ({
    id,
    enabled: true,
    components: [comp(id, LIST, { [FIELD_FIRST]: ref })],
  })),
})

describe('holdWarnings', () => {
  const views = tableOf(entry('List.view.json', LIST, { first: FIELD_FIRST }))

  it('gives no warning for references with no cycle', () => {
    expect(holdWarnings(views, listModel({ [E_A]: E_B }))).toEqual([])
  })

  it('gives one warning with the entities and the field for a cycle', () => {
    expect(holdWarnings(views, listModel({ [E_A]: E_B, [E_B]: E_A }))).toEqual([
      {
        kind: 'reference-cycle',
        sidecar: 'List.view.json',
        componentType: LIST,
        fields: [FIELD_FIRST],
        entities: [E_B, E_A],
      },
    ])
  })

  it('gives one warning for each distinct sidecar, field, holder, and entity, for two components of one type', () => {
    const model: Model = {
      ...listModel({ [E_A]: E_B }),
      entities: [
        { id: E_A, enabled: true, components: [comp(E_A, LIST, { [FIELD_FIRST]: E_B })] },
        {
          id: E_B,
          enabled: true,
          components: [
            comp(E_B, LIST, { [FIELD_FIRST]: E_A }),
            { id: 'c_00000000-0000-4000-8000-0000000000b2', type: LIST, enabled: true, fields: { [FIELD_FIRST]: E_A } },
          ],
        },
      ],
    }

    expect(holdWarnings(views, model)).toEqual([
      {
        kind: 'reference-cycle',
        sidecar: 'List.view.json',
        componentType: LIST,
        fields: [FIELD_FIRST],
        entities: [E_B, E_A],
      },
    ])
  })

  it('gives one warning for an entity that names itself', () => {
    expect(holdWarnings(views, listModel({ [E_A]: E_A }))).toEqual([
      {
        kind: 'reference-cycle',
        sidecar: 'List.view.json',
        componentType: LIST,
        fields: [FIELD_FIRST],
        entities: [E_A, E_A],
      },
    ])
  })

  describe('a holder with two references that close cycles', () => {
    const FIELD_CARDS = 'fld_8d2e3f40-5b6c-4d7e-9f80-1b2c3d4e5f60'
    const E_C = 'e_11111111-0000-4000-8000-000000000003'
    const listDefinition: ComponentTypeDefinition = {
      id: LIST,
      label: 'List',
      fields: [
        { id: FIELD_FIRST, label: 'first', type: 'reference' },
        { id: FIELD_CARDS, label: 'cards', type: 'reference-list' },
      ],
    }
    const both = tableOf(entry('List.view.json', LIST, { first: FIELD_FIRST, cards: FIELD_CARDS }))

    it('gives one warning for each entity that the holder names with one field', () => {
      const model: Model = {
        assets: [],
        definitions: [listDefinition],
        entities: [
          { id: E_A, enabled: true, components: [comp(E_A, LIST, { [FIELD_FIRST]: E_B })] },
          { id: E_B, enabled: true, components: [comp(E_B, LIST, { [FIELD_FIRST]: E_C })] },
          { id: E_C, enabled: true, components: [comp(E_C, LIST, { [FIELD_CARDS]: [E_A, E_B] })] },
        ],
      }

      expect(holdWarnings(both, model).map(({ fields, entities }) => ({ fields, entities }))).toEqual([
        { fields: [FIELD_CARDS], entities: [E_C, E_A] },
        { fields: [FIELD_CARDS], entities: [E_C, E_B] },
      ])
    })

    it('gives one warning for each field that names one entity', () => {
      const model: Model = {
        assets: [],
        definitions: [listDefinition],
        entities: [
          { id: E_A, enabled: true, components: [comp(E_A, LIST, { [FIELD_FIRST]: E_B })] },
          { id: E_B, enabled: true, components: [comp(E_B, LIST, { [FIELD_FIRST]: E_A, [FIELD_CARDS]: [E_A] })] },
        ],
      }

      expect(holdWarnings(both, model).map(({ fields, entities }) => ({ fields, entities }))).toEqual([
        { fields: [FIELD_FIRST], entities: [E_B, E_A] },
        { fields: [FIELD_CARDS], entities: [E_B, E_A] },
      ])
    })

    it('gives one warning for each sidecar that names the same field ID', () => {
      const OTHER = 'ct_2b3c4d5e-6f70-4a81-9b92-a3b4c5d6e7f8'
      const model: Model = {
        assets: [],
        definitions: [
          { id: LIST, label: 'List', fields: [{ id: FIELD_FIRST, label: 'first', type: 'reference' }] },
          { id: OTHER, label: 'Other', fields: [{ id: FIELD_FIRST, label: 'first', type: 'reference' }] },
        ],
        entities: [
          { id: E_A, enabled: true, components: [comp(E_A, LIST, { [FIELD_FIRST]: E_B })] },
          {
            id: E_B,
            enabled: true,
            components: [comp(E_B, LIST, { [FIELD_FIRST]: E_A }), comp(E_B, OTHER, { [FIELD_FIRST]: E_A })],
          },
        ],
      }
      const twoViews = tableOf(
        entry('List.view.json', LIST, { first: FIELD_FIRST }),
        entry('Other.view.json', OTHER, { first: FIELD_FIRST }),
      )

      expect(holdWarnings(twoViews, model).map(({ sidecar, componentType }) => ({ sidecar, componentType }))).toEqual([
        { sidecar: 'List.view.json', componentType: LIST },
        { sidecar: 'Other.view.json', componentType: OTHER },
      ])
    })
  })

  it('sorts the warnings by sidecar', () => {
    const OTHER = 'ct_2b3c4d5e-6f70-4a81-9b92-a3b4c5d6e7f8'
    const FIELD_NEXT = 'fld_3d4e5f60-7182-4a93-8ba4-b5c6d7e8f901'
    const model: Model = {
      assets: [],
      definitions: [
        { id: LIST, label: 'List', fields: [{ id: FIELD_FIRST, label: 'first', type: 'reference' }] },
        { id: OTHER, label: 'Other', fields: [{ id: FIELD_NEXT, label: 'next', type: 'reference' }] },
      ],
      entities: [
        { id: E_A, enabled: true, components: [comp(E_A, LIST, { [FIELD_FIRST]: E_A })] },
        { id: E_B, enabled: true, components: [comp(E_B, OTHER, { [FIELD_NEXT]: E_B })] },
      ],
    }
    const both = tableOf(
      entry('List.view.json', LIST, { first: FIELD_FIRST }),
      entry('A.view.json', OTHER, { next: FIELD_NEXT }),
    )

    expect(holdWarnings(both, model).map((warning) => warning.sidecar)).toEqual(['A.view.json', 'List.view.json'])
  })

  it('gives no warning after the cycle is corrected', () => {
    expect(holdWarnings(views, listModel({ [E_A]: E_B, [E_B]: E_B.replace('2', '3') }))).toEqual([])
  })
})

describe('describeWarning', () => {
  it('names the sidecar file, the entities, the field, and the component type for a cycle', () => {
    const line = describeWarning({
      kind: 'reference-cycle',
      sidecar: 'List.view.json',
      componentType: LIST,
      fields: [FIELD_FIRST],
      entities: [E_B, E_A],
    })
    expect(line).toContain('List.view.json')
    expect(line).toContain(FIELD_FIRST)
    expect(line).toContain(LIST)
    expect(line).toContain(E_B)
    expect(line).toContain(E_A)
    expect(line).toContain('already on the path')
    expect(line).toContain('The view gets no picture for it.')
  })

  it('gives the text of design decision 6 for a reserved name', () => {
    expect(
      describeWarning({ kind: 'reserved-name', sidecar: 'AppBar.view.json', componentType: APP_BAR, name: 'wishem' }),
    ).toBe(
      'wishem: the sidecar AppBar.view.json: the prop map has the reserved name "wishem". The view does not get that prop.',
    )
  })

  it('gives the text of design decision 6 for a name whose field is not defined', () => {
    expect(
      describeWarning({
        kind: 'field-not-defined',
        sidecar: 'AppBar.view.json',
        componentType: APP_BAR,
        name: 'subtitle',
        fields: [GHOST],
      }),
    ).toBe(
      `wishem: the sidecar AppBar.view.json: the prop "subtitle" names the field ${GHOST}, which the component type ${APP_BAR} does not have. The prop has no value.`,
    )
  })

  it('names the sidecar file and the ID for a component type that is not defined', () => {
    expect(
      describeWarning({ kind: 'component-type-not-defined', sidecar: 'Header.view.json', componentType: HEADER }),
    ).toBe(
      `wishem: the sidecar Header.view.json names the component type ${HEADER}, which no definition has. No view is drawn for it.`,
    )
  })
})
