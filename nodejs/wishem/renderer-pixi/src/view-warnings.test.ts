import { describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import type { PixiView, ViewTable } from './types.js'
import { describeWarning, viewWarnings } from './view-warnings.js'

const TYPE_A = 'ct_00000000-0000-4000-8000-00000000000a'
const TYPE_B = 'ct_00000000-0000-4000-8000-00000000000b'

const view: PixiView = { create: () => ({}) as never, update: () => undefined }

const definition = (id: string, ...labels: string[]): ComponentTypeDefinition => ({
  id,
  label: 'Thing',
  fields: labels.map((label, index) => ({ id: `fld_${String(index)}`, label, type: 'string' })),
})

type Entry = [sidecar: string, componentType: string, props?: Record<string, string>]

const tableOf = (...entries: Entry[]): ViewTable =>
  new Map(
    entries.map(([sidecar, componentType, props = {}]) => [componentType, { sidecar, componentType, props, view }]),
  )

describe('viewWarnings', () => {
  it('gives no warning for a map whose fields the definition has', () => {
    const table = tableOf(['A.view.json', TYPE_A, { title: 'fld_0', count: 'fld_1' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'title', 'count')])).toEqual([])
  })

  it('gives one warning with the name and the field ID for a name whose field does not exist', () => {
    const table = tableOf(['A.view.json', TYPE_A, { title: 'fld_0', subtitle: 'fld_9' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'title')])).toEqual([
      { kind: 'field-not-defined', sidecar: 'A.view.json', componentType: TYPE_A, name: 'subtitle', fields: ['fld_9'] },
    ])
  })

  it('gives no warning for a field that the map does not name', () => {
    const table = tableOf(['A.view.json', TYPE_A, { title: 'fld_0' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'title', 'other')])).toEqual([])
  })

  it('gives no warning for two labels that give one name', () => {
    const table = tableOf(['A.view.json', TYPE_A, { maxHealth: 'fld_0' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'Max health', 'max-health')])).toEqual([])
  })

  it('gives no warning for a label that gives an empty name', () => {
    const table = tableOf(['A.view.json', TYPE_A, { title: 'fld_0' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'title', '???')])).toEqual([])
  })

  it('gives no warning for a name that is reserved in the React renderer', () => {
    const table = tableOf(['A.view.json', TYPE_A, { wishem: 'fld_0', key: 'fld_0' }])
    expect(viewWarnings(table, [definition(TYPE_A, 'title')])).toEqual([])
  })

  it('gives one warning for each name whose field does not exist, sorted by name', () => {
    const table = tableOf(['A.view.json', TYPE_A, { b: 'fld_8', a: 'fld_9' }])
    const warnings = viewWarnings(table, [definition(TYPE_A, 'title')])
    expect(warnings.map((warning) => [warning.name, warning.fields])).toEqual([
      ['a', ['fld_9']],
      ['b', ['fld_8']],
    ])
  })

  it('gives one warning for a view whose component type has no definition', () => {
    expect(viewWarnings(tableOf(['A.view.json', TYPE_A]), [definition(TYPE_B, 'title')])).toEqual([
      { kind: 'component-type-not-defined', sidecar: 'A.view.json', componentType: TYPE_A },
    ])
  })

  it('gives one warning, and no error, for a view with props whose component type has no definition', () => {
    const table = tableOf(['A.view.json', TYPE_A, { title: 'fld_0' }])
    expect(viewWarnings(table, [])).toEqual([
      { kind: 'component-type-not-defined', sidecar: 'A.view.json', componentType: TYPE_A },
    ])
  })

  it('gives the warnings of a later view after a view with no definition', () => {
    const table = tableOf(['A.view.json', TYPE_A], ['B.view.json', TYPE_B, { title: 'fld_7' }])
    expect(viewWarnings(table, [definition(TYPE_B, 'title')])).toEqual([
      { kind: 'component-type-not-defined', sidecar: 'A.view.json', componentType: TYPE_A },
      { kind: 'field-not-defined', sidecar: 'B.view.json', componentType: TYPE_B, name: 'title', fields: ['fld_7'] },
    ])
  })

  it('sorts three warnings that the table gives in each order', () => {
    const TYPE_C = 'ct_00000000-0000-4000-8000-00000000000c'
    const entries: Entry[] = [
      ['A.view.json', TYPE_A, { x: 'fld_9' }],
      ['B.view.json', TYPE_B, { x: 'fld_9' }],
      ['C.view.json', TYPE_C, { x: 'fld_9' }],
    ]
    const definitions = [definition(TYPE_A, 't'), definition(TYPE_B, 't'), definition(TYPE_C, 't')]
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ]
    for (const order of orders) {
      const warnings = viewWarnings(tableOf(...order.map((index) => entries[index])), definitions)
      expect(warnings.map((warning) => warning.sidecar)).toEqual(['A.view.json', 'B.view.json', 'C.view.json'])
    }
  })

  it('sorts the warnings by sidecar and component type', () => {
    const table = new Map([
      [TYPE_A, { sidecar: 'B.view.json', componentType: TYPE_A, props: { x: 'fld_9' }, view }],
      [TYPE_B, { sidecar: 'A.view.json', componentType: TYPE_B, props: { x: 'fld_9' }, view }],
    ])
    const warnings = viewWarnings(table, [definition(TYPE_A, 't'), definition(TYPE_B, 't')])
    expect(warnings.map((warning) => [warning.sidecar, warning.componentType])).toEqual([
      ['A.view.json', TYPE_B],
      ['B.view.json', TYPE_A],
    ])
  })

  it('sorts the warnings of one sidecar by component type', () => {
    const table = new Map([
      [TYPE_B, { sidecar: 'A.view.json', componentType: TYPE_B, props: { x: 'fld_9' }, view }],
      [TYPE_A, { sidecar: 'A.view.json', componentType: TYPE_A, props: { x: 'fld_9' }, view }],
    ])
    const warnings = viewWarnings(table, [definition(TYPE_A, 't'), definition(TYPE_B, 't')])
    expect(warnings.map((warning) => warning.componentType)).toEqual([TYPE_A, TYPE_B])
  })
})

describe('describeWarning', () => {
  it('gives the line for a name whose field does not exist', () => {
    expect(
      describeWarning({
        kind: 'field-not-defined',
        sidecar: 'A.view.json',
        componentType: TYPE_A,
        name: 'subtitle',
        fields: ['fld_9'],
      }),
    ).toBe(
      `wishem: the sidecar A.view.json: the prop "subtitle" names the field fld_9, which the component type ${TYPE_A} does not have. The prop has no value.`,
    )
  })

  it('gives the line for a component type with no definition', () => {
    expect(describeWarning({ kind: 'component-type-not-defined', sidecar: 'A.view.json', componentType: TYPE_A })).toBe(
      `wishem: the sidecar A.view.json names the component type ${TYPE_A}, which no definition has. No view is drawn for it.`,
    )
  })
})
