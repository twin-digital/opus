// @vitest-environment node
import type { CodeCheck } from '@thrashplay/wishem-agent'
import { CodeCheckError } from '@thrashplay/wishem-agent'
import { describe, expect, it } from 'vitest'
import {
  CHECK_PROBLEMS_KEY,
  CHECK_RUNS_TEXT,
  codeCheckRows,
  type CodeCheckRowsContext,
} from '../scripts/code-check-problems.ts'
import { scriptThing } from '../scripts/script-problems.ts'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const FOLDER = '/tmp/work-1642/product/scripts'

const SCRIPT_NAMES = ['Count.ts', 'Count.script.json', 'Count.script.gen.ts', 'util.ts']
const VIEW_NAMES = ['Count.tsx', 'Count.view.json']

const scriptContext = (over: Partial<CodeCheckRowsContext> = {}): CodeCheckRowsContext => ({
  kind: 'script',
  name: 'Count',
  folder: FOLDER,
  names: SCRIPT_NAMES,
  componentType: COUNTER,
  labelOf: (type) => (type === COUNTER ? 'Counter' : undefined),
  ...over,
})

const viewContext = (over: Partial<CodeCheckRowsContext> = {}): CodeCheckRowsContext =>
  scriptContext({ kind: 'view', folder: '/tmp/work-1642/product/views', names: VIEW_NAMES, ...over })

const check = (over: Partial<CodeCheck> = {}): CodeCheck => ({ problems: [], more: 0, warnings: [], ...over })

const THING = { kind: 'script', script: 'Count', componentType: COUNTER, label: 'Script Count · Counter' }

describe('the constants', () => {
  it('names the key and the running text', () => {
    expect(CHECK_PROBLEMS_KEY).toBe('check')
    expect(CHECK_RUNS_TEXT).toBe('The code check of the scripts and the views runs.')
  })
})

describe('codeCheckRows: problems', () => {
  it('gives no row for a check that passes', () => {
    expect(codeCheckRows(check(), scriptContext())).toEqual([])
  })

  it('gives an error row with the code, the line, the column, and the thing', () => {
    const rows = codeCheckRows(
      check({
        problems: [
          { file: 'Count.ts', message: "Type 'number' is not assignable.", line: 7, column: 4, code: 'TS2322' },
        ],
      }),
      scriptContext(),
    )
    expect(rows).toEqual([
      {
        severity: 'error',
        source: 'script',
        file: 'Count.ts',
        line: 7,
        column: 4,
        message: "TS2322 Type 'number' is not assignable.",
        thing: THING,
      },
    ])
  })

  it('gives the message only for a problem with no code', () => {
    const [row] = codeCheckRows(
      check({ problems: [{ file: 'Count.ts', message: 'Odd.', line: 1, column: 1 }] }),
      scriptContext(),
    )
    expect(row.message).toBe('Odd.')
  })

  it('gives the line and no column for a problem with a line and no column', () => {
    const [row] = codeCheckRows(check({ problems: [{ file: 'Count.ts', message: 'Odd.', line: 3 }] }), scriptContext())
    expect(row).toMatchObject({ line: 3 })
    expect(row).not.toHaveProperty('column')
  })

  it('gives no line and no column for a problem with no line', () => {
    const [row] = codeCheckRows(
      check({ problems: [{ file: 'Count.ts', message: 'Odd.', column: 3 }] }),
      scriptContext(),
    )
    expect(row).not.toHaveProperty('line')
    expect(row).not.toHaveProperty('column')
  })

  it('uses the source view for a view', () => {
    const [row] = codeCheckRows(check({ problems: [{ file: 'Count.tsx', message: 'Odd.', line: 2 }] }), viewContext())
    expect(row).toMatchObject({ source: 'view', file: 'Count.tsx' })
  })

  it('gives the problem of a helper file with its file and no thing', () => {
    const [row] = codeCheckRows(check({ problems: [{ file: 'util.ts', message: 'Odd.', line: 2 }] }), scriptContext())
    expect(row).toMatchObject({ file: 'util.ts', source: 'script' })
    expect(row).not.toHaveProperty('thing')
  })

  it('gives the thing for a problem of the sidecar', () => {
    const [row] = codeCheckRows(check({ problems: [{ file: 'Count.script.json', message: 'Odd.' }] }), scriptContext())
    expect(row.thing).toEqual(THING)
  })
})

describe('codeCheckRows: warnings', () => {
  it('gives a warning row with the file of the folder and the rest of the text', () => {
    const rows = codeCheckRows(
      check({ warnings: ['Count.script.json: the prop "old" names the field f_1, which c_1 does not have'] }),
      scriptContext(),
    )
    expect(rows).toEqual([
      {
        severity: 'warning',
        source: 'script',
        file: 'Count.script.json',
        message: 'the prop "old" names the field f_1, which c_1 does not have',
        thing: THING,
      },
    ])
  })

  it('gives a warning with the whole text and no file when the start is not a file of the folder', () => {
    const [row] = codeCheckRows(check({ warnings: ['Other.json: a text', 'No file here.'] }), scriptContext())
    expect(row).toEqual({ severity: 'warning', source: 'script', message: 'Other.json: a text' })
  })

  it('gives each warning one row', () => {
    const rows = codeCheckRows(check({ warnings: ['one', 'util.ts: two'] }), scriptContext())
    expect(rows.map((row) => row.message)).toEqual(['one', 'two'])
    expect(rows[1]).toMatchObject({ file: 'util.ts' })
  })
})

describe('codeCheckRows: more', () => {
  it('gives one message row for the problems that are not shown', () => {
    const rows = codeCheckRows(check({ more: 10 }), scriptContext())
    expect(rows).toEqual([
      {
        severity: 'message',
        source: 'script',
        file: 'Count.ts',
        message: '10 more problems of Count.ts are not shown.',
        thing: THING,
      },
    ])
  })

  it('names the view file for a view', () => {
    const [row] = codeCheckRows(check({ more: 2 }), viewContext())
    expect(row).toMatchObject({ file: 'Count.tsx', message: '2 more problems of Count.tsx are not shown.' })
  })
})

describe('codeCheckRows: a check that does not end', () => {
  it.each(['time', 'memory', 'size', 'files', 'busy', 'failed'] as const)('gives one message row for %s', (reason) => {
    const rows = codeCheckRows(new CodeCheckError(reason, 'The check stopped.'), scriptContext())
    expect(rows).toEqual([
      { severity: 'message', source: 'script', file: 'Count.ts', message: 'The check stopped.', thing: THING },
    ])
  })

  it('gives no row for closed', () => {
    expect(codeCheckRows(new CodeCheckError('closed', 'The tool server is closing.'), scriptContext())).toEqual([])
  })

  it('gives one message row for another error', () => {
    const rows = codeCheckRows(new Error('Boom.'), viewContext())
    expect(rows).toMatchObject([{ severity: 'message', source: 'view', file: 'Count.tsx', message: 'Boom.' }])
  })

  it('gives one message row for a value that is not an error', () => {
    expect(codeCheckRows('odd', scriptContext())).toMatchObject([{ severity: 'message', message: 'odd' }])
  })
})

describe('codeCheckRows: the thing', () => {
  it('gives the label of a script with the label of its type', () => {
    expect(codeCheckRows(check({ more: 1 }), scriptContext())[0]?.thing).toEqual(THING)
  })

  it('gives the first 10 characters of the type for a type with no label', () => {
    const rows = codeCheckRows(check({ more: 1 }), scriptContext({ labelOf: () => undefined }))
    expect(rows[0]?.thing).toEqual({
      kind: 'script',
      script: 'Count',
      componentType: COUNTER,
      label: `Script Count · ${COUNTER.slice(0, 10)}`,
    })
  })

  it('gives no component type and the plain label when the sidecar names none', () => {
    const rows = codeCheckRows(check({ more: 1 }), scriptContext({ componentType: undefined }))
    expect(rows[0]?.thing).toEqual({ kind: 'script', script: 'Count', label: 'Script Count' })
  })

  it('gives the thing of a view', () => {
    expect(codeCheckRows(check({ more: 1 }), viewContext())[0]?.thing).toEqual({
      kind: 'view',
      view: 'Count.tsx',
      componentType: COUNTER,
      label: 'View Count · Counter',
    })
  })

  it('gives the plain label of a view with no component type', () => {
    expect(codeCheckRows(check({ more: 1 }), viewContext({ componentType: undefined }))[0]?.thing).toEqual({
      kind: 'view',
      view: 'Count.tsx',
      label: 'View Count',
    })
  })
})

describe('scriptThing', () => {
  it('gives the thing of a script', () => {
    expect(scriptThing('Count', COUNTER, () => 'Counter')).toEqual(THING)
    expect(scriptThing('Count', undefined, () => 'Counter')).toEqual({
      kind: 'script',
      script: 'Count',
      label: 'Script Count',
    })
  })
})

describe('codeCheckRows: the paths', () => {
  it.each([
    ['../x/y.ts', 'y.ts'],
    ['/tmp/a/b.ts', 'b.ts'],
    ['C:\\x\\b.ts', 'b.ts'],
    ['lib/../../z.ts', 'z.ts'],
  ])('gives no file and the last name for the problem file %s', (file, last) => {
    const [row] = codeCheckRows(
      check({ problems: [{ file, message: 'Odd.', line: 4, column: 2, code: 'TS1' }] }),
      scriptContext(),
    )
    expect(row).not.toHaveProperty('file')
    expect(row).not.toHaveProperty('thing')
    expect(row.message).toBe(`${last}: TS1 Odd.`)
  })

  it('holds the folder in no text of a row', () => {
    const rows = codeCheckRows(
      check({
        problems: [
          { file: 'Count.ts', message: `Cannot find ${FOLDER}/lib/x.ts here`, line: 1 },
          { file: '/tmp/a/b.ts', message: `see ${FOLDER}/Count.ts` },
        ],
        warnings: [`Count.script.json: wrote ${FOLDER}/Count.script.gen.ts`, `outside ${FOLDER}/util.ts`],
        more: 3,
      }),
      scriptContext(),
    )
    rows.push(
      ...codeCheckRows(new CodeCheckError('failed', `The process failed at ${FOLDER}/Count.ts`), scriptContext()),
    )
    expect(rows.length).toBeGreaterThan(5)
    expect(JSON.stringify(rows)).not.toContain('/tmp/work-1642')
    expect(rows[0]?.message).toBe('Cannot find lib/x.ts here')
  })
})
