import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createCodeChecker } from './checker.js'
import type { CodeCheck } from './checker.js'
import { installPackage, makeProject } from './packages-test-support.js'

// The tests start real processes of `dist/check/process.js`. Build the package first.
const TEST_TIMEOUT = 30_000
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const definition = {
  id: COLOR,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
} as ComponentTypeDefinition
const SIDECAR = JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } })
const HEAD = "import type { Handlers } from './A.script.gen.ts'\n"
const using = (line: string) =>
  `${HEAD}${line}\nexport default { 'time/advance': () => ({ color: String(value) }) } satisfies Handlers\n`

const checker = createCodeChecker({ timeoutMs: 20_000 })
let root: string
let folder: string

beforeEach(() => {
  root = makeProject({ product: { dependencies: ['noise'] } })
  installPackage(root, 'product', 'noise')
  folder = join(root, 'product', 'scripts')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

afterAll(() => checker.close())

const write = (path: string, text: string): void => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
}

const link = (path: string, target: string): void => {
  symlinkSync(target, join(folder, path))
}

const check = (code: string, texts?: Record<string, string>): Promise<CodeCheck> =>
  checker.checkCode('script', 'A', code, SIDECAR, [definition], { folder, ...(texts ? { texts } : {}) })

const messagesOf = async (code: string) => (await check(code)).problems.map(({ file, message }) => ({ file, message }))

const copyProblem = (specifier: string, copy: string, file = 'A.ts') => ({
  file,
  message: `The import "${specifier}" reaches the folder ${copy} in the scripts folder. A script imports a package only from product/package.json.`,
})

const NOISE = "import { noise as value } from 'noise'"

describe('a node_modules folder below the scripts folder', () => {
  it(
    'is a problem for a package with types (1a)',
    async () => {
      write('node_modules/noise/package.json', '{"name":"noise","types":"index.d.ts"}')
      write('node_modules/noise/index.d.ts', 'export declare const noise: string\n')
      expect(await messagesOf(using(NOISE))).toEqual([copyProblem('noise', 'node_modules/noise')])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for a package with no types (1d)',
    async () => {
      write('node_modules/noise/index.js', 'export const noise = 1\n')
      expect(await messagesOf(using(NOISE))).toEqual([copyProblem('noise', 'node_modules/noise')])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for an import of a helper file in a sub-folder',
    async () => {
      write('sub/node_modules/noise/index.js', 'export const noise = 1\n')
      write('sub/h.ts', "export { noise as value } from 'noise'\n")
      expect(await messagesOf(using("import { value } from './sub/h.ts'"))).toEqual([
        copyProblem('noise', 'sub/node_modules/noise', 'sub/h.ts'),
      ])
    },
    TEST_TIMEOUT,
  )

  it.each(['js', 'json', 'node'])(
    'is a problem for a require of a file node_modules/<name>.%s',
    async (ending) => {
      write(`node_modules/noise.${ending}`, '1\n')
      write('h.js', "module.exports = require('noise')\n")
      expect(await messagesOf(using("import value from './h.js'"))).toEqual([
        copyProblem('noise', `node_modules/noise.${ending}`, 'h.js'),
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for a relative path',
    async () => {
      write('node_modules/other/index.js', "import 'node:fs'\nexport const value = 1\n")
      const path = './node_modules/other/index.js'
      expect(await messagesOf(using(`import { value } from '${path}'`))).toEqual([
        copyProblem(path, 'node_modules/other'),
      ])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for the main file of a folder that a require names',
    async () => {
      write('node_modules/other/index.js', 'module.exports = 1\n')
      write('sub/package.json', '{"main":"../node_modules/other/index.js"}')
      write('h.cjs', "module.exports = require('./sub')\n")
      expect(await messagesOf(using("import value from './h.cjs'"))).toContainEqual({
        file: 'h.cjs',
        message:
          'The file "./sub" is in a node_modules folder. A script imports a package only from the package.json of its side.',
      })
    },
    TEST_TIMEOUT,
  )
})

const linked = (file: string, reason = 'it is not a regular file') => ({
  file,
  message: `${file}: the file is not state: ${reason}`,
})

describe('a link in the scripts folder', () => {
  it.each([
    ['js', '1b'],
    ['ts', '1c'],
  ])(
    'is a problem for an imported .%s helper file (%s)',
    async (ending) => {
      write(`sub/h.${ending}`, 'export const value = 1\n')
      link(`h.${ending}`, `sub/h.${ending}`)
      expect(await messagesOf(using(`import { value } from './h.${ending}'`))).toEqual([linked(`h.${ending}`)])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for a file below a linked folder (1e)',
    async () => {
      write('a/b/h.js', "export { value } from '../x.js'\n")
      write('a/x.js', "import 'node:fs'\nexport const value = 1\n")
      write('x.js', 'export const value = 1\n')
      link('d', 'a/b')
      expect(await messagesOf(using("import { value } from './d/h.js'"))).toEqual([linked('d/h.js', 'd is a link')])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for a top-level code file that no code imports',
    async () => {
      write('sub/h.js', 'export const value = 1\n')
      link('h.js', 'sub/h.js')
      link('B.script.json', 'gone.json')
      expect(await messagesOf(using('const value = 1'))).toEqual([linked('B.script.json'), linked('h.js')])
    },
    TEST_TIMEOUT,
  )

  it(
    'is no problem for a file that a text replaces',
    async () => {
      write('sub/h.ts', 'export const value = 1\n')
      link('h.ts', 'sub/h.ts')
      const result = await check(using("import { value } from './h.ts'"), { 'h.ts': 'export const value = 2\n' })
      expect(result.problems).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

const twin = (file = 'A.ts') => ({
  file,
  message:
    '"./k.js" has the file "./k.ts" beside it: Node.js loads "./k.js", and the check reads the types of "./k.ts". Import "./k.ts", or remove one of the two files.',
})

describe('a .js file beside a .ts file', () => {
  beforeEach(() => {
    write('k.ts', "export const value: string = 'a'\n")
    write('k.js', 'export const value = 1\n')
  })

  it.each([
    "import { value } from './k.js'",
    "export { value as other } from './k.js'\nconst value = 1",
    "const value = import('./k.js')",
  ])(
    'is a problem for the value import %s of the code file (2)',
    async (line) => {
      expect(await messagesOf(using(line))).toEqual([twin()])
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['h.ts', "export { value } from './k.js'\n"],
    ['h.js', "export { value } from './k.js'\n"],
    ['h.cjs', "exports.value = require('./k.js').value\n"],
  ])(
    'is a problem for a value import of the helper file %s',
    async (helper, text) => {
      write(helper, text)
      expect(await messagesOf(using(`import { value } from './${helper}'`))).toContainEqual(twin(helper))
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['./k', 'k'],
    ['./d', 'd/index'],
  ])(
    'is a problem for a require of %s in a helper file',
    async (specifier, stem) => {
      write(`${stem}.ts`, "export const value: string = 'a'\n")
      write(`${stem}.js`, 'exports.value = 1\n')
      write('h.js', `exports.value = require('${specifier}').value\n`)
      expect(await messagesOf(using("import { value } from './h.js'"))).toContainEqual({
        file: 'h.js',
        message: `"${specifier}" loads "./${stem}.js", and the check reads the types of "./${stem}.ts". Import "./${stem}.ts", or remove one of the two files.`,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'is no problem for a type import',
    async () => {
      write('h.ts', "import type { value as V } from './k.js'\nexport const value: typeof V = 'b'\n")
      const code = using(
        "import type { value as V } from './k.js'\nimport { value as other } from './h.ts'\nconst value: typeof V = other",
      )
      expect((await check(code)).problems).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('a value import of a helper file that Node.js cannot load', () => {
  beforeEach(() => {
    write('k.ts', "export const value: string = 'a'\n")
  })

  it.each([
    ['h.ts', "export { value } from './k.js'\n", './k.js'],
    ['h.js', "export { value } from './k.js'\n", './k.js'],
    ['h.mjs', "export { value } from './k'\n", './k'],
    ['h.ts', "export const value = (await import('./k.js')).value\n", './k.js'],
    ['h.cjs', "exports.value = require('./k').value\n", './k'],
  ])(
    'is a problem at the specifier in %s: %s',
    async (helper, text, specifier) => {
      write(helper, text)
      const { problems } = await check(using(`import { value } from './${helper}'`))
      expect(problems).toContainEqual({
        file: helper,
        message: `Node.js does not load "${specifier}". Use the path "./k.ts".`,
        line: 1,
        column: text.indexOf(`'${specifier}'`) + 1,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'is no problem for a type import',
    async () => {
      write('h.ts', "import type { value as V } from './k.js'\nexport const value: typeof V = 'b'\n")
      expect((await check(using("import { value } from './h.ts'"))).problems).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('a require that loads another file than the check reads', () => {
  const TYPED = "export const value: string = 'a'\n"

  it.each([
    ['./k', { k: "exports.value = 'a'\n", 'k.ts': TYPED }, './k', './k.ts'],
    ['./k', { 'k.json': '{"value":"a"}', 'k.ts': TYPED }, './k.json', './k.ts'],
    ['./d', { 'd/index.js': "exports.value = 'a'\n", 'd.ts': TYPED }, './d/index.js', './d.ts'],
    ['./k', { 'k.js': "exports.value = 'a'\n", 'k/index.ts': TYPED }, './k.js', './k/index.ts'],
  ])(
    'is a problem for a require of %s with the files %o',
    async (specifier, files: Record<string, string>, loaded, read) => {
      for (const [path, text] of Object.entries(files)) {
        write(path, text)
      }
      write('h.js', `exports.value = require('${specifier}').value\n`)
      expect(await messagesOf(using("import { value } from './h.js'"))).toContainEqual({
        file: 'h.js',
        message: `"${specifier}" loads "${loaded}", and the check reads the types of "${read}". Import "${read}", or remove one of the two files.`,
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'is no problem of the load for a require with only a .js file',
    async () => {
      write('k.js', "exports.value = 'a'\n")
      write('h.js', "exports.value = require('./k').value\n")
      const messages = await messagesOf(using("import { value } from './h.js'"))
      expect(messages.filter(({ message }) => /Node\.js|loads/.test(message))).toEqual([])
    },
    TEST_TIMEOUT,
  )
})

describe('an import in a helper file of a file that Node.js finds and cannot load', () => {
  beforeEach(() => {
    write('k.json', '{"value":"a"}')
  })

  it.each([
    ['h.ts', "import data from './k.json'\nexport const value = data.value\n"],
    ['h.mjs', "import data from './k.json'\nexport const value = data.value\n"],
    ['h.ts', "export const value = (await import('./k.json')).default.value\n"],
  ])(
    'is a problem for a json file with no attribute in %s: %s',
    async (helper, text) => {
      write(helper, text)
      expect(await messagesOf(using(`import { value } from './${helper}'`))).toContainEqual({
        file: helper,
        message: `Node.js loads "./k.json" only with { type: 'json' }.`,
      })
    },
    TEST_TIMEOUT,
  )

  it.each([
    ['h.ts', "import data from './k.json' with { type: 'json' }\nexport const value = data.value\n"],
    ['h.ts', "export const value = (await import('./k.json', { with: { type: 'json' } })).default.value\n"],
    ['h.js', "exports.value = require('./k.json').value\n"],
  ])(
    'is no problem of the load in %s: %s',
    async (helper, text) => {
      write(helper, text)
      const messages = await messagesOf(using(`import { value } from './${helper}'`))
      expect(messages.filter(({ message }) => /Node\.js|loads/.test(message))).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it(
    'is a problem for a .tsx file',
    async () => {
      write('t.tsx', "export const value: string = 'a'\n")
      write('h.ts', "export { value } from './t.tsx'\n")
      expect(await messagesOf(using("import { value } from './h.ts'"))).toContainEqual({
        file: 'h.ts',
        message: 'Node.js does not load "./t.tsx".',
      })
    },
    TEST_TIMEOUT,
  )
})
