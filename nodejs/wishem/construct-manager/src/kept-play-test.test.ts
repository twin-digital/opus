import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COUNT_FIELD, COUNTER_COMPONENT, COLOR_COMPONENT } from '@thrashplay/wishem-sample-product'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  KEPT_PLAY_TEST_NAME,
  checkExpectations,
  describeFailure,
  formatKeptPlayTest,
  keptPlayTestPath,
  parseKeptPlayTest,
} from './kept-play-test.js'
import type { KeptPlayTest } from './kept-play-test.js'
import type { PlayTestResult } from './play-test-run.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const NO_COMPONENT = 'c_00000000-0000-4000-8000-000000000000'

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

const good = (): Record<string, unknown> => ({
  rule: '3 ticks add 3 to count',
  steps: [{ advance: { ticks: 3 } }],
  expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
})

const parse = (value: unknown, name = 'count-adds-three') =>
  parseKeptPlayTest(name, typeof value === 'string' ? value : JSON.stringify(value), model)

const problemsOf = (value: unknown, name?: string) => {
  const result = parse(value, name)
  if (result.ok) {
    throw new Error('the file is correct')
  }
  return result.problems
}

describe('names and paths', () => {
  it('gives the path of a kept play-test', () => {
    expect(keptPlayTestPath('count-adds-one')).toBe('tests/count-adds-one.playtest.json')
  })

  it('accepts and refuses names', () => {
    for (const name of ['a', 'count-adds-1', 'a'.repeat(64)]) {
      expect(KEPT_PLAY_TEST_NAME.test(name)).toBe(true)
    }
    for (const name of ['', 'Count Adds', '-a', 'a-', 'a--b', 'a_b', 'a'.repeat(65)]) {
      expect(KEPT_PLAY_TEST_NAME.test(name)).toBe(false)
    }
  })
})

describe('parseKeptPlayTest', () => {
  it('parses a correct file', () => {
    expect(parse(good())).toEqual({
      ok: true,
      test: {
        name: 'count-adds-three',
        rule: '3 ticks add 3 to count',
        steps: [{ advance: { ticks: 3 } }],
        expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
      },
    })
  })

  it('parses set, send, and advance steps with their references', () => {
    const value = {
      ...good(),
      steps: [
        { set: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 5 } },
        { send: { component: COUNTER_COMPONENT, name: 'add', values: { n: 1 } } },
        { advance: { ticks: 1000 } },
      ],
      expect: [{ step: 3, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 5 }],
    }
    expect(parse(value).ok).toBe(true)
  })

  it('gives a problem for a text that is not JSON', () => {
    const problems = problemsOf('{ nope')
    expect(problems).toHaveLength(1)
    expect(problems[0]?.path).toBe('')
    expect(problems[0]?.text).toMatch(/not JSON/)
  })

  it('gives a problem for a value that is not an object', () => {
    expect(problemsOf('[]')[0]?.path).toBe('')
  })

  it('gives a problem for an extra key', () => {
    const problems = problemsOf({ ...good(), extra: 1 })
    expect(problems).toHaveLength(1)
    expect(problems[0]?.path).toBe('')
    expect(problems[0]?.text).toContain('extra')
  })

  it('gives a problem for an extra key of an expect item', () => {
    const value = good()
    value.expect = [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3, more: true }]
    const problems = problemsOf(value)
    expect(problems.map((problem) => problem.path)).toEqual(['expect[0]'])
  })

  it('gives a problem for a missing rule', () => {
    const value = good()
    delete value.rule
    expect(problemsOf(value).map((problem) => problem.path)).toEqual(['rule'])
  })

  it('gives a problem for an empty rule and for a rule of 501 characters', () => {
    expect(problemsOf({ ...good(), rule: '' }).map((problem) => problem.path)).toEqual(['rule'])
    expect(problemsOf({ ...good(), rule: 'a'.repeat(501) }).map((problem) => problem.path)).toEqual(['rule'])
    expect(parse({ ...good(), rule: 'a'.repeat(500) }).ok).toBe(true)
  })

  it('gives a problem for 0 steps and for 201 steps', () => {
    expect(problemsOf({ ...good(), steps: [], expect: [] }).map((problem) => problem.path)).toEqual(['steps', 'expect'])
    const steps = Array.from({ length: 201 }, () => ({ advance: { ticks: 1 } }))
    expect(problemsOf({ ...good(), steps }).map((problem) => problem.path)).toEqual(['steps'])
    expect(parse({ ...good(), steps: steps.slice(0, 200) }).ok).toBe(true)
  })

  it('gives a problem for a step of a wrong form', () => {
    const problems = problemsOf({ ...good(), steps: [{ jump: 1 }] })
    expect(problems.map((problem) => problem.path)).toEqual(['steps[0]'])
    expect(problems[0]?.text).toContain('advance')
  })

  it('gives a problem for advance ticks of 0 and of 1001', () => {
    expect(problemsOf({ ...good(), steps: [{ advance: { ticks: 0 } }] })[0]?.path).toBe('steps[0].advance.ticks')
    expect(problemsOf({ ...good(), steps: [{ advance: { ticks: 1001 } }] })[0]?.path).toBe('steps[0].advance.ticks')
  })

  it('gives a problem for 10001 ticks, and accepts 10000', () => {
    const steps = (ticks: number[]) => ticks.map((count) => ({ advance: { ticks: count } }))
    const many = steps([1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1])
    const problems = problemsOf({ ...good(), steps: many })
    expect(problems.map((problem) => problem.path)).toEqual(['steps'])
    expect(problems[0]?.text).toContain('10000')
    expect(parse({ ...good(), steps: many.slice(0, 10) }).ok).toBe(true)
  })

  it('gives a problem for 0 and for 51 expect items', () => {
    expect(problemsOf({ ...good(), expect: [] }).map((problem) => problem.path)).toEqual(['expect'])
    const item = { step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }
    expect(problemsOf({ ...good(), expect: Array.from({ length: 51 }, () => item) }).map((p) => p.path)).toEqual([
      'expect',
    ])
    expect(parse({ ...good(), expect: Array.from({ length: 50 }, () => item) }).ok).toBe(true)
  })

  it('gives a problem for an expect of a set step', () => {
    const value = {
      ...good(),
      steps: [{ set: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 1 } }, { advance: { ticks: 1 } }],
    }
    const problems = problemsOf(value)
    expect(problems).toHaveLength(1)
    expect(problems[0]?.path).toBe('expect[0].step')
    expect(problems[0]?.text).toContain('advance')
  })

  it('gives a problem for a step number above the count and for 0', () => {
    const item = { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }
    const problems = problemsOf({
      ...good(),
      expect: [
        { step: 2, ...item },
        { step: 0, ...item },
      ],
    })
    expect(problems.map((problem) => problem.path)).toEqual(['expect[0].step', 'expect[1].step'])
    expect(problems[0]?.text).toContain('1 step')
  })

  it('gives a problem for a component that the model does not have', () => {
    const value = good()
    value.expect = [{ step: 1, component: NO_COMPONENT, field: COUNT_FIELD, value: 3 }]
    const problems = problemsOf(value)
    expect(problems.map((problem) => problem.path)).toEqual(['expect[0].component'])
    expect(problems[0]?.text).toContain(NO_COMPONENT)
  })

  it('gives a problem for a field that the component type does not have', () => {
    const value = good()
    value.expect = [{ step: 1, component: COUNTER_COMPONENT, field: 'fld_none', value: 3 }]
    const problems = problemsOf(value)
    expect(problems.map((problem) => problem.path)).toEqual(['expect[0].field'])
    expect(problems[0]?.text).toContain('fld_none')
  })

  it('gives a problem for a component or a field of a step that the model does not have', () => {
    const value = {
      ...good(),
      steps: [
        { set: { component: NO_COMPONENT, field: COUNT_FIELD, value: 1 } },
        { set: { component: COLOR_COMPONENT, field: COUNT_FIELD, value: 1 } },
        { send: { component: NO_COMPONENT, name: 'x' } },
        { advance: { ticks: 1 } },
      ],
      expect: [{ step: 4, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
    }
    expect(problemsOf(value).map((problem) => problem.path)).toEqual([
      'steps[0].set.component',
      'steps[1].set.field',
      'steps[2].send.component',
    ])
  })

  it('gives a problem for a name that breaks the rule', () => {
    const problems = problemsOf(good(), 'Count Adds')
    expect(problems.map((problem) => problem.path)).toEqual(['name'])
    expect(problems[0]?.text).toContain('a-z')
  })

  it('checks the references only when the form is correct', () => {
    const problems = problemsOf({
      ...good(),
      rule: '',
      expect: [{ step: 9, component: NO_COMPONENT, field: 'x', value: 1 }],
    })
    expect(problems.map((problem) => problem.path)).toEqual(['rule'])
  })
})

describe('formatKeptPlayTest', () => {
  it('writes the keys rule, steps, and expect with two spaces and a line end', () => {
    const test: KeptPlayTest = {
      name: 'count-adds-three',
      rule: 'r',
      steps: [{ advance: { ticks: 3 } }],
      expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
    }
    const text = formatKeptPlayTest(test)
    expect(text).toBe(`${JSON.stringify({ rule: test.rule, steps: test.steps, expect: test.expect }, null, 2)}\n`)
    expect(text).not.toContain('"name"')
  })

  it('round-trips through parseKeptPlayTest', () => {
    const test: KeptPlayTest = {
      name: 'round-trip',
      rule: 'a rule',
      steps: [
        { set: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 5 } },
        { send: { component: COUNTER_COMPONENT, name: 'add', values: { n: 1 } } },
        { advance: { ticks: 2 } },
      ],
      expect: [{ step: 3, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 106 }],
    }
    expect(parseKeptPlayTest('round-trip', formatKeptPlayTest(test), model)).toEqual({ ok: true, test })
  })
})

describe('checkExpectations', () => {
  const test: KeptPlayTest = {
    name: 'count-adds-three',
    rule: 'r',
    steps: [{ advance: { ticks: 3 } }],
    expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 3 }],
  }
  const resultOf = (count: number | null, extra: Partial<PlayTestResult> = {}): PlayTestResult => ({
    construct: 'play-test',
    start: [],
    steps: [
      {
        step: 1,
        kind: 'advance',
        ok: true,
        time: { ticks: 3, now: 150 },
        values:
          count === null ?
            []
          : [
              {
                id: COUNTER_COMPONENT,
                entity: 'e',
                type: 't',
                typeLabel: 'Counter',
                enabled: true,
                fields: [{ id: COUNT_FIELD, label: 'Count', value: count }],
              },
            ],
      },
    ],
    faults: [],
    tasks: [],
    ...extra,
  })

  it('gives no failure for a pass', () => {
    expect(checkExpectations(test, resultOf(3), model)).toEqual([])
  })

  it('gives a failure for a wrong value, with the labels of the model', () => {
    expect(checkExpectations(test, resultOf(6), model)).toEqual([
      {
        kind: 'value',
        step: 1,
        component: COUNTER_COMPONENT,
        typeLabel: 'Counter',
        field: COUNT_FIELD,
        fieldLabel: 'count',
        expected: 3,
        actual: 6,
      },
    ])
  })

  it('gives a failure with the value undefined for a removed component', () => {
    const failures = checkExpectations(test, resultOf(null), model)
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ kind: 'value', actual: undefined, typeLabel: 'Counter', fieldLabel: 'count' })
  })

  it('gives a failure for a fault', () => {
    const faults = [{ step: 1, script: 'Count', event: 'time/advance', entity: 'e', component: 'c', message: 'boom' }]
    expect(checkExpectations(test, resultOf(3, { faults }), model)).toEqual([
      { kind: 'fault', step: 1, script: 'Count', event: 'time/advance', message: 'boom' },
    ])
  })

  it('gives a failure for a stop, and none for a step that did not run', () => {
    const stopped = { step: 1, reason: 'refused' as const, text: 'The script Count has no handler "fly".' }
    const result: PlayTestResult = { construct: 'play-test', start: [], steps: [], faults: [], tasks: [], stopped }
    expect(checkExpectations(test, result, model)).toEqual([{ kind: 'stopped', ...stopped }])
  })

  it('uses isEqual for list values', () => {
    const lists: KeptPlayTest = {
      ...test,
      expect: [{ step: 1, component: COUNTER_COMPONENT, field: COUNT_FIELD, value: ['a', 'b'] }],
    }
    const result = resultOf(0)
    const step = result.steps[0]
    if (step.kind === 'advance') {
      step.values[0]?.fields.splice(0, 1, { id: COUNT_FIELD, label: 'Count', value: ['a', 'b'] })
    }
    expect(checkExpectations(lists, result, model)).toEqual([])
  })
})

describe('describeFailure', () => {
  it('gives the labels and the IDs of a value failure', () => {
    expect(
      describeFailure({
        kind: 'value',
        step: 1,
        component: COUNTER_COMPONENT,
        typeLabel: 'Counter',
        field: COUNT_FIELD,
        fieldLabel: 'Count',
        expected: 3,
        actual: 6,
      }),
    ).toBe(`step 1: Counter (${COUNTER_COMPONENT}) field Count (${COUNT_FIELD}): expected 3, got 6`)
  })

  it('says that a removed component has no value', () => {
    const line = describeFailure({
      kind: 'value',
      step: 2,
      component: 'c_x',
      typeLabel: 'Counter',
      field: 'fld_y',
      fieldLabel: 'Count',
      expected: 'a',
      actual: undefined,
    })
    expect(line).toBe('step 2: Counter (c_x) field Count (fld_y): expected "a", got no value')
  })

  it('describes a fault', () => {
    expect(describeFailure({ kind: 'fault', step: 1, script: 'Count', event: 'time/advance', message: 'boom' })).toBe(
      'step 1: the script Count failed at time/advance: boom',
    )
  })

  it('describes a refused step and other stops', () => {
    expect(
      describeFailure({ kind: 'stopped', step: 1, reason: 'refused', text: 'The script Count has no handler "fly".' }),
    ).toBe('step 1: the step was refused: The script Count has no handler "fly".')
    expect(describeFailure({ kind: 'stopped', step: 2, reason: 'limit', text: 'too long' })).toBe(
      'step 2: the run stopped (limit): too long',
    )
  })
})
