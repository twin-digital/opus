import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import { TASK_STOPPED, type TaskEntry, type TasksPart } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { colorFault, updatePart } from '../test/stage.js'
import { failedRunMessage, runProblemRows, withoutPaths, withRunFailure } from './run-problems.js'

const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const TYPE = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const OTHER_TYPE = 'ct_aaaaaaaa-8b47-4d0a-9e51-6c2f7a1b0d35'

const product: Model = {
  definitions: [{ id: TYPE, label: 'Color', fields: [] }],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [
        { id: COMPONENT, type: TYPE, enabled: true, fields: {} },
        { id: 'c_orphan', type: OTHER_TYPE, enabled: true, fields: {} },
      ],
    },
  ],
  assets: [],
}

const task = (patch: Partial<TaskEntry> = {}): TaskEntry =>
  ({
    status: 'failed',
    entity: ENTITY,
    script: 'Job',
    error: 'The task failed on purpose.',
    ...patch,
  }) as TaskEntry

const FOLDER = '/tmp/wishem-run-problems'

const holdsNoLeak = (rows: readonly ProductProblem[]) => {
  const text = JSON.stringify(rows)
  expect(text).not.toContain(FOLDER)
  expect(text).not.toContain('file://')
  expect(text).not.toContain('   at')
}

describe('runProblemRows', () => {
  it('gives the row of a fault with a line, the file, and the thing', () => {
    const rows = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: COMPONENT, line: 4 })),
      tasks: undefined,
      product,
    })
    expect(rows).toEqual([
      {
        severity: 'error',
        source: 'run',
        message: 'The script Color failed at the event time/advance: boom',
        file: 'Color.ts',
        line: 4,
        thing: {
          kind: 'component',
          entity: ENTITY,
          component: COMPONENT,
          componentType: TYPE,
          label: `Entity ${ENTITY.slice(0, 10)} · Color`,
        },
      },
    ])
  })

  it('gives a fault with no line a row with no line', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: COMPONENT })),
      tasks: undefined,
      product,
    })
    expect(row).not.toHaveProperty('line')
    expect(row.file).toBe('Color.ts')
  })

  it('gives a fault of the proxy of the script host (entity empty) no file and no thing', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: '', component: '', line: 3 })),
      tasks: undefined,
      product,
    })
    expect(row.message).toBe('The script Color failed at the event time/advance: boom')
    expect(row).not.toHaveProperty('file')
    expect(row).not.toHaveProperty('thing')
  })

  it('gives a row for a wait with the callout text, the sidecar, and the component type', () => {
    const rows = runProblemRows({
      update: updatePart(null, {
        waiting: [{ script: 'Wait', componentType: TYPE, missing: [{ prop: 'speed', field: 'f_gone' }] }],
      }),
      tasks: undefined,
      product,
    })
    expect(rows).toEqual([
      {
        severity: 'warning',
        source: 'run',
        message:
          'The script Wait waits for the field f_gone of the prop "speed". The component type Color does not have it. The script runs again when the field comes back or when the script changes.',
        file: 'Wait.script.json',
        thing: { kind: 'component-type', componentType: TYPE, label: 'Color' },
      },
    ])
  })

  it('names a type with no definition by its full ID in the message and by 10 characters in the thing', () => {
    const [row] = runProblemRows({
      update: updatePart(null, {
        waiting: [{ script: 'Wait', componentType: OTHER_TYPE, missing: [{ prop: 'a', field: 'f' }] }],
      }),
      tasks: undefined,
      product,
    })
    expect(row.message).toContain(`The component type ${OTHER_TYPE} does not have it.`)
    expect(row.thing).toEqual({
      kind: 'component-type',
      componentType: OTHER_TYPE,
      label: OTHER_TYPE.slice(0, 10),
    })
  })

  it('uses the first 10 characters of a type with no definition in the label of a component', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: 'c_orphan' })),
      tasks: undefined,
      product,
    })
    expect(row.thing).toEqual({
      kind: 'component',
      entity: ENTITY,
      component: 'c_orphan',
      componentType: OTHER_TYPE,
      label: `Entity ${ENTITY.slice(0, 10)} · ${OTHER_TYPE.slice(0, 10)}`,
    })
  })

  it('gives a component that the model does not have the label Entity <short ID> and no componentType', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: 'c_unknown' })),
      tasks: undefined,
      product,
    })
    expect(row.thing).toEqual({
      kind: 'component',
      entity: ENTITY,
      component: 'c_unknown',
      label: `Entity ${ENTITY.slice(0, 10)}`,
    })
  })

  it('gives the thing no type label when there is no model', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: COMPONENT })),
      tasks: undefined,
      product: undefined,
    })
    expect(row.thing?.label).toBe(`Entity ${ENTITY.slice(0, 10)}`)
  })

  it('gives a row for a failed task, with and without an error', () => {
    const tasks: TasksPart = {
      [COMPONENT]: task(),
      c_orphan: task({ error: null, script: 'Other' }),
    }
    const rows = runProblemRows({ update: undefined, tasks, product })
    expect(rows).toEqual([
      {
        severity: 'error',
        source: 'task',
        message: 'The task of the script Job failed: The task failed on purpose.',
        file: 'Job.ts',
        thing: {
          kind: 'component',
          entity: ENTITY,
          component: COMPONENT,
          componentType: TYPE,
          label: `Entity ${ENTITY.slice(0, 10)} · Color`,
        },
      },
      {
        severity: 'error',
        source: 'task',
        message: 'The task of the script Other failed.',
        file: 'Other.ts',
        thing: {
          kind: 'component',
          entity: ENTITY,
          component: 'c_orphan',
          componentType: OTHER_TYPE,
          label: `Entity ${ENTITY.slice(0, 10)} · ${OTHER_TYPE.slice(0, 10)}`,
        },
      },
    ])
  })

  it('gives no row for interrupted, idle, working, and a stopped task', () => {
    const tasks: TasksPart = {
      a: task({ status: 'interrupted' }),
      b: task({ status: 'idle', error: null }),
      c: task({ status: 'working', error: null }),
      d: task({ error: TASK_STOPPED }),
    }
    expect(runProblemRows({ update: undefined, tasks, product })).toEqual([])
  })

  it('gives the fault, the waits, then the failed tasks, in code-point order', () => {
    const rows = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: COMPONENT }), {
        waiting: [
          { script: 'W2', componentType: TYPE, missing: [{ prop: 'a', field: 'f' }] },
          { script: 'W1', componentType: TYPE, missing: [{ prop: 'a', field: 'f' }] },
        ],
      }),
      tasks: { c_b: task({ script: 'B' }), c_a: task({ script: 'A' }) },
      product,
    })
    expect(rows.map((row) => row.file)).toEqual(['Color.ts', 'W2.script.json', 'W1.script.json', 'A.ts', 'B.ts'])
  })

  it('gives no row with no part', () => {
    expect(runProblemRows({ update: undefined, tasks: undefined, product })).toEqual([])
    expect(runProblemRows({ update: updatePart(null), tasks: {}, product })).toEqual([])
  })

  it('removes each path and each stack from the rows', () => {
    const rows = runProblemRows({
      update: updatePart(
        colorFault({
          entity: ENTITY,
          component: COMPONENT,
          message: `cannot open ${FOLDER}/data.txt (file://${FOLDER}/x.ts?load=12)`,
        }),
      ),
      tasks: { [COMPONENT]: task({ error: `failed in ${FOLDER}/Job.ts` }) },
      product,
    })
    expect(rows[0].message).toBe('The script Color failed at the event time/advance: cannot open data.txt (x.ts)')
    expect(rows[1].message).toBe('The task of the script Job failed: failed in Job.ts')
    holdsNoLeak(rows)
  })

  it('cuts a long message to 2000 characters', () => {
    const [row] = runProblemRows({
      update: updatePart(colorFault({ entity: ENTITY, component: COMPONENT, message: 'x'.repeat(2500) })),
      tasks: undefined,
      product,
    })
    expect(row.message).toHaveLength(2000)
    expect(row.message.endsWith('…')).toBe(true)
  })
})

describe('withoutPaths', () => {
  it.each([
    ['/a/b/c.txt', 'c.txt'],
    ['C:\\a\\b.txt', 'b.txt'],
    ['C:/a/b.txt', 'b.txt'],
    ['file:///a/b.ts?load=12', 'b.ts'],
    ['cannot open "/a/b/c.txt" now', 'cannot open "c.txt" now'],
    ['at (/a/b/c.ts:3:4) here', 'at (c.ts:3:4) here'],
    ['one /a/b.ts, two /c/d.ts; three', 'one b.ts, two d.ts; three'],
    ['no path here', 'no path here'],
    ['a relative a/b.txt stays', 'a relative a/b.txt stays'],
    ['a / b', 'a / b'],
    ['path=/home/x/y', 'path=y'],
    ['[/home/x/y.txt]', '[y.txt]'],
    ['a,/home/x/y.txt', 'a,y.txt'],
  ])('changes %j to %j', (text, expected) => {
    expect(withoutPaths(text)).toBe(expected)
  })
})

describe('failedRunMessage', () => {
  const entry = (patch: Partial<ConstructEntry>): ConstructEntry => ({
    want: 'running',
    startTime: 'running',
    startSeq: 1,
    status: 'pending',
    ...patch,
  })

  it('gives the message of a failed entry, with no path', () => {
    expect(failedRunMessage(entry({ status: 'failed', message: `cannot start ${FOLDER}/x.ts` }))).toBe(
      'cannot start x.ts',
    )
  })

  it('cuts the message to 2000 characters', () => {
    expect(failedRunMessage(entry({ status: 'failed', message: 'y'.repeat(2500) }))).toHaveLength(2000)
  })

  it.each(['pending', 'running', 'stopped', 'starting'] as const)('gives nothing for the status %s', (status) => {
    expect(failedRunMessage(entry({ status: status as ConstructEntry['status'], message: 'text' }))).toBeUndefined()
  })

  it('gives nothing for a failed entry with no message, and for no entry', () => {
    expect(failedRunMessage(entry({ status: 'failed' }))).toBeUndefined()
    expect(failedRunMessage(entry({ status: 'failed', message: '' }))).toBeUndefined()
    expect(failedRunMessage(undefined)).toBeUndefined()
  })
})

describe('withRunFailure', () => {
  const row = (patch: Partial<ProductProblem> = {}): ProductProblem => ({
    severity: 'error',
    source: 'script',
    message: 'the code file cannot be loaded: X',
    ...patch,
  })

  it('adds one row of the source run, with no file and no thing, after the rows', () => {
    const problems = [row({ message: 'other' })]
    const result = withRunFailure(problems, 'The product cannot start.')
    expect(result).toEqual([problems[0], { severity: 'error', source: 'run', message: 'The product cannot start.' }])
    expect(problems).toHaveLength(1)
  })

  it('gives the same array object when there is no failure', () => {
    const problems = [row()]
    expect(withRunFailure(problems, undefined)).toBe(problems)
  })

  it('leaves the row out when a row holds the same message and file', () => {
    const problems = [row({ file: 'Count.ts' })]
    expect(withRunFailure(problems, 'Count.ts: the code file cannot be loaded: X')).toBe(problems)
  })

  it('leaves the row out when the row has no file and its message is in the failure', () => {
    const problems = [row()]
    expect(withRunFailure(problems, 'Count.ts: the code file cannot be loaded: X')).toBe(problems)
  })

  it('adds the row when the file of the other row is not in the failure', () => {
    const problems = [row({ file: 'Other.ts' })]
    expect(withRunFailure(problems, 'Count.ts: the code file cannot be loaded: X')).toHaveLength(2)
  })

  it('adds the row when the message of the other row is not in the failure', () => {
    const problems = [row({ file: 'Count.ts', message: 'something else' })]
    expect(withRunFailure(problems, 'Count.ts: the code file cannot be loaded: X')).toHaveLength(2)
  })

  it('leaves the row out when a check row reports the same syntax error', () => {
    const problems = [
      row({ file: 'Count.ts', line: 6, column: 1, message: 'TS1128 Declaration or statement expected.' }),
    ]
    const failure = 'Count.ts: the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected'
    expect(withRunFailure(problems, failure)).toBe(problems)
  })

  it('adds the row when the check row of a syntax error is of a different file', () => {
    const problems = [
      row({ file: 'Color.ts', line: 6, column: 1, message: 'TS1128 Declaration or statement expected.' }),
    ]
    const failure = 'Count.ts: the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected'
    expect(withRunFailure(problems, failure)).toHaveLength(2)
  })

  it('compares the last names of the paths', () => {
    const problems = [row({ file: '../node_modules/p/x.js', message: 'cannot load ../node_modules/p/x.js' })]
    const same = withRunFailure(problems, 'The scripts failed: cannot load /a/node_modules/p/x.js')
    expect(same).toBe(problems)
  })
})
