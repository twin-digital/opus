import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { PROBLEMS_ID, PROBLEMS_REPORTER_ID, PROBLEM_LIMITS, createProblems, problemsInputs } from './problems.js'
import type { ProblemsPart, ProductProblem } from './problems.js'

const E = 'e_00000000-0000-4000-8000-000000000001'

const A: ProductProblem = {
  severity: 'error',
  message: 'Broken',
  source: 'model',
  file: 'state.json',
  line: 3,
  column: 12,
}
const B: ProductProblem = { severity: 'warning', message: 'Odd', source: 'model' }

const subsystem = createProblems()

const recorded = (input: { type: string; payload?: unknown }, source = PROBLEMS_REPORTER_ID): RecordedInput => ({
  seq: 1,
  source,
  type: input.type,
  payload: input.payload ?? null,
})

const apply = (part: ProblemsPart, key: string, problems: unknown, source = PROBLEMS_REPORTER_ID): ProblemsPart =>
  subsystem.apply(part, recorded({ type: 'problems/set', payload: { key, problems } }, source), {
    read: () => ({}),
  })

const refusal = (run: () => unknown): InputRefusedError => {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(InputRefusedError)
    return error as InputRefusedError
  }
  throw new Error('The input was not refused.')
}

describe('the names', () => {
  it('gives the IDs and the limits', () => {
    expect(PROBLEMS_ID).toBe('problems')
    expect(PROBLEMS_REPORTER_ID).toBe('problems-reporter')
    expect(PROBLEM_LIMITS).toEqual({
      keys: 100,
      problems: 500,
      message: 2000,
      key: 200,
      file: 500,
      label: 300,
      id: 200,
    })
    expect(subsystem.id).toBe('problems')
    expect(subsystem.inputs).toEqual(['problems/set'])
    expect(subsystem.initial).toEqual({})
    expect(problemsInputs.set({ key: 'model', problems: [A] })).toEqual({
      type: 'problems/set',
      payload: { key: 'model', problems: [A] },
    })
  })
})

describe('problems/set', () => {
  it('sets a key, keeps another key, and freezes the part', () => {
    const first = apply(subsystem.initial, 'model', [A, B])
    const second = apply(first, 'scripts', [{ severity: 'message', message: 'Hi', source: 'script' }])
    expect(first).toEqual({ model: [A, B] })
    expect(Object.keys(second)).toEqual(['model', 'scripts'])
    expect(second.model).toBe(first.model)
    expect(Object.isFrozen(second)).toBe(true)
    expect(Object.isFrozen(second.scripts[0])).toBe(true)
  })

  it('replaces the problems of a key', () => {
    const first = apply(subsystem.initial, 'model', [A, B])
    expect(apply(first, 'model', [B])).toEqual({ model: [B] })
  })

  it('removes the key for an empty list', () => {
    const first = apply(subsystem.initial, 'model', [A])
    expect(apply(first, 'model', [])).toEqual({})
    expect(Object.hasOwn(apply(first, 'model', []), 'model')).toBe(false)
  })

  it('gives the same part for an empty list of a key that is not there', () => {
    const first = apply(subsystem.initial, 'model', [A])
    expect(apply(first, 'other', [])).toBe(first)
  })

  it('gives the same part object for the same value', () => {
    const first = apply(subsystem.initial, 'model', [A, B])
    expect(apply(first, 'model', JSON.parse(JSON.stringify([A, B])))).toBe(first)
  })

  it('accepts each kind of thing', () => {
    const things = [
      { kind: 'entity', entity: E, label: 'Entity e_0000000' },
      { kind: 'component', entity: E, component: 'c_1', componentType: 'ct_1', label: 'x' },
      { kind: 'field', entity: E, component: 'c_1', field: 'fld_1', label: 'x' },
      { kind: 'component-type', componentType: 'ct_1', field: 'fld_1', label: 'x' },
      { kind: 'component-type', componentType: 'ct_1', label: 'x' },
      { kind: 'asset', asset: 'a_1', component: 'c_1', componentType: 'ct_1', field: 'fld_1', label: 'x' },
      { kind: 'script', script: 'Count', label: 'x' },
      { kind: 'view', view: 'Count', componentType: 'ct_1', label: 'x' },
    ]
    for (const thing of things) {
      expect(apply(subsystem.initial, 'model', [{ ...B, thing }]).model[0].thing).toEqual(thing)
    }
  })
})

describe('the refusals', () => {
  it('refuses a source that is not the problem list, with the message of the specification', () => {
    const error = refusal(() => apply(subsystem.initial, 'model', [A], 'page-1'))
    expect(error.problems.map((problem) => problem.message)).toEqual([
      'The input problems/set comes only from the problem list.',
    ])
  })

  it('accepts the sources of the option', () => {
    const own = createProblems({ sources: ['a', 'b'] })
    expect(
      own.apply({}, recorded({ type: 'problems/set', payload: { key: 'k', problems: [B] } }, 'b'), {
        read: () => ({}),
      }),
    ).toEqual({ k: [B] })
    expect(() =>
      own.apply({}, recorded({ type: 'problems/set', payload: { key: 'k', problems: [B] } }), { read: () => ({}) }),
    ).toThrow(InputRefusedError)
  })

  it('refuses a payload that is not valid', () => {
    for (const payload of [null, 5, [], {}, { key: 'a' }, { key: 'a', problems: 'x' }, { key: 5, problems: [] }]) {
      expect(() => subsystem.apply({}, recorded({ type: 'problems/set', payload }), { read: () => ({}) })).toThrow(
        InputRefusedError,
      )
    }
  })

  it('refuses a type that the part does not apply', () => {
    expect(() => subsystem.apply({}, recorded({ type: 'problems/x' }), { read: () => ({}) })).toThrow(InputRefusedError)
  })

  it.each([
    ['an empty key', ''],
    ['a key of 201 characters', 'k'.repeat(201)],
    ['a key with a control character', 'a\nb'],
  ])('refuses %s', (_name, key) => {
    expect(() => apply(subsystem.initial, key, [A])).toThrow(InputRefusedError)
  })

  it('accepts a key of 200 characters', () => {
    expect(Object.keys(apply(subsystem.initial, 'k'.repeat(200), [A]))).toHaveLength(1)
  })

  it('refuses the 101st key and accepts a change of one of the 100 keys', () => {
    let part: ProblemsPart = subsystem.initial
    for (let index = 0; index < 100; index += 1) {
      part = apply(part, `key-${String(index)}`, [A])
    }
    expect(Object.keys(part)).toHaveLength(100)
    const error = refusal(() => apply(part, 'key-100', [A]))
    expect(error.problems).toHaveLength(1)
    expect(apply(part, 'key-5', [B])['key-5']).toEqual([B])
  })

  it('refuses 501 problems and accepts 500', () => {
    expect(
      apply(
        subsystem.initial,
        'model',
        Array.from({ length: 500 }, () => B),
      ).model,
    ).toHaveLength(500)
    expect(() =>
      apply(
        subsystem.initial,
        'model',
        Array.from({ length: 501 }, () => B),
      ),
    ).toThrow(InputRefusedError)
  })

  it('refuses a severity that is not one of the three', () => {
    expect(() => apply(subsystem.initial, 'model', [{ ...B, severity: 'info' }])).toThrow(InputRefusedError)
    for (const severity of ['error', 'warning', 'message']) {
      expect(apply(subsystem.initial, 'model', [{ ...B, severity }]).model).toHaveLength(1)
    }
  })

  it('refuses a source that is not one of the five', () => {
    expect(() => apply(subsystem.initial, 'model', [{ ...B, source: 'page' }])).toThrow(InputRefusedError)
    for (const source of ['model', 'script', 'view', 'run', 'task']) {
      expect(apply(subsystem.initial, 'model', [{ ...B, source }]).model).toHaveLength(1)
    }
  })

  it('refuses a message of 0 and of 2001 characters, and accepts 1 and 2000', () => {
    expect(() => apply(subsystem.initial, 'model', [{ ...B, message: '' }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, message: 'm'.repeat(2001) }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, message: 7 }])).toThrow(InputRefusedError)
    apply(subsystem.initial, 'model', [{ ...B, message: 'm' }])
    apply(subsystem.initial, 'model', [{ ...B, message: 'm'.repeat(2000) }])
  })

  it.each(['/a', '\\a', 'C:/a', 'c:\\a', 'a/../b', '../a', 'a\\b', '', './a', 'a//b', 'a/'])(
    'refuses the file %j',
    (file) => {
      expect(() => apply(subsystem.initial, 'model', [{ ...B, file }])).toThrow(InputRefusedError)
    },
  )

  it('accepts a relative file and refuses a file of 501 characters', () => {
    expect(apply(subsystem.initial, 'model', [{ ...B, file: 'scripts/lib/a.ts' }]).model).toHaveLength(1)
    expect(apply(subsystem.initial, 'model', [{ ...B, file: 'a'.repeat(500) }]).model).toHaveLength(1)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, file: 'a'.repeat(501) }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, file: 5 }])).toThrow(InputRefusedError)
  })

  it('accepts a file name that holds two dots', () => {
    expect(apply(subsystem.initial, 'model', [{ ...B, file: 'a..b/c.ts' }]).model).toHaveLength(1)
  })

  it('refuses a column with no line, a line or column under 1, and a value that is not an integer', () => {
    expect(() => apply(subsystem.initial, 'model', [{ ...B, column: 2 }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, line: 0 }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, line: 1, column: 0 }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, line: 1.5 }])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, line: '1' }])).toThrow(InputRefusedError)
    expect(apply(subsystem.initial, 'model', [{ ...B, line: 1 }]).model).toHaveLength(1)
    expect(apply(subsystem.initial, 'model', [{ ...B, line: 1, column: 1 }]).model).toHaveLength(1)
  })

  it('refuses a thing with no label, an empty label, a label of 301 characters, and a missing ID', () => {
    expect(() => apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', entity: E } }])).toThrow(
      InputRefusedError,
    )
    expect(() =>
      apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', entity: E, label: '' } }]),
    ).toThrow(InputRefusedError)
    expect(() =>
      apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', entity: E, label: 'l'.repeat(301) } }]),
    ).toThrow(InputRefusedError)
    expect(
      apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', entity: E, label: 'l'.repeat(300) } }]).model,
    ).toHaveLength(1)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', label: 'x' } }])).toThrow(
      InputRefusedError,
    )
    expect(() =>
      apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'entity', entity: 'e'.repeat(201), label: 'x' } }]),
    ).toThrow(InputRefusedError)
    expect(() =>
      apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'field', entity: E, component: 'c', label: 'x' } }]),
    ).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, thing: { kind: 'planet', label: 'x' } }])).toThrow(
      InputRefusedError,
    )
    expect(() => apply(subsystem.initial, 'model', [{ ...B, thing: 'x' }])).toThrow(InputRefusedError)
  })

  it('refuses a problem that is not an object and a problem with an unknown member', () => {
    expect(() => apply(subsystem.initial, 'model', ['x'])).toThrow(InputRefusedError)
    expect(() => apply(subsystem.initial, 'model', [{ ...B, extra: 1 }])).toThrow(InputRefusedError)
  })

  it('changes nothing for a refused input', () => {
    const first = apply(subsystem.initial, 'model', [A])
    expect(() => apply(first, 'model', [{ ...B, file: '/a' }])).toThrow(InputRefusedError)
    expect(first).toEqual({ model: [A] })
  })
})
