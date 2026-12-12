import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { startCheck } from './check-program.js'
import { CodeCheckError, createCodeChecker } from './checker.js'
import type { CodeCheck, CodeKind, CodeRequest } from './problems.js'
import { viewRequest } from './view-test-support.js'

const TIMEOUT = 30_000
const SCRIPTS = '/virtual/project/scripts'
const VIEWS = '/virtual/project/views'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const definition = {
  id: COLOR,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
} as ComponentTypeDefinition
const SIDECAR = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })

const run = (request: CodeRequest, files: Record<string, string | true | null>): CodeCheck => {
  const running = startCheck(request)
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    running.give(Object.fromEntries(needs.map((path) => [path, path in files ? files[path] : null])))
  }
  return running.run()
}

const helperRequest = (kind: CodeKind, file: string, code: string): CodeRequest => {
  const folder = kind === 'script' ? SCRIPTS : VIEWS
  return { kind, name: file, code, sidecar: '', definitions: [], folder, root: folder, others: [], helper: true }
}

const checkHelper = (kind: CodeKind, file: string, code: string, files: Record<string, string | true | null> = {}) =>
  run(helperRequest(kind, file, code), files)

const checkScript = (code: string): CodeCheck =>
  run(
    {
      kind: 'script',
      name: 'A',
      code,
      sidecar: SIDECAR,
      definitions: [definition],
      folder: SCRIPTS,
      root: SCRIPTS,
      others: [],
    },
    {},
  )

describe('the check of a helper file', () => {
  it(
    'passes a correct helper file of the scripts folder with no problem and no warning',
    () => {
      const code =
        'export interface Box { x: number; w: number }\n' +
        'export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w\n'
      const result = checkHelper('script', 'rules.ts', code)
      expect(result.problems).toEqual([])
      expect(result.warnings).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'gives no props, no types, no handlers, and no problem about a default export or a sidecar',
    () => {
      const result = checkHelper('script', 'rules.ts', 'export const n = 1\n')
      expect(result).toEqual({ problems: [], more: 0, warnings: [] })
    },
    TIMEOUT,
  )

  it(
    'gives the problems of a script for a fetch, a reference directive, and an import of node:fs',
    () => {
      const code = '/// <reference path="x.d.ts" />\nimport "node:fs"\nexport const get = () => fetch("u")\n'
      const result = checkHelper('script', 'rules.ts', code)
      const expected = checkScript(code).problems.filter((problem) => problem.file === 'A.ts')
      expect(expected.length).toBeGreaterThanOrEqual(3)
      expect(result.problems).toEqual(expected.map((problem) => ({ ...problem, file: 'rules.ts' })))
      expect(result.problems.map(({ line }) => line)).toEqual(expect.arrayContaining([1, 2, 3]))
      for (const problem of result.problems) {
        expect(problem.column).toBeGreaterThan(0)
      }
    },
    TIMEOUT,
  )

  it(
    'gives the type error TS2322 at the line 1',
    () => {
      const result = checkHelper('script', 'rules.ts', "export const n: number = 'a'\n")
      expect(result.problems).toEqual([expect.objectContaining({ file: 'rules.ts', line: 1, code: 'TS2322' })])
    },
    TIMEOUT,
  )

  it(
    'passes a React helper file of the views folder, and gives the problem of a view for lodash',
    () => {
      const react =
        "import { useState } from 'react'\n" +
        'export const Picture = () => { const [n] = useState(1); return <p>{n}</p> }\n'
      expect(checkHelper('view', 'picture.tsx', react).problems).toEqual([])

      const code = "import lodash from 'lodash'\nexport const a = lodash\n"
      const result = checkHelper('view', 'picture.tsx', code)
      const expected = run(viewRequest(`${code}export default () => null\n`), {}).problems.filter(
        (problem) => problem.file === 'Count.tsx',
      )
      expect(expected.length).toBeGreaterThan(0)
      expect(result.problems).toEqual(expected.map((problem) => ({ ...problem, file: 'picture.tsx' })))
    },
    TIMEOUT,
  )

  it(
    'reads the imported helper file and gives its type errors and its rule problems',
    () => {
      const code = "import { n } from './other.ts'\nexport const m: string = n\n"
      const result = checkHelper('script', 'rules.ts', code, {
        'other.ts': "export const n = 1\nexport const g = () => fetch('u')\n",
      })
      expect(result.problems.map(({ file, line, code }) => ({ file, line, code }))).toEqual(
        expect.arrayContaining([
          { file: 'rules.ts', line: 2, code: 'TS2322' },
          { file: 'other.ts', line: 2, code: 'TS2304' },
        ]),
      )
    },
    TIMEOUT,
  )

  it(
    'runs in the check process with the files of the folder and gives the same problems',
    async () => {
      const checker = createCodeChecker({ timeoutMs: 20_000 })
      try {
        const texts = { 'other.ts': 'export const n = 1\n' }
        const files = { folder: SCRIPTS, texts }
        const code = "import { n } from './other.ts'\nexport const m: string = n\n"
        const result = await checker.checkHelper('script', 'rules.ts', code, files)
        expect(result.problems).toEqual(
          checkHelper('script', 'rules.ts', code, { 'other.ts': texts['other.ts'] }).problems,
        )
        expect(result.problems).toEqual([expect.objectContaining({ file: 'rules.ts', line: 2, code: 'TS2322' })])
        expect(await checker.checkHelper('script', 'rules.ts', 'export const n = 1\n', files)).toEqual({
          problems: [],
          more: 0,
          warnings: [],
        })
      } finally {
        await checker.close()
      }
    },
    TIMEOUT,
  )

  it(
    'ends a helper file of more than 262144 bytes with the size error before it starts a process',
    async () => {
      const started: number[] = []
      const checker = createCodeChecker({ onStarted: (pid) => started.push(pid) })
      try {
        const error = await checker
          .checkHelper('script', 'rules.ts', `export const s = '${'a'.repeat(262_144)}'\n`, { folder: SCRIPTS })
          .catch((caught: unknown) => caught)
        expect(error).toBeInstanceOf(CodeCheckError)
        expect((error as CodeCheckError).reason).toBe('size')
        expect(started).toEqual([])
      } finally {
        await checker.close()
      }
    },
    TIMEOUT,
  )
})
