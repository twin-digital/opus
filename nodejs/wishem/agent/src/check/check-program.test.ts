import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { createCheckSession, GLOBAL_FETCH_PROBLEM, startCheck } from './check-program.js'
import { nodeFs, type HostFs } from './host.js'
import { installPackage, makeProject, touchLock } from './packages-test-support.js'
import type { CodeCheck, CodeRequest } from './problems.js'

const FOLDER = '/virtual/project/scripts'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const TIMEOUT = 30_000

const definition = {
  id: COLOR,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
} as ComponentTypeDefinition

const SIDECAR = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })
const HEAD = "import type { Handlers } from './A.script.gen.ts'\n"
const GOOD = `${HEAD}export default { 'time/advance': () => ({ color: '#fff' }) } satisfies Handlers\n`

type Start = typeof startCheck

const requestOf = (code: string, extra: Partial<CodeRequest> = {}): CodeRequest => ({
  kind: 'script',
  name: 'A',
  code,
  sidecar: SIDECAR,
  definitions: [definition],
  folder: FOLDER,
  root: FOLDER,
  others: [],
  ...extra,
})

const check = (
  code: string,
  files: Record<string, string | true | null> = {},
  extra: Partial<CodeRequest> = {},
  start: Start = startCheck,
): CodeCheck => {
  const running = start(requestOf(code, extra))
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    running.give(Object.fromEntries(needs.map((path) => [path, path in files ? files[path] : null])))
  }
  return running.run()
}

describe('startCheck', () => {
  it(
    'passes the code of a script and gives the types and the props',
    () => {
      const result = check(GOOD)
      expect(result.problems).toEqual([])
      expect(result.more).toBe(0)
      expect(result.props).toEqual({ color: COLOR_FIELD })
      expect(result.types).toContain('export interface Props')
      expect(result.types).toContain('checkScript')
    },
    TIMEOUT,
  )

  it(
    'gives no warning for a field that the prop map does not name',
    () => {
      const size = { id: 'fld_00000000-0000-4000-8000-000000000001', label: 'size', type: 'number' }
      const definitions = [{ ...definition, fields: [...definition.fields, size] } as ComponentTypeDefinition]
      const result = check(GOOD, {}, { definitions })
      expect(result.problems).toEqual([])
      expect(result.warnings).toEqual([])
    },
    TIMEOUT,
  )

  it('asks for the files that the code imports', () => {
    const running = startCheck(requestOf("import { v } from './h.ts'\nexport default {}"))
    expect(running.needs()).toEqual(['h.ts'])
    running.give({ 'h.ts': 'export const v = 1' })
    expect(running.needs()).toEqual([])
  })

  it(
    'finds a wrong type with the file, the line, and the code',
    () => {
      const code = `${HEAD}export default {\n  'time/advance': (): { color: number } => ({ color: 1 }),\n} satisfies Handlers\n`
      const [problem] = check(code).problems
      expect(problem).toMatchObject({ file: 'A.ts', line: 3, code: 'TS2322' })
    },
    TIMEOUT,
  )

  it(
    'gives console and the web globals of a task, and no other global of Node.js or the browser',
    () => {
      expect(check(`console.log('a')\n${GOOD}`).problems).toEqual([])
      const unknown = `process.exit(1)\nsetTimeout(() => undefined, 1)\nwindow.alert('a')\n${GOOD}`
      expect(check(unknown).problems).toHaveLength(3)
    },
    TIMEOUT,
  )

  it(
    'finds syntax that Node.js cannot strip',
    () => {
      const result = check(`${GOOD}enum E { A }\n`)
      expect(result.problems.map((problem) => problem.code)).toContain('TS1294')
    },
    TIMEOUT,
  )

  it(
    'finds a value import with a js path and accepts a ts path',
    () => {
      const files = { 'colors.ts': 'export const COLORS = []' }
      const refused = check(`import { COLORS } from './colors.js'\nvoid COLORS\n${GOOD}`, files)
      expect(refused.problems.map((problem) => problem.message)).toContain(
        'Node.js does not load "./colors.js". Use the path "./colors.ts".',
      )
      expect(check(`import { COLORS } from './colors.ts'\nvoid COLORS\n${GOOD}`, files).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'gives a problem of the sidecar and the syntax problems, and no type problem',
    () => {
      const result = check('export default {\nconst x: number = "a"', {}, { sidecar: '{' })
      expect(result.problems[0]).toEqual({
        file: 'A.script.json',
        message: 'A.script.json: the text is not valid JSON',
      })
      expect(result.problems.slice(1).every((problem) => problem.file === 'A.ts')).toBe(true)
      expect(result.types).toBeUndefined()
      expect(result.props).toBeUndefined()
    },
    TIMEOUT,
  )

  it(
    'gives a problem for a component type with no definition, and no types',
    () => {
      const result = check(GOOD, {}, { definitions: [] })
      expect(result.problems).toEqual([
        { file: 'A.script.json', message: `A.script.json: the component type ${COLOR} has no definition` },
      ])
      expect(result.types).toBeUndefined()
    },
    TIMEOUT,
  )

  it(
    'refuses a comment that drops a type problem in an imported file',
    () => {
      const files = { 'h.ts': "export const v = 1\n// @ts-ignore\nimport 'node:fs'\n" }
      expect(check(`import { v } from './h.ts'\nvoid v\n${GOOD}`, files).problems).toEqual([
        { file: 'h.ts', message: '@ts-ignore is not permitted.', line: 2, column: 1 },
      ])
    },
    TIMEOUT,
  )

  it(
    'refuses the import of a declaration file in the code and in an imported file',
    () => {
      const files = {
        'm.d.ts': "declare module 'plain'\n",
        'h.ts': "import './m.d.ts'\nexport const v = 1\n",
      }
      const message = 'The declaration file "./m.d.ts" cannot be imported.'
      expect(check(`import './m.d.ts'\n${GOOD}`, files).problems).toEqual([
        { file: 'A.ts', message, line: 1, column: 8 },
      ])
      expect(check(`import { v } from './h.ts'\nvoid v\n${GOOD}`, files).problems).toEqual([
        { file: 'h.ts', message, line: 1, column: 8 },
      ])
    },
    TIMEOUT,
  )

  it.each(['js', 'mjs'])(
    'refuses a module, an unknown package, and a value of a type package in a .%s helper',
    (ending) => {
      const helper = `h.${ending}`
      const files = {
        [helper]:
          "export * from 'node:fs'\nexport const load = () => import('left-pad')\nexport { isTask } from '@thrashplay/wishem-scripts'\n",
      }
      expect(check(`import './${helper}'\n${GOOD}`, files).problems).toEqual([
        {
          file: helper,
          message: `The module "node:fs" cannot be imported. A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.`,
          line: 1,
          column: 15,
        },
        {
          file: helper,
          message: `The module "left-pad" cannot be imported. A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.`,
          line: 2,
          column: 34,
        },
        {
          file: helper,
          message: 'Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".',
          line: 3,
          column: 24,
        },
      ])
    },
    TIMEOUT,
  )

  it(
    'refuses a require, a path out of the folder, and a file that does not resolve in a JavaScript helper',
    () => {
      const files = {
        'h.ts': "export * from './i.js'\n",
        'i.js': "require('node:fs')\nimport '../secret.js'\nimport '/etc/hostname'\nimport './x.cjs'\n",
      }
      const { problems } = check(`import './h.ts'\n${GOOD}`, files)
      expect(problems.map((problem) => [problem.file, problem.line, problem.message])).toEqual([
        [
          'i.js',
          1,
          `The module "node:fs" cannot be imported. A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.`,
        ],
        ['i.js', 2, 'The file "../secret.js" is out of the folder.'],
        ['i.js', 3, 'The file "/etc/hostname" is out of the folder.'],
        ['i.js', 4, "Cannot find module './x.cjs' or its corresponding type declarations."],
      ])
    },
    TIMEOUT,
  )

  it.each<[string, Record<string, string>]>([
    ['./k.cjs', { 'k.cjs': 'exports.v = 1\n' }],
    ['./k', { 'k.js': 'exports.v = 1\n' }],
    ['./k', { 'k.json': '{"v":1}' }],
    ['./d', { 'd/index.js': 'exports.v = 1\n' }],
    ['./d', { 'd/package.json': '{"main":"m.js"}', 'd/m.js': 'exports.v = 1\n' }],
  ])(
    'passes a require of %s that Node.js loads, with the files %o',
    (specifier, targets) => {
      const files = { 'h.js': `exports.v = require('${specifier}').v\n`, ...targets }
      expect(check(`import './h.js'\n${GOOD}`, files).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'refuses a require that Node.js cannot load',
    () => {
      const files = { 'h.js': "require('./gone')\n" }
      expect(check(`import './h.js'\n${GOOD}`, files).problems.map((problem) => problem.message)).toEqual([
        "Cannot find module './gone' or its corresponding type declarations.",
      ])
    },
    TIMEOUT,
  )

  it.each(["import { v } from './k.cjs'\nexport { v }\n", "export { v } from './k.cjs'\n"])(
    'passes a helper with %j that Node.js loads',
    (text) => {
      const files = { 'h.js': text, 'k.cjs': 'exports.v = 1\n' }
      expect(check(`import './h.js'\n${GOOD}`, files).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'refuses an import that Node.js cannot load',
    () => {
      const files = { 'h.js': "import './gone.cjs'\n" }
      expect(check(`import './h.js'\n${GOOD}`, files).problems.map((problem) => problem.message)).toEqual([
        "Cannot find module './gone.cjs' or its corresponding type declarations.",
      ])
    },
    TIMEOUT,
  )

  it(
    'passes a JavaScript helper that imports a file of the folder and the value task',
    () => {
      const files = {
        'h.js': "import { task } from '@thrashplay/wishem-scripts'\nexport { v } from './i.mjs'\nexport { task }\n",
        'i.mjs': 'export const v = 1\n',
      }
      expect(check(`import { v } from './h.js'\nvoid v\n${GOOD}`, files).problems).toEqual([])
    },
    TIMEOUT,
  )

  it.each(['h.js', 'h.mjs'])(
    'reports the global fetch and the global process in the helper %s',
    (helper) => {
      const files = {
        [helper]:
          "export const a = () => fetch('u')\nexport const b = () => globalThis.fetch('u')\nexport const c = () => process.getBuiltinModule('node:fs')\nexport const d = () => globalThis.process.getBuiltinModule('node:fs')\n",
      }
      const { problems } = check(`import './${helper}'\n${GOOD}`, files)
      expect(
        problems.map(({ file, line, column, code, message }) => [file, line, column, code, message.split('.')[0]]),
      ).toEqual([
        [helper, 1, 24, 'TS2304', 'fetch is not a global of a script'],
        [helper, 2, 35, 'TS7017', 'fetch is not a global of a script'],
        [helper, 3, 24, 'TS2591', "Cannot find name 'process'"],
        [helper, 4, 35, 'TS7017', expect.stringContaining('globalThis')],
      ])
    },
    TIMEOUT,
  )

  it(
    'reports the global fetch in a file that TypeScript does not read for the path that Node.js loads',
    () => {
      const files = { x: "fetch('u')\n", 'x.ts': 'export {}\n', 'h.js': "import './x'\n" }
      const { problems } = check(`import './h.js'\n${GOOD}`, files)
      expect(problems).toContainEqual({ file: 'x', line: 1, column: 1, code: 'TS2304', message: GLOBAL_FETCH_PROBLEM })
    },
    TIMEOUT,
  )

  it(
    'reports the global fetch and process with brackets in a JavaScript helper',
    () => {
      const files = { 'h.js': "export const a = globalThis['fetch']\nexport const b = globalThis['process']\n" }
      const { problems } = check(`import './h.js'\n${GOOD}`, files)
      expect(problems.map(({ line, code }) => [line, code])).toEqual([
        [1, 'TS7053'],
        [2, 'TS7053'],
      ])
    },
    TIMEOUT,
  )

  it.each([
    ["global.fetch('u')", 'TS2304'],
    ['global.process', 'TS2304'],
    ["global['fe' + 'tch']", 'TS2304'],
    ['const { fetch: f } = global', 'TS2304'],
    ['export const o = { global }', 'TS18004'],
    ['globalThis.global', 'TS7017'],
    ["globalThis['fe' + 'tch']('u')", 'TS7053'],
    ['export const a = (k) => globalThis[k]', 'TS7053'],
    ["globalThis['global']", 'TS7053'],
    ['const { process: p } = globalThis', 'TS2339'],
    ['const { global: g } = globalThis', 'TS2339'],
    ["const { [`fe${'tch'}`]: f } = globalThis", 'TS2339'],
    ["const { ['fe' + 'tch']: f } = globalThis", 'TS2537'],
    ['export const a = (k) => { const { [k]: v } = globalThis; return v }', 'TS2538'],
    ['export const a = (k) => { let v; ({ [k]: v } = globalThis); return v }', 'TS2538'],
    ['const { ...r } = globalThis; r.fetch', 'TS2339'],
    ["const { ...r } = globalThis; r['fe' + 'tch']", 'TS7053'],
  ])(
    'refuses a way to a refused global in a JavaScript helper: %s',
    (line, code) => {
      const { problems } = check(`import './h.js'\n${GOOD}`, { 'h.js': `${line}\nexport {}\n` })
      expect(problems.map((problem) => [problem.file, problem.line, problem.code])).toEqual([['h.js', 1, code]])
    },
    TIMEOUT,
  )

  it(
    'gives a JavaScript helper no other type problem',
    () => {
      const files = {
        'h.js':
          'export const download = (fetch, url) => fetch(url)\nconst process = { a: 1 }\nexport const n = process.a\nexport const o = process.fetch\nexport const p = missing + Math.nope\nconst global = {}\nexport const g = global.fetch\nexport const q = (k) => { const { [k]: v } = { a: 1 }; return v }\n',
      }
      expect(check(`import './h.js'\n${GOOD}`, files).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'orders the sidecar, the rules, the syntax, the types, and the default export',
    () => {
      const sidecarOnly = check(
        `import 'node:fs'\nexport default {`,
        {},
        { others: [{ name: 'B', componentType: COLOR }] },
      )
      expect(sidecarOnly.problems.map((problem) => problem.file)).toEqual(['A.ts', 'A.script.json', 'A.ts'])
      expect(sidecarOnly.problems[0].message).toContain('node:fs')
      expect(sidecarOnly.problems[1].message).toContain('same component type')
      const typed = check(`import 'node:fs'\nconst n: number = 's'\nexport default { start: 3 }\n`)
      expect(typed.problems.map((problem) => problem.code ?? problem.message.slice(0, 6))).toEqual(['The mo', 'TS2322'])
    },
    TIMEOUT,
  )

  it(
    'gives the default export problem when the code has no other problem',
    () => {
      expect(check('export default 3\n').problems).toEqual([
        { file: 'A.ts', message: 'A.ts: the default export is not an object of handlers', line: 1, column: 1 },
      ])
    },
    TIMEOUT,
  )

  it(
    'holds at most 50 problems and counts the others',
    () => {
      const lines = Array.from({ length: 60 }, (_, index) => `export const v${String(index)}: number = 's'`)
      const result = check(`${lines.join('\n')}\nexport default {}\n`)
      expect(result.problems).toHaveLength(50)
      expect(result.more).toBe(10)
    },
    TIMEOUT,
  )

  it(
    'holds no absolute path in a message that names a file',
    () => {
      const files = { 'h.ts': 'export const v = 1' }
      const code = `import * as h from './h.ts'\nexport const w: string = h\nexport default {}\n`
      const messages = check(code, files).problems.map((problem) => problem.message)
      expect(messages.some((message) => message.includes('import("h")'))).toBe(true)
      expect(messages.join('\n')).not.toMatch(/\/virtual|\/home|\/workspace/)
    },
    TIMEOUT,
  )

  it(
    'refuses import x = require() of a helper file',
    () => {
      const files = { 'h.ts': 'export const v = 1' }
      const { problems } = check(`import h = require('./h.ts')\nvoid h\nexport default {}\n`, files)
      expect(problems.map((problem) => problem.code)).toContain('TS1294')
    },
    TIMEOUT,
  )

  it(
    'reports no problem twice',
    () => {
      const result = check(`import x from '../a.ts'\nimport y from '../a.ts'\nexport default {}\n`)
      expect(new Set(result.problems.map((problem) => JSON.stringify(problem))).size).toBe(result.problems.length)
    },
    TIMEOUT,
  )

  it(
    'does not report a refused import of a helper file as a rule problem',
    () => {
      const files = { 'h.ts': "import fs from 'node:fs'\nexport const v = fs" }
      const result = check(`import { v } from './h.ts'\nvoid v\nexport default {}\n`, files)
      expect(result.problems.some((problem) => problem.message.includes('cannot be imported'))).toBe(false)
    },
    TIMEOUT,
  )
})

const spyFs = (): { fs: HostFs; reads: string[] } => {
  const reads: string[] = []
  const note = <T>(path: string, value: T): T => (reads.push(path), value)
  return {
    reads,
    fs: {
      readFile: (path) => note(path, nodeFs.readFile(path)),
      fileExists: (path) => note(path, nodeFs.fileExists(path)),
      directoryExists: (path) => note(path, nodeFs.directoryExists(path)),
      realpath: (path) => note(path, nodeFs.realpath(path)),
      getDirectories: (path) => note(path, nodeFs.getDirectories(path)),
    },
  }
}

describe('the cache of the check', () => {
  it(
    'reads no file of a package in the second and the third check',
    () => {
      const { fs, reads } = spyFs()
      const session = createCheckSession(fs)
      const code = `import type { Script } from '@thrashplay/wishem-scripts'\n${GOOD}`
      const first = check(code, {}, {}, session.startCheck)
      expect(first.problems).toEqual([])
      expect(reads.length).toBeGreaterThan(0)
      const after = reads.length
      expect(check(code, {}, {}, session.startCheck).problems).toEqual([])
      expect(check(`${code}\n// changed`, {}, {}, session.startCheck).problems).toEqual([])
      expect(reads.length).toBe(after)
      expect(
        reads.every((path) => path.startsWith(dirname(ts.getDefaultLibFilePath({}))) || !path.startsWith(FOLDER)),
      ).toBe(true)
    },
    TIMEOUT,
  )

  it(
    'finds a helper file that does not exist, appears, changes, and goes',
    () => {
      const session = createCheckSession()
      const code = `import { v } from './h.ts'\nexport const w: number = v\nexport default {}\n`
      const run = (files: Record<string, string | null>) =>
        check(code, files, {}, session.startCheck).problems.map((problem) => problem.code ?? problem.message)
      const missing = run({ 'h.ts': null })
      const appears = run({ 'h.ts': 'export const v = 1' })
      const changes = run({ 'h.ts': "export const v = 'a'" })
      const goes = run({ 'h.ts': null })
      expect(missing).toEqual(['TS2307'])
      expect(appears).toEqual([])
      expect(changes).toEqual(['TS2322'])
      expect(goes).toEqual(['TS2307'])
      expect(missing).not.toEqual(appears)
      expect(appears).not.toEqual(changes)
      expect(changes).not.toEqual(goes)
    },
    TIMEOUT,
  )
})

describe('the packages of the side of a script', () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  const project = (lists: Parameters<typeof makeProject>[0]): string => {
    const root = makeProject(lists)
    roots.push(root)
    return root
  }
  const checkIn = (
    root: string,
    code: string,
    start: Start = startCheck,
    files: Record<string, string> = {},
  ): CodeCheck => {
    const running = start(requestOf(code, { folder: join(root, 'product', 'scripts'), root }))
    for (let round = 0; round < 20; round++) {
      const needs = running.needs()
      if (needs.length === 0) {
        break
      }
      running.give(Object.fromEntries(needs.map((path) => [path, files[path.replace('product/scripts/', '')] ?? null])))
    }
    return running.run()
  }
  const importOf = (name: string, call = `${name}(1)`): string =>
    `import { ${name} } from '${name}'\n${HEAD}${call}\nexport default {} satisfies Handlers\n`

  it(
    'gives the TypeScript problem of a wrong argument of a package of the side',
    () => {
      const root = project({ product: { dependencies: ['noise'] } })
      installPackage(root, 'product', 'noise')
      expect(checkIn(root, importOf('noise')).problems).toEqual([])
      const { problems } = checkIn(root, importOf('noise', "noise('x')"))
      expect(problems).toHaveLength(1)
      expect(problems[0]).toMatchObject({ file: 'A.ts', code: 'TS2345' })
      expect(problems[0].message).not.toContain('Cannot find module')
    },
    TIMEOUT,
  )

  it(
    'resolves a package that has only @types',
    () => {
      const root = project({ product: { dependencies: ['noise', '@types/noise'] } })
      installPackage(root, 'product', 'noise', 'types-package')
      expect(checkIn(root, importOf('noise')).problems).toEqual([])
      expect(checkIn(root, importOf('noise', "noise('x')")).problems[0]).toMatchObject({ code: 'TS2345' })
    },
    TIMEOUT,
  )

  it(
    'gives TS2307 for a package that is not installed',
    () => {
      const root = project({ product: { dependencies: ['noise'] } })
      const { problems } = checkIn(root, importOf('noise'))
      expect(problems).toHaveLength(1)
      expect(problems[0]).toMatchObject({ file: 'A.ts', code: 'TS2307', line: 1 })
    },
    TIMEOUT,
  )

  it(
    'gives TS7016 for a package with JavaScript only',
    () => {
      const root = project({ product: { dependencies: ['plain'] } })
      installPackage(root, 'product', 'plain', 'plain')
      const { problems } = checkIn(root, importOf('plain'))
      expect(problems).toHaveLength(1)
      expect(problems[0]).toMatchObject({ file: 'A.ts', code: 'TS7016' })
      expect(problems[0].message).toContain('plain')
    },
    TIMEOUT,
  )

  it(
    'applies the package rules to a JavaScript helper',
    () => {
      const root = project({
        product: { dependencies: ['noise', 'plain', 'gone'], devDependencies: ['dev'] },
        workbench: { dependencies: ['png'] },
      })
      installPackage(root, 'product', 'noise')
      installPackage(root, 'product', 'plain', 'plain')
      installPackage(root, 'product', 'dev')
      const helper = ['noise', 'plain', 'gone', 'dev', 'png'].map((name) => `export * from '${name}'\n`).join('')
      const code = `import './h.js'\n${HEAD}export default {} satisfies Handlers\n`
      const { problems } = checkIn(root, code, startCheck, { 'h.js': helper })
      expect(problems).toEqual([
        {
          file: 'h.js',
          message: "Could not find a declaration file for module 'plain'.",
          line: 2,
          column: 15,
          code: 'TS7016',
        },
        {
          file: 'h.js',
          message: "Cannot find module 'gone' or its corresponding type declarations.",
          line: 3,
          column: 15,
          code: 'TS2307',
        },
        {
          file: 'h.js',
          message:
            'Import only types of "dev": it is in devDependencies of product/package.json. Move it to dependencies to import a value.',
          line: 4,
          column: 15,
        },
        {
          file: 'h.js',
          message:
            'The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.',
          line: 5,
          column: 15,
        },
      ])
    },
    TIMEOUT,
  )

  it(
    'keeps the types of an import that has a value problem, and not of one that has a package problem',
    () => {
      const root = project({ product: { devDependencies: ['dev'] }, workbench: { dependencies: ['png'] } })
      const code = `import { v } from 'dev'\nimport { w } from 'png'\nvoid v\nvoid w\n${HEAD}export default {} satisfies Handlers\n`
      const { problems } = checkIn(root, code)
      expect(problems.map((problem) => [problem.line, problem.code])).toEqual([
        [2, undefined],
        [1, undefined],
        [1, 'TS2307'],
      ])
    },
    TIMEOUT,
  )

  it.each(['// @ts-ignore', '// @ts-expect-error', '/* @ts-ignore */'])(
    'refuses %s before the import of a package with no types',
    (comment) => {
      const root = project({ product: { dependencies: ['plain'] } })
      installPackage(root, 'product', 'plain', 'plain')
      const { problems } = checkIn(root, `${comment}\n${importOf('plain')}`)
      expect(problems.map((problem) => problem.message)).toEqual([
        `${/@[\w-]+/.exec(comment)?.[0] ?? ''} is not permitted.`,
      ])
    },
    TIMEOUT,
  )

  it(
    'resolves the package again after an install between two checks of one session',
    () => {
      const root = project({ product: { dependencies: ['noise'] } })
      const session = createCheckSession()
      const start = session.startCheck.bind(session)
      expect(checkIn(root, importOf('noise'), start).problems.map((problem) => problem.code)).toEqual(['TS2307'])
      installPackage(root, 'product', 'noise')
      touchLock(root, 'lockfileVersion: 9\nimporters: {}\n')
      expect(checkIn(root, importOf('noise'), start).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'keeps the resolution of one session when no install changes the lock file',
    () => {
      const root = project({ product: { dependencies: ['noise'] } })
      const session = createCheckSession()
      const start = session.startCheck.bind(session)
      expect(checkIn(root, importOf('noise'), start).problems).toHaveLength(1)
      installPackage(root, 'product', 'noise')
      expect(checkIn(root, importOf('noise'), start).problems).toHaveLength(1)
    },
    TIMEOUT,
  )

  it(
    'refuses a package of the other side and reads no file of that side',
    () => {
      const root = project({ product: { dependencies: ['noise'] }, workbench: { dependencies: ['png'] } })
      installPackage(root, 'product', 'noise')
      installPackage(root, 'workbench', 'png', 'typed', 'export declare function png(seed: number): number\n')
      const paths: string[] = []
      const spy: HostFs = {
        readFile: (path) => (paths.push(path), nodeFs.readFile(path)),
        fileExists: (path) => (paths.push(path), nodeFs.fileExists(path)),
        directoryExists: (path) => (paths.push(path), nodeFs.directoryExists(path)),
        realpath: (path) => (paths.push(path), nodeFs.realpath(path)),
        getDirectories: (path) => (paths.push(path), nodeFs.getDirectories(path)),
      }
      const session = createCheckSession(spy)
      const start = session.startCheck.bind(session)
      const { problems } = checkIn(root, importOf('png'), start)
      expect(problems).toHaveLength(1)
      expect(problems[0].message).toBe(
        'The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.',
      )
      expect(checkIn(root, importOf('noise'), start).problems).toEqual([])
      expect(paths.some((path) => path.includes(join(root, 'product')))).toBe(true)
      expect(paths.filter((path) => path.includes(join(root, 'workbench')))).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'reads no file of the other side for a specifier that leaves its package',
    () => {
      const root = project({ product: { dependencies: ['noise'] }, workbench: { dependencies: ['png'] } })
      installPackage(root, 'product', 'noise')
      installPackage(root, 'workbench', 'png', 'typed', "export declare const secret: 'workbench-secret'\n")
      const reads: string[] = []
      const spy: HostFs = { ...nodeFs, readFile: (path) => (reads.push(path), nodeFs.readFile(path)) }
      const session = createCheckSession(spy)
      const start = session.startCheck.bind(session)
      const specifier = 'noise/../../../workbench/node_modules/png/index'
      const code = `import { secret } from '${specifier}'\n${HEAD}secret\nexport default {} satisfies Handlers\n`
      const { problems } = checkIn(root, code, start)
      expect(problems.map((problem) => problem.message)).toEqual([
        `The module "${specifier}" cannot be imported. A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of product/package.json.`,
      ])
      expect(reads.filter((path) => path.includes(join(root, 'workbench')))).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'gives the module problem for fs with fs in dependencies',
    () => {
      const root = project({ product: { dependencies: ['fs'] } })
      installPackage(root, 'product', 'fs')
      const { problems } = checkIn(root, importOf('fs', "fs('a')"))
      expect(problems[0].message).toContain('The module "fs" cannot be imported.')
    },
    TIMEOUT,
  )
})

describe('the handlers of a check', () => {
  const custom = (object: string) => `${HEAD}export default ${object} satisfies Handlers<'player-input' | 'jump'>\n`

  it(
    'gives the keys of the default export of a script, in the order of the code',
    () => {
      const code = custom("{ 'player-input': () => ({}), 'time/advance': () => ({}), start: () => ({}) }")
      expect(check(code).handlers).toEqual(['player-input', 'time/advance', 'start'])
    },
    TIMEOUT,
  )

  it(
    'gives them for a script with a type problem',
    () => {
      const result = check(custom('{ jump: () => ({ color: 1 }) }'))
      expect(result.problems).not.toEqual([])
      expect(result.handlers).toEqual(['jump'])
    },
    TIMEOUT,
  )

  it(
    'gives them for a default export of the type any, and with a sidecar problem',
    () => {
      expect(check('export default { jump: () => undefined } as any\n').handlers).toEqual(['jump'])
      expect(check('export default { jump: () => undefined }\n', {}, { sidecar: '{' }).handlers).toEqual(['jump'])
    },
    TIMEOUT,
  )

  it(
    'gives an empty list for a default export that is not an object of handlers',
    () => {
      expect(check('export default [1]\n').handlers).toEqual([])
      expect(check('export const x = 1\n').handlers).toEqual([])
    },
    TIMEOUT,
  )

  const TYPED = "Handlers<'player-input' | 'jump'>"
  const WITHOUT = "{ 'time/advance': () => ({}) }"
  const WITH = "{ 'player-input': () => ({}), 'time/advance': () => ({}) }"
  const typed = (code: string) => check(`${HEAD}${code}\n`).handlers

  it.each([
    ['an inline literal', (o: string) => `export default ${o}`],
    ['a variable with a type annotation', (o: string) => `const h: ${TYPED} = ${o}\nexport default h`],
    ['as', (o: string) => `export default ${o} as ${TYPED}`],
    ['a variable with as', (o: string) => `const h = ${o} as ${TYPED}\nexport default h`],
    ['as of a variable', (o: string) => `const h = ${o}\nexport default h as ${TYPED}`],
    ['satisfies', (o: string) => `export default ${o} satisfies ${TYPED}`],
    ['parentheses', (o: string) => `export default ((${o}) as ${TYPED})`],
    ['an export specifier', (o: string) => `const h: ${TYPED} = ${o}\nexport { h as default }`],
    ['a chain of variables', (o: string) => `const a: ${TYPED} = ${o}\nconst b: ${TYPED} = a\nexport default b`],
  ])(
    'takes the keys of the code, not of a type: %s',
    (_, code) => {
      expect(typed(code(WITHOUT))).toEqual(['time/advance'])
      expect(typed(code(WITH))).toEqual(['player-input', 'time/advance'])
    },
    TIMEOUT,
  )

  it(
    'takes the keys of a literal of a helper file',
    () => {
      const files = { 'h.ts': 'const h: Record<string, () => void> = { jump: () => {} }\nexport default h\n' }
      expect(check("import h from './h.ts'\nexport default h\n", files).handlers).toEqual(['jump'])
    },
    TIMEOUT,
  )

  it(
    'puts the keys of a spread at the place of the spread',
    () => {
      const code = [
        `const base: ${TYPED} = { jump: () => ({}) }`,
        `export default { start: () => ({}), ...base, 'time/advance': () => ({}) } satisfies ${TYPED}`,
      ]
      expect(typed(code.join('\n'))).toEqual(['start', 'jump', 'time/advance'])
    },
    TIMEOUT,
  )

  it(
    'takes no optional key of the type of a spread with no literal',
    () => {
      const code = `const make = (): ${TYPED} => ({})\nexport default { ...make(), start: () => ({}) }`
      expect(typed(code)).toEqual(['start'])
    },
    TIMEOUT,
  )

  it(
    'takes a shorthand and a method property',
    () => {
      const code = "const jump = () => ({})\nexport default { 'player-input'() { return {} }, jump }"
      expect(typed(code)).toEqual(['player-input', 'jump'])
    },
    TIMEOUT,
  )

  it.each([
    ['a call that declares optional handlers', `const make = (): ${TYPED} => ({})\nexport default make()`, []],
    ['a declared constant', `declare const h: ${TYPED}\nexport default h`, []],
    ['as of a call', `const make = () => ({ jump: () => ({}) })\nexport default make() as ${TYPED}`, ['jump']],
    [
      'a call with an inferred type',
      "export default Object.freeze({ jump: () => ({}), 'time/advance': () => ({}) })",
      ['jump', 'time/advance'],
    ],
  ])(
    'takes the required keys of the value when there is no literal: %s',
    (_, code, names) => {
      expect(typed(code)).toEqual(names)
    },
    TIMEOUT,
  )

  const F = '() => object'
  const FLAG = 'declare const flag: boolean\nconst f = () => ({})\n'

  it.each([
    ['a conditional with an empty object', `${FLAG}export default flag ? { 'player-input': f } : {}`, []],
    ['two types with different names', `declare const h: { jump: ${F} } | { start: ${F} }\nexport default h`, []],
    ['a spread of a condition', `${FLAG}export default { ...(flag && { 'player-input': f }) }`, []],
    [
      'two types with one name in common',
      `declare const h: { jump: ${F}; start: ${F} } | { jump: ${F} }\nexport default h`,
      ['jump'],
    ],
  ])(
    'takes only the keys that each member of a union requires: %s',
    (_, code, names) => {
      expect(typed(code)).toEqual(names)
    },
    TIMEOUT,
  )

  it(
    'gives no value for a view',
    () => {
      const sidecar = JSON.stringify({ kind: 'react', componentType: COLOR, props: { color: COLOR_FIELD } })
      expect(check('export default () => null\n', {}, { kind: 'view', sidecar })).not.toHaveProperty('handlers')
    },
    TIMEOUT,
  )
})
