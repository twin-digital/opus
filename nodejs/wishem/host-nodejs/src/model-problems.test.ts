import type { Problem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { modelProblemRows } from './model-problems.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'

const data = {
  definitions: [{ id: CT, label: 'Health', fields: [{ id: FLD, label: 'Max', type: 'number' }] }],
  entities: [{ id: E, components: [{ id: 'c_1', type: CT, fields: { [FLD]: 'ten' } }] }],
}

const problem = (extra: Partial<Problem> = {}): Problem => ({
  severity: 'error',
  message: 'a problem',
  path: [],
  ...extra,
})

describe('modelProblemRows', () => {
  it('gives an error row with the file, the line, the column, and the thing', () => {
    const rows = modelProblemRows({
      problems: [
        problem({
          message: 'must be a number',
          path: ['entities', 0, 'components', 0, 'fields', FLD],
          source: 'state.json',
          line: 4,
          column: 9,
        }),
      ],
      data,
      stays: false,
    })
    expect(rows).toStrictEqual([
      {
        severity: 'error',
        message: 'must be a number',
        source: 'model',
        file: 'state.json',
        line: 4,
        column: 9,
        thing: {
          kind: 'field',
          entity: E,
          component: 'c_1',
          componentType: CT,
          field: FLD,
          label: 'Entity e_c0d5e6f1 · Health · Max',
        },
      },
    ])
  })

  it('gives a warning row', () => {
    const [row] = modelProblemRows({
      problems: [problem({ severity: 'warning', source: 'definitions/a.json', path: ['definitions', 0, 'label'] })],
      data,
      stays: false,
    })
    expect(row).toMatchObject({ severity: 'warning', file: 'definitions/a.json', thing: { kind: 'component-type' } })
  })

  it('gives the file with / for a name with a backslash', () => {
    const [row] = modelProblemRows({ problems: [problem({ source: 'definitions\\a.json' })], data, stays: false })
    expect(row.file).toBe('definitions/a.json')
  })

  it('gives no file, no line, and no thing for a problem that has none', () => {
    const [row] = modelProblemRows({ problems: [problem()], data: undefined, stays: false })
    expect(row).toStrictEqual({ severity: 'error', message: 'a problem', source: 'model' })
  })

  it('gives the message row after the problems', () => {
    const rows = modelProblemRows({ problems: [problem({ source: 'state.json' })], data: undefined, stays: true })
    expect(rows.map((row) => row.message)).toEqual(['a problem', 'The last correct model stays.'])
    expect(rows[1]).toStrictEqual({ severity: 'message', message: 'The last correct model stays.', source: 'model' })
  })

  it('names the file that saves wait for', () => {
    const rows = modelProblemRows({
      problems: [problem({ source: 'state.json' })],
      data: undefined,
      stays: true,
      waitFile: 'definitions/a.json',
    })
    expect(rows.at(-1)?.message).toBe('The last correct model stays. Saves wait until definitions/a.json is fixed.')
  })

  it('gives no message row when the model is correct', () => {
    expect(modelProblemRows({ problems: [], data, stays: false })).toEqual([])
  })

  it('gives the error code and no path for a file that cannot be read', () => {
    const [row] = modelProblemRows({
      problems: [
        problem({
          message: "the file cannot be read (Error: EACCES: permission denied, open '/tmp/x/state.json')",
          source: 'state.json',
        }),
      ],
      data: undefined,
      stays: false,
    })
    expect(row).toMatchObject({ message: 'the file cannot be read (EACCES)', file: 'state.json' })
    expect(JSON.stringify(row)).not.toContain('/tmp')
  })

  it('gives a row with no file for a model folder that does not exist', () => {
    const [row] = modelProblemRows({
      problems: [problem({ message: 'the model folder /tmp/x/model does not exist', source: '/tmp/x/model' })],
      data: undefined,
      stays: false,
    })
    expect(row).toStrictEqual({ severity: 'error', message: 'the model folder does not exist', source: 'model' })
  })

  it('gives no file for a relative model folder that does not exist', () => {
    const [row] = modelProblemRows({
      problems: [problem({ message: 'the model folder model does not exist', source: 'model' })],
      data: undefined,
      stays: false,
    })
    expect(row.file).toBeUndefined()
  })

  it('gives no thing for a path of a refusal of the store that starts with the names of the payload', () => {
    const rows = modelProblemRows({
      problems: [
        problem({ message: 'The payload has no "model" key', path: ['payload', 'model'], source: 'state.json' }),
      ],
      data,
      stays: true,
    })
    expect(rows[0]).not.toHaveProperty('thing')
    expect(rows[0]).not.toHaveProperty('line')
  })
})
