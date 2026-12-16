import type { CodePart, Model, ProductProblem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { orderProblems } from './problem-order.js'
import type { PlaceParts } from './problem-place.js'
import {
  clearFilters,
  entityScope,
  isFiltered,
  nextSort,
  START_VIEW,
  viewProblems,
  type ProblemView,
} from './problem-view.js'

const row = (extra: Partial<ProductProblem> & { message: string }): ProductProblem => ({
  severity: 'error',
  source: 'model',
  ...extra,
})

const names = (problems: readonly ProductProblem[]) => problems.map((problem) => problem.message)

const view = (extra: Partial<ProblemView>): ProblemView => ({ ...START_VIEW, ...extra })

const sorted = (column: ProblemView['sort']['column'], direction: 'ascending' | 'descending', rows: ProductProblem[]) =>
  names(viewProblems(rows, view({ sort: { column, direction } }), undefined))

describe('START_VIEW', () => {
  it('has each severity on, no text, entityOnly off, and the sort severity ascending', () => {
    expect(START_VIEW).toEqual({
      severities: { error: true, warning: true, message: true },
      text: '',
      entityOnly: false,
      sort: { column: 'severity', direction: 'ascending' },
    })
  })

  it('gives the order of orderProblems', () => {
    const rows = [
      row({ message: 'm', severity: 'message' }),
      row({ message: 'w', severity: 'warning', file: 'a' }),
      row({ message: 'e2', file: 'state.json', line: 9 }),
      row({ message: 'e1', file: 'definitions/a.json', line: 2 }),
      row({ message: 'e0' }),
    ]
    expect(viewProblems(rows, START_VIEW, undefined)).toEqual(orderProblems(rows))
  })
})

describe('isFiltered', () => {
  it('is false for the start view', () => {
    expect(isFiltered(START_VIEW)).toBe(false)
  })

  it.each(['error', 'warning', 'message'] as const)('is true when %s is off', (severity) => {
    expect(isFiltered(view({ severities: { ...START_VIEW.severities, [severity]: false } }))).toBe(true)
  })

  it('is true for a text and for entityOnly', () => {
    expect(isFiltered(view({ text: 'a' }))).toBe(true)
    expect(isFiltered(view({ entityOnly: true }))).toBe(true)
  })

  it('is false for a text of spaces and for a changed sort', () => {
    expect(isFiltered(view({ text: '   ' }))).toBe(false)
    expect(isFiltered(view({ sort: { column: 'file', direction: 'descending' } }))).toBe(false)
  })
})

describe('clearFilters', () => {
  it('resets each filter and keeps the sort', () => {
    const changed: ProblemView = {
      severities: { error: false, warning: false, message: false },
      text: 'coin',
      entityOnly: true,
      sort: { column: 'thing', direction: 'descending' },
    }
    expect(clearFilters(changed)).toEqual({ ...START_VIEW, sort: { column: 'thing', direction: 'descending' } })
    expect(isFiltered(clearFilters(changed))).toBe(false)
  })
})

describe('nextSort', () => {
  it('gives ascending for a new column', () => {
    expect(nextSort({ column: 'severity', direction: 'descending' }, 'file')).toEqual({
      column: 'file',
      direction: 'ascending',
    })
  })

  it('turns the direction for the same column', () => {
    expect(nextSort({ column: 'file', direction: 'ascending' }, 'file')).toEqual({
      column: 'file',
      direction: 'descending',
    })
    expect(nextSort({ column: 'file', direction: 'descending' }, 'file')).toEqual({
      column: 'file',
      direction: 'ascending',
    })
  })
})

describe('viewProblems filters', () => {
  const rows = [
    row({ message: 'e' }),
    row({ message: 'w', severity: 'warning' }),
    row({ message: 'm', severity: 'message' }),
  ]

  it.each([
    ['error', ['w', 'm']],
    ['warning', ['e', 'm']],
    ['message', ['e', 'w']],
  ] as const)('shows no row of %s when its button is off alone', (severity, expected) => {
    const result = viewProblems(rows, view({ severities: { ...START_VIEW.severities, [severity]: false } }), undefined)
    expect(names(result)).toEqual(expected)
  })

  it('shows no row when each severity is off', () => {
    const off = { error: false, warning: false, message: false }
    expect(viewProblems(rows, view({ severities: off }), undefined)).toEqual([])
  })

  const textRows = [
    row({ message: 'Coin low' }),
    row({ message: 'x', file: 'scripts/Coin.ts' }),
    row({ message: 'y', thing: { kind: 'entity', entity: 'e_1', label: 'The COIN purse' } }),
    row({ message: 'none' }),
  ]

  it('matches the text in the message, the file, and the label of the thing, in any case', () => {
    expect(names(viewProblems(textRows, view({ text: 'COIN' }), undefined)).sort()).toEqual(['Coin low', 'x', 'y'])
  })

  it('does not match a row with no file and no thing on a text', () => {
    expect(names(viewProblems(textRows, view({ text: 'purse' }), undefined))).toEqual(['y'])
  })

  it('treats a text of spaces as no filter', () => {
    expect(viewProblems(textRows, view({ text: '   ' }), undefined)).toHaveLength(4)
  })

  it('trims the text', () => {
    expect(viewProblems(textRows, view({ text: ' coin ' }), undefined)).toEqual(
      viewProblems(textRows, view({ text: 'coin' }), undefined),
    )
    expect(viewProblems(textRows, view({ text: ' coin ' }), undefined)).toHaveLength(3)
  })

  it('combines the filters', () => {
    const result = viewProblems(
      textRows,
      view({ text: 'coin', severities: { ...START_VIEW.severities, error: false } }),
      undefined,
    )
    expect(result).toEqual([])
  })

  it('shows no row with entityOnly and no scope', () => {
    expect(viewProblems(textRows, view({ entityOnly: true }), undefined)).toEqual([])
  })

  it('uses the scope with entityOnly, and ignores it with entityOnly off', () => {
    const scope = (problem: ProductProblem) => problem.message === 'x'
    expect(names(viewProblems(textRows, view({ entityOnly: true }), scope))).toEqual(['x'])
    expect(viewProblems(textRows, view({ entityOnly: false }), scope)).toHaveLength(4)
  })
})

describe('viewProblems sort', () => {
  const rows = [
    row({ message: 'b', file: 'b.json', line: 2, column: 1, thing: { kind: 'entity', entity: 'e', label: 'Zed' } }),
    row({ message: 'a', file: 'a.json', line: 5, thing: { kind: 'entity', entity: 'e', label: 'Alpha' } }),
    row({ message: 'c', file: 'b.json', line: 2, column: 9 }),
    row({ message: 'd', file: 'c.json', line: 1, thing: { kind: 'entity', entity: 'e', label: 'Mid' } }),
    row({ message: 'e' }),
  ]

  it('sorts by file, a row with no file last in both directions', () => {
    expect(sorted('file', 'ascending', rows)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(sorted('file', 'descending', rows)).toEqual(['d', 'b', 'c', 'a', 'e'])
  })

  it('sorts by line then column, a row with no line last, a row with no column first in a line', () => {
    const lines = [
      row({ message: 'l2c1', file: 'f', line: 2, column: 1 }),
      row({ message: 'l2', file: 'f', line: 2 }),
      row({ message: 'none' }),
      row({ message: 'l1', file: 'f', line: 1 }),
    ]
    expect(sorted('line', 'ascending', lines)).toEqual(['l1', 'l2', 'l2c1', 'none'])
    expect(sorted('line', 'descending', lines)).toEqual(['l2c1', 'l2', 'l1', 'none'])
  })

  it('sorts by thing label, a row with no thing last in both directions', () => {
    expect(sorted('thing', 'ascending', rows)).toEqual(['a', 'd', 'b', 'c', 'e'])
    expect(sorted('thing', 'descending', rows)).toEqual(['b', 'd', 'a', 'c', 'e'])
  })

  it('sorts by message in code-point order', () => {
    const texts = [row({ message: 'b' }), row({ message: 'B' }), row({ message: 'a' })]
    expect(sorted('message', 'ascending', texts)).toEqual(['B', 'a', 'b'])
    expect(sorted('message', 'descending', texts)).toEqual(['b', 'a', 'B'])
  })

  it('sorts by severity in both directions', () => {
    const sev = [
      row({ message: 'm', severity: 'message' }),
      row({ message: 'e' }),
      row({ message: 'w', severity: 'warning' }),
    ]
    expect(sorted('severity', 'ascending', sev)).toEqual(['e', 'w', 'm'])
    expect(sorted('severity', 'descending', sev)).toEqual(['m', 'w', 'e'])
  })

  it('keeps the order of orderProblems for equal values, also when descending', () => {
    const ties = [
      row({ message: 'z', file: 'f', line: 2 }),
      row({ message: 'y', file: 'f', line: 1 }),
      row({ message: 'x', file: 'g' }),
    ]
    expect(sorted('file', 'ascending', ties)).toEqual(['y', 'z', 'x'])
    expect(sorted('file', 'descending', ties)).toEqual(['x', 'y', 'z'])
  })
})

describe('entityScope', () => {
  const product: Model = {
    definitions: [
      { id: 'ct_a', label: 'A', fields: [] },
      { id: 'ct_b', label: 'B', fields: [] },
    ],
    entities: [
      { id: 'e_1', enabled: true, components: [{ id: 'c_1', type: 'ct_a', enabled: true, fields: {} }] },
      { id: 'e_2', enabled: true, components: [{ id: 'c_2', type: 'ct_b', enabled: true, fields: {} }] },
    ],
    assets: [{ id: 'a_1', enabled: true, components: [] }],
  }
  const code: CodePart = {
    'scripts/A.ts': 'x',
    'scripts/A.script.json': JSON.stringify({ componentType: 'ct_a' }),
    'scripts/B.ts': 'x',
    'scripts/B.script.json': JSON.stringify({ componentType: 'ct_b' }),
  }
  const parts: PlaceParts = { product, code }

  it('gives no scope for no selection and for a workbench selection', () => {
    expect(entityScope([], parts)).toBeUndefined()
    expect(entityScope(['workbench:e_1'], parts)).toBeUndefined()
  })

  it('gives no scope when the product is not loaded', () => {
    expect(entityScope(['product:e_1'], { product: undefined, code })).toBeUndefined()
  })

  const check = (problem: ProductProblem, selection = ['product:e_1']) => entityScope(selection, parts)?.(problem)

  it('rule 1: a thing with the selected entity is in the scope, a thing of another entity is not', () => {
    const thing = (entity: string): ProductProblem =>
      row({ message: 'm', thing: { kind: 'entity', entity, label: 'x' } })
    expect(check(thing('e_1'))).toBe(true)
    expect(check(thing('e_2'))).toBe(false)
    expect(
      check(
        row({
          message: 'm',
          thing: { kind: 'component', entity: 'e_2', component: 'c_2', componentType: 'ct_a', label: 'x' },
        }),
      ),
    ).toBe(false)
    expect(
      check(row({ message: 'm', thing: { kind: 'field', entity: 'e_1', component: 'c_1', field: 'f', label: 'x' } })),
    ).toBe(true)
  })

  it('rule 2: a component-type thing is in the scope for a type of the entity', () => {
    const type = (componentType: string): ProductProblem =>
      row({ message: 'm', thing: { kind: 'component-type', componentType, label: 'x' } })
    expect(check(type('ct_a'))).toBe(true)
    expect(check(type('ct_b'))).toBe(false)
    expect(check(type('ct_b'), ['product:e_2'])).toBe(true)
  })

  it('rule 3: a script or a view thing uses its componentType', () => {
    expect(
      check(row({ message: 'm', thing: { kind: 'script', script: 'A', componentType: 'ct_a', label: 'x' } })),
    ).toBe(true)
    expect(
      check(row({ message: 'm', thing: { kind: 'view', view: 'B.tsx', componentType: 'ct_b', label: 'x' } })),
    ).toBe(false)
  })

  it('rule 3: a script thing with no componentType uses the sidecar of its file', () => {
    const script = (name: string): ProductProblem =>
      row({ message: 'm', source: 'script', file: `${name}.ts`, thing: { kind: 'script', script: name, label: 'x' } })
    expect(check(script('A'))).toBe(true)
    expect(check(script('B'))).toBe(false)
  })

  it('rule 3: a row with no thing uses the code place of problemPlace', () => {
    const code1 = (file: string): ProductProblem => row({ message: 'm', source: 'script', file, line: 1 })
    expect(check(code1('A.ts'))).toBe(true)
    expect(check(code1('B.ts'))).toBe(false)
  })

  it('has no scope for an asset row and a row with no place', () => {
    expect(check(row({ message: 'm', thing: { kind: 'asset', asset: 'a_1', label: 'x' } }))).toBe(false)
    expect(check(row({ message: 'm' }))).toBe(false)
  })
})
