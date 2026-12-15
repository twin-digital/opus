import type { CodePart, Model, ProductProblem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { codeFiles, problemKey, problemMarks, problemPlace, type PlaceParts } from './problem-place.js'

const product: Model = {
  definitions: [
    { id: 'ct_counter', label: 'Counter', fields: [] },
    { id: 'ct_unused', label: 'Unused', fields: [] },
  ],
  entities: [{ id: 'e_1', enabled: true, components: [] }],
  assets: [{ id: 'a_1', enabled: true, components: [] }],
}

const code: CodePart = {
  'scripts/Count.ts': 'a\nb\nc',
  'scripts/Count.script.json': JSON.stringify({ componentType: 'ct_counter' }),
  'scripts/Loose.ts': 'x',
  'scripts/Loose.script.json': JSON.stringify({}),
  'scripts/Old.ts': 'x',
  'scripts/Old.script.json': JSON.stringify({ componentType: 'ct_removed' }),
  'scripts/Nofile.script.json': JSON.stringify({ componentType: 'ct_counter' }),
  'scripts/Bad.ts': 'x',
  'scripts/Bad.script.json': 'not json',
  'views/Count.tsx': 'v',
  'views/Count.view.json': JSON.stringify({ componentType: 'ct_counter' }),
  'views/Alpha.tsx': 'v',
  'views/Alpha.view.json': JSON.stringify({ componentType: 'ct_counter' }),
  'views/Other.tsx': 'v',
  'views/Other.view.json': JSON.stringify({ componentType: 'ct_unused' }),
}

const NONE = 'This problem has no place on the page.'

const parts: PlaceParts = { product, code }

const row = (extra: Partial<ProductProblem>): ProductProblem => ({
  severity: 'error',
  message: 'm',
  source: 'model',
  ...extra,
})

const comp = {
  kind: 'component',
  entity: 'e_1',
  component: 'c_1',
  componentType: 'ct_counter',
  label: 'Entity e_1 · Counter',
} as const

describe('problemPlace', () => {
  it('gives the code for a run fault with a line, though the thing is a component', () => {
    const result = problemPlace(row({ source: 'run', file: 'Count.ts', line: 3, thing: comp }), parts)
    expect(result).toEqual({
      found: true,
      place: { kind: 'code', componentType: 'ct_counter', file: 'scripts/Count.ts', line: 3 },
      label: 'Entity e_1 · Counter',
    })
  })

  it('gives the entity for the same run fault with no line', () => {
    const result = problemPlace(row({ source: 'run', file: 'Count.ts', thing: comp }), parts)
    expect(result).toEqual({
      found: true,
      place: { kind: 'entity', entity: 'e_1', component: 'c_1' },
      label: 'Entity e_1 · Counter',
    })
  })

  it('goes on to the entity when the sidecar is not JSON', () => {
    const result = problemPlace(
      row({
        source: 'run',
        file: 'Bad.ts',
        line: 3,
        thing: { kind: 'component', entity: 'e_1', component: 'c_1', label: 'L' },
      }),
      parts,
    )
    expect(result).toMatchObject({ found: true, place: { kind: 'entity', entity: 'e_1' } })
  })

  it('goes on to the entity when the sidecar has no componentType', () => {
    const result = problemPlace(
      row({ source: 'task', file: 'Loose.ts', line: 1, thing: { kind: 'entity', entity: 'e_1', label: 'E' } }),
      parts,
    )
    expect(result).toEqual({ found: true, place: { kind: 'entity', entity: 'e_1' }, label: 'E' })
  })

  it('gives a field place', () => {
    const result = problemPlace(
      row({ thing: { kind: 'field', entity: 'e_1', component: 'c_1', field: 'f_1', label: 'Count' } }),
      parts,
    )
    expect(result).toEqual({
      found: true,
      place: { kind: 'entity', entity: 'e_1', component: 'c_1', field: 'f_1' },
      label: 'Count',
    })
  })

  it('gives an entity place for an entity thing', () => {
    const result = problemPlace(row({ thing: { kind: 'entity', entity: 'e_1', label: 'E' } }), parts)
    expect(result).toMatchObject({ found: true, place: { kind: 'entity', entity: 'e_1' } })
  })

  it('gives an asset place', () => {
    const result = problemPlace(row({ thing: { kind: 'asset', asset: 'a_1', label: 'Asset a_1' } }), parts)
    expect(result).toEqual({ found: true, place: { kind: 'asset', asset: 'a_1' }, label: 'Asset a_1' })
  })

  it('gives a type place with no file', () => {
    const result = problemPlace(
      row({ thing: { kind: 'component-type', componentType: 'ct_unused', label: 'Unused' } }),
      parts,
    )
    expect(result).toEqual({ found: true, place: { kind: 'type', componentType: 'ct_unused' }, label: 'Unused' })
  })

  it('gives the code place of a script thing', () => {
    const result = problemPlace(
      row({ thing: { kind: 'script', script: 'Count', componentType: 'ct_counter', label: 'Script Count' } }),
      parts,
    )
    expect(result).toEqual({
      found: true,
      place: { kind: 'code', componentType: 'ct_counter', file: 'scripts/Count.ts' },
      label: 'Script Count',
    })
  })

  it('reads the component type of a script thing from the sidecar', () => {
    const result = problemPlace(row({ thing: { kind: 'script', script: 'Count', label: 'Script Count' } }), parts)
    expect(result).toMatchObject({ found: true, place: { kind: 'code', componentType: 'ct_counter' } })
  })

  it('gives the code place of a view thing', () => {
    const result = problemPlace(
      row({ thing: { kind: 'view', view: 'Count.tsx', componentType: 'ct_counter', label: 'View Count' } }),
      parts,
    )
    expect(result).toMatchObject({ found: true, place: { kind: 'code', file: 'views/Count.tsx' } })
  })

  it('gives the code place of a view row with a file and no thing', () => {
    const result = problemPlace(row({ source: 'view', file: 'Count.tsx', line: 2 }), parts)
    expect(result).toEqual({
      found: true,
      place: { kind: 'code', componentType: 'ct_counter', file: 'views/Count.tsx', line: 2 },
      label: 'Count.tsx:2',
    })
  })

  it('gives the code place of a sidecar with no line and no thing', () => {
    const result = problemPlace(row({ source: 'script', file: 'Count.script.json' }), parts)
    expect(result).toEqual({
      found: true,
      place: { kind: 'code', componentType: 'ct_counter', file: 'scripts/Count.script.json' },
      label: 'Count.script.json',
    })
  })

  it('gives the sidecar of a view file for a view sidecar', () => {
    const result = problemPlace(row({ source: 'view', file: 'Count.view.json' }), parts)
    expect(result).toMatchObject({ found: true, place: { file: 'views/Count.view.json' } })
  })

  it('takes the code path of each source', () => {
    for (const [source, file, path] of [
      ['script', 'Count.ts', 'scripts/Count.ts'],
      ['run', 'Count.ts', 'scripts/Count.ts'],
      ['task', 'Count.ts', 'scripts/Count.ts'],
      ['view', 'Count.tsx', 'views/Count.tsx'],
    ] as const) {
      expect(problemPlace(row({ source, file }), parts)).toMatchObject({ found: true, place: { file: path } })
    }
  })

  it('gives gone for a removed entity', () => {
    const result = problemPlace(row({ thing: { kind: 'entity', entity: 'e_2', label: 'Entity e_2' } }), parts)
    expect(result).toEqual({ found: false, text: 'Entity e_2 is not on the page now.' })
  })

  it('gives gone for a removed asset', () => {
    const result = problemPlace(row({ thing: { kind: 'asset', asset: 'a_9', label: 'Asset a_9' } }), parts)
    expect(result).toEqual({ found: false, text: 'Asset a_9 is not on the page now.' })
  })

  it('gives gone for a removed type', () => {
    const result = problemPlace(
      row({ thing: { kind: 'component-type', componentType: 'ct_x', label: 'Type X' } }),
      parts,
    )
    expect(result).toEqual({ found: false, text: 'Type X is not on the page now.' })
  })

  it('gives gone for a code file that is not in the code', () => {
    expect(problemPlace(row({ source: 'script', file: 'Nofile.ts' }), parts)).toEqual({
      found: false,
      text: 'Nofile.ts is not on the page now.',
    })
    const thing = { kind: 'script', script: 'Missing', componentType: 'ct_counter', label: 'Script Missing' } as const
    expect(problemPlace(row({ thing }), parts)).toEqual({
      found: false,
      text: 'Script Missing is not on the page now.',
    })
  })

  it('gives gone for a sidecar whose type is not in the definitions', () => {
    expect(problemPlace(row({ source: 'script', file: 'Old.ts' }), parts)).toEqual({
      found: false,
      text: 'Old.ts is not on the page now.',
    })
  })

  it('gives gone when the part is not there', () => {
    const thing = { kind: 'entity', entity: 'e_1', label: 'E' } as const
    expect(problemPlace(row({ thing }), { product: undefined, code })).toEqual({
      found: false,
      text: 'E is not on the page now.',
    })
  })

  it('gives none for a code file with no component type', () => {
    expect(problemPlace(row({ source: 'script', file: 'Loose.ts' }), parts)).toEqual({ found: false, text: NONE })
  })

  it('gives none for state.json', () => {
    expect(problemPlace(row({ source: 'run', file: 'state.json', line: 3 }), parts)).toEqual({
      found: false,
      text: NONE,
    })
  })
})

describe('problemKey', () => {
  it('differs for two rows that differ only in the thing', () => {
    const a = row({ thing: { kind: 'entity', entity: 'e_1', label: 'E' } })
    const b = row({ thing: { kind: 'entity', entity: 'e_2', label: 'E' } })
    expect(problemKey(a)).not.toBe(problemKey(b))
    expect(problemKey(a)).toBe(problemKey({ ...a }))
  })

  it('is the JSON of the fields in order', () => {
    const problem = row({ file: 'f', line: 2, column: 4 })
    expect(problemKey(problem)).toBe(JSON.stringify(['error', 'model', 'f', 2, 4, 'm', undefined]))
  })
})

describe('codeFiles', () => {
  it('lists the script, its sidecar, then each view and its sidecar', () => {
    expect(codeFiles(code, 'ct_counter')).toEqual([
      'scripts/Count.ts',
      'scripts/Count.script.json',
      'views/Alpha.tsx',
      'views/Alpha.view.json',
      'views/Count.tsx',
      'views/Count.view.json',
    ])
  })

  it('leaves out a missing file and a view of another type', () => {
    const part: CodePart = {
      'scripts/Count.script.json': JSON.stringify({ componentType: 'ct_counter' }),
      'views/Count.view.json': JSON.stringify({ componentType: 'ct_counter' }),
      'views/Other.tsx': 'v',
      'views/Other.view.json': JSON.stringify({ componentType: 'ct_unused' }),
    }
    expect(codeFiles(part, 'ct_counter')).toEqual(['scripts/Count.script.json', 'views/Count.view.json'])
  })

  it('gives no file for a type with no sidecar', () => {
    expect(codeFiles(code, 'ct_none')).toEqual([])
  })
})

describe('problemMarks', () => {
  const entity = (id: string) => ({ kind: 'entity', entity: id, label: id }) as const

  it('lets an error beat a warning, in any order', () => {
    const warning = row({ severity: 'warning', thing: entity('e_1') })
    const error = row({ severity: 'error', thing: entity('e_1') })
    expect(problemMarks([warning, error], parts).entities.get('e_1')).toBe('error')
    expect(problemMarks([error, warning], parts).entities.get('e_1')).toBe('error')
    expect(problemMarks([warning], parts).entities.get('e_1')).toBe('warning')
  })

  it('gives no mark for a message', () => {
    const marks = problemMarks([row({ severity: 'message', thing: entity('e_1') })], parts)
    expect(marks.entities.size).toBe(0)
    expect(marks.types.size).toBe(0)
  })

  it('marks an entity of each kind of thing with an entity', () => {
    const things = [
      entity('e_1'),
      { kind: 'component', entity: 'e_2', component: 'c', label: 'x' },
      { kind: 'field', entity: 'e_3', component: 'c', field: 'f', label: 'x' },
      { kind: 'asset', asset: 'a_1', label: 'x' },
      { kind: 'component-type', componentType: 'ct_counter', label: 'x' },
    ] as const
    const marks = problemMarks(
      things.map((thing) => row({ thing })),
      parts,
    )
    expect([...marks.entities.keys()].sort()).toEqual(['e_1', 'e_2', 'e_3'])
    expect(marks.types.size).toBe(0)
  })

  it('marks a type from a code place only', () => {
    const marks = problemMarks(
      [
        row({ severity: 'warning', source: 'view', file: 'Count.tsx', line: 2 }),
        row({ source: 'run', file: 'Count.ts', line: 3, thing: comp }),
        row({ thing: { kind: 'component-type', componentType: 'ct_unused', label: 'U' } }),
        row({ source: 'run', file: 'state.json', line: 3 }),
      ],
      parts,
    )
    expect([...marks.types]).toEqual([['ct_counter', 'error']])
    expect(marks.entities.get('e_1')).toBe('error')
  })
})
