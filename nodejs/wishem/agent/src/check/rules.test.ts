import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it } from 'vitest'
import type { ScriptPackages } from '@thrashplay/wishem-scripts/node'
import type { CodeKind } from './problems.js'
import { checkRules } from './rules.js'

const run = promisify(execFile)

const rulesOf = (
  code: string,
  files: Record<string, string> = {},
  extra: {
    kind?: CodeKind
    others?: { name: string; componentType: string }[]
    componentType?: string
    packages?: ScriptPackages
    viewPackages?: readonly string[]
  } = {},
) =>
  checkRules({
    kind: extra.kind ?? 'script',
    name: 'A',
    fileName: 'A.ts',
    text: code,
    lookup: (path) =>
      path === 'A.ts' ? code
      : path in files ? files[path]
      : null,
    sidecarFile: 'A.script.json',
    componentType: extra.componentType,
    others: extra.others ?? [],
    packages: extra.packages,
    viewPackages: extra.viewPackages,
  })

const messagesOf = (code: string, files: Record<string, string> = {}) =>
  rulesOf(code, files).problems.map((problem) => problem.message)

const TASK_ONLY = 'Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".'

const SCRIPTS =
  'The module "node:fs" cannot be imported. A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.'

describe('the packages', () => {
  it('refuses a package that is not permitted, with its position', () => {
    const { problems } = rulesOf("\nimport fs from 'node:fs'\n")
    expect(problems).toEqual([{ file: 'A.ts', message: SCRIPTS, line: 2, column: 16 }])
  })

  it('refuses each form that names a package', () => {
    const code = [
      "import 'lodash'",
      "export { x } from 'node:path'",
      "import f = require('node:os')",
      "const a = import('node:net')",
      "type Q = import('node:url').Q",
    ].join('\n')
    expect(messagesOf(code).map((message) => /^The module "([^"]+)" cannot be imported\./.exec(message)?.[1])).toEqual([
      'lodash',
      'node:path',
      'node:os',
      'node:net',
      'node:url',
    ])
  })

  it('allows a type import of the type package and refuses a value import of another name', () => {
    expect(messagesOf("import type { Script } from '@thrashplay/wishem-scripts'")).toEqual([])
    expect(messagesOf("type S = import('@thrashplay/wishem-scripts').Script")).toEqual([])
    expect(messagesOf("export type { Script } from '@thrashplay/wishem-scripts'")).toEqual([])
    expect(messagesOf("import { isTask } from '@thrashplay/wishem-scripts'")).toEqual([TASK_ONLY])
  })

  it('allows the value task and inline type items of the type package', () => {
    expect(messagesOf("import { task } from '@thrashplay/wishem-scripts'")).toEqual([])
    expect(messagesOf("import { task as background, type Script } from '@thrashplay/wishem-scripts'")).toEqual([])
    expect(messagesOf("import { type Script } from '@thrashplay/wishem-scripts'")).toEqual([])
  })

  it('gives one problem at the specifier for a declaration with a name other than task', () => {
    const { problems } = rulesOf("\nimport { task, random } from '@thrashplay/wishem-scripts'\n")
    expect(problems).toEqual([{ file: 'A.ts', message: TASK_ONLY, line: 2, column: 30 }])
  })

  it.each([
    "import * as scripts from '@thrashplay/wishem-scripts'",
    "import scripts from '@thrashplay/wishem-scripts'",
    "import scripts, { task } from '@thrashplay/wishem-scripts'",
    "import '@thrashplay/wishem-scripts'",
    "import {} from '@thrashplay/wishem-scripts'",
    "export { task } from '@thrashplay/wishem-scripts'",
    "export * from '@thrashplay/wishem-scripts'",
    "import x = require('@thrashplay/wishem-scripts')",
    "const m = import('@thrashplay/wishem-scripts')",
  ])('refuses the form %s', (code) => {
    expect(messagesOf(code)).toEqual([TASK_ONLY])
  })

  it('names the types and the values task and stage in the problem of a module that is not permitted', () => {
    expect(messagesOf("import fs from 'node:fs'")).toEqual([SCRIPTS])
    expect(SCRIPTS).toContain('the types and the values "task" and "stage" of @thrashplay/wishem-scripts')
    const packages = packagesOf('product')
    expect(projectMessages("import fs from 'node:fs'", packages)).toEqual([
      'The module "node:fs" cannot be imported. A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of product/package.json.',
    ])
  })

  it('refuses a subpath of the type package', () => {
    expect(messagesOf("import type { x } from '@thrashplay/wishem-scripts/node'")[0]).toContain('cannot be imported')
  })

  it('applies the rules of a view', () => {
    const { problems } = rulesOf("import 'node:fs'", {}, { kind: 'view' })
    expect(problems[0].message).toBe(
      'The module "node:fs" cannot be imported. A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.',
    )
    expect(rulesOf("import { useState } from 'react'", {}, { kind: 'view' }).problems).toEqual([])
    expect(
      rulesOf("import { x } from '@thrashplay/wishem-renderer-react'", {}, { kind: 'view' }).problems[0].message,
    ).toBe('Import only types of "@thrashplay/wishem-renderer-react": use import type.')
  })
})

describe('the paths out of the folder', () => {
  it('refuses a relative path out of the root and an absolute path', () => {
    expect(messagesOf("import x from '../secret.ts'")).toEqual(['The file "../secret.ts" is out of the folder.'])
    expect(messagesOf("import x from '/etc/hostname'")).toEqual(['The file "/etc/hostname" is out of the folder.'])
    expect(messagesOf("type Q = import('../secret.ts').Q")).toEqual(['The file "../secret.ts" is out of the folder.'])
  })

  it('drops the resolution diagnostics of a refused specifier', () => {
    const { dropped } = rulesOf("import fs from 'node:fs'\nimport a from '../a.ts'")
    expect(dropped).toHaveLength(2)
    expect(dropped[0]).toEqual({ start: 0, end: 24 })
  })
})

describe('the load of a file of the folder', () => {
  const colors = { 'colors.ts': 'export const COLORS = []' }

  it('accepts a value import of a ts path', () => {
    expect(messagesOf("import { COLORS } from './colors.ts'", colors)).toEqual([])
  })

  it('refuses a js path and a path with no extension, and names the right path', () => {
    expect(messagesOf("import { COLORS } from './colors.js'", colors)).toEqual([
      'Node.js does not load "./colors.js". Use the path "./colors.ts".',
    ])
    expect(messagesOf("import { COLORS } from './colors'", colors)).toEqual([
      'Node.js does not load "./colors". Use the path "./colors.ts".',
    ])
    expect(messagesOf("import { COLORS } from './dir'", { 'dir/index.ts': '' })).toEqual([
      'Node.js does not load "./dir". Use the path "./dir/index.ts".',
    ])
  })

  it('refuses a tsx file and a json file with no attribute', () => {
    expect(messagesOf("import x from './x.tsx'", { 'x.tsx': '' })).toEqual(['Node.js does not load "./x.tsx".'])
    expect(messagesOf("import x from './table.json'", { 'table.json': '{}' })).toEqual([
      'Node.js loads "./table.json" only with { type: \'json\' }.',
    ])
    expect(messagesOf("import x from './table.json' with { type: 'json' }", { 'table.json': '{}' })).toEqual([])
  })

  it('refuses a js file that exists beside a ts file of the same name', () => {
    expect(messagesOf("import './h.js'", { 'h.js': '', 'h.ts': '' })).toEqual([
      '"./h.js" has the file "./h.ts" beside it: Node.js loads "./h.js", and the check reads the types of "./h.ts". Import "./h.ts", or remove one of the two files.',
    ])
  })

  it('applies to export from and a dynamic import, and not to a type import', () => {
    expect(messagesOf("export { COLORS } from './colors.js'", colors)).toHaveLength(1)
    expect(messagesOf("const a = await import('./colors.js')", colors)).toHaveLength(1)
    expect(messagesOf('const a = await import(name)', colors)).toEqual([])
    expect(messagesOf("import type { COLORS } from './colors.js'", colors)).toEqual([])
    expect(messagesOf("type Q = import('./colors.js').Q", colors)).toEqual([])
    expect(messagesOf("export type { COLORS } from './colors.js'", colors)).toEqual([])
  })

  it('gives no problem for a file that does not exist', () => {
    expect(messagesOf("import x from './nope.ts'")).toEqual([])
  })

  it('refuses import x = require() of a file of the folder', () => {
    expect(messagesOf("import x = require('./colors.js')", colors)).toHaveLength(1)
  })
})

describe('the directives', () => {
  it('refuses each reference directive with its position', () => {
    const code = [
      '/// <reference path="/etc/hostname" />',
      '/// <reference types="node" />',
      '/// <reference lib="dom" />',
    ].join('\n')
    const { problems } = rulesOf(code)
    expect(problems.map((problem) => [problem.message, problem.line])).toEqual([
      ['A reference directive is not permitted.', 1],
      ['A reference directive is not permitted.', 2],
      ['A reference directive is not permitted.', 3],
    ])
  })

  it('refuses @ts-nocheck', () => {
    const { problems } = rulesOf('// @ts-nocheck\nexport default {}')
    expect(problems).toEqual([{ file: 'A.ts', message: '@ts-nocheck is not permitted.', line: 1, column: 1 }])
  })

  it.each([
    '// do not use @ts-nocheck here',
    '/* @ts-nocheck */',
    '/** @ts-nocheck */',
    '// @ts-nocheck: reason',
    '//// @ts-nocheck',
  ])('gives no problem for the comment %s', (comment) => {
    expect(rulesOf(`${comment}\nexport default {}`).problems).toEqual([])
  })

  it.each(['/// @ts-nocheck', '//@ts-nocheck', '//   @ts-nocheck  '])('refuses the line %s', (comment) => {
    expect(rulesOf(`${comment}\nexport default {}`).problems).toEqual([
      { file: 'A.ts', message: '@ts-nocheck is not permitted.', line: 1, column: 1 },
    ])
  })
})

describe('a second script of one component type', () => {
  it('names the two sidecars in their order', () => {
    const others = [{ name: 'Color', componentType: 'ct_1' }]
    expect(rulesOf('', {}, { others, componentType: 'ct_1' }).problems).toEqual([
      { file: 'A.script.json', message: 'A.script.json and Color.script.json have the same component type ct_1' },
    ])
    expect(
      rulesOf('', {}, { others: [{ name: 'Aa', componentType: 'ct_1' }], componentType: 'ct_1' }).problems[0].message,
    ).toBe('A.script.json and Aa.script.json have the same component type ct_1')
    expect(
      rulesOf('', {}, { others: [{ name: '0', componentType: 'ct_1' }], componentType: 'ct_1' }).problems[0].message,
    ).toBe('0.script.json and A.script.json have the same component type ct_1')
  })

  it('gives no problem for another component type or an unknown one', () => {
    expect(
      rulesOf('', {}, { others: [{ name: 'Color', componentType: 'ct_2' }], componentType: 'ct_1' }).problems,
    ).toEqual([])
    expect(rulesOf('', {}, { others: [{ name: 'Color', componentType: 'ct_2' }] }).problems).toEqual([])
  })
})

// The load of Node.js is the reference for the rules of the files of the folder.
const major = Number(process.versions.node.split('.')[0])
const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'load-scripts.child.ts')
const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const loads = async (files: Record<string, string>): Promise<boolean> => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-rules-'))
  folders.push(folder)
  const all = {
    'A.script.json': JSON.stringify({ componentType: 'ct_x', props: {} }),
    ...files,
  }
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(folder, path)), { recursive: true })
    await writeFile(join(folder, path), text)
  }
  const { stdout } = await run(process.execPath, [CHILD, folder], { timeout: 60_000, killSignal: 'SIGKILL' })
  return (JSON.parse(stdout.trim().split('\n').at(-1) as string) as { ok: boolean }).ok
}

const FORMS: { title: string; import: string; files: Record<string, string>; fails: boolean }[] = [
  {
    title: 'a value import of a ts path',
    import: "import { v } from './h.ts'\nvoid v",
    files: { 'h.ts': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'a value import of a mts path',
    import: "import { v } from './h.mts'\nvoid v",
    files: { 'h.mts': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'a value import of a mjs path',
    import: "import { v } from './h.mjs'\nvoid v",
    files: { 'h.mjs': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'a value import of a js file',
    import: "import { v } from './h.js'\nvoid v",
    files: { 'h.js': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'a js path and a ts file',
    import: "import { v } from './h.js'\nvoid v",
    files: { 'h.ts': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'a path with no extension',
    import: "import { v } from './h'\nvoid v",
    files: { 'h.ts': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'a folder path',
    import: "import { v } from './h'\nvoid v",
    files: { 'h/index.ts': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'a tsx file',
    import: "import { v } from './h.tsx'\nvoid v",
    files: { 'h.tsx': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'a json file with no attribute',
    import: "import v from './h.json'\nvoid v",
    files: { 'h.json': '{}' },
    fails: true,
  },
  {
    title: 'a json file with the attribute',
    import: "import v from './h.json' with { type: 'json' }\nvoid v",
    files: { 'h.json': '{}' },
    fails: false,
  },
  {
    title: 'a type import with a js path',
    import: "import type { V } from './h.js'",
    files: { 'h.ts': 'export type V = 1' },
    fails: false,
  },
  {
    title: 'a type modifier with a js path',
    import: "import { type V } from './h.js'",
    files: { 'h.ts': 'export type V = 1' },
    fails: true,
  },
  {
    title: 'an export from with a js path',
    import: "export { v } from './h.js'",
    files: { 'h.ts': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'an export from with a ts path',
    import: "export { v } from './h.ts'",
    files: { 'h.ts': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'a dynamic import with a js path',
    import: "await import('./h.js')",
    files: { 'h.ts': 'export const v = 1' },
    fails: true,
  },
  {
    title: 'a dynamic import with a ts path',
    import: "await import('./h.ts')",
    files: { 'h.ts': 'export const v = 1' },
    fails: false,
  },
  {
    title: 'import x = require()',
    import: "import h = require('./h.ts')\nvoid h",
    files: { 'h.ts': 'export const v = 1' },
    fails: true,
  },
]

describe.skipIf(major < 26)('the load of Node.js and the rules (Node.js 26)', () => {
  it.each(FORMS)(
    'agrees for $title',
    async (form: (typeof FORMS)[number]) => {
      const code = `${form.import}\nexport default {}\n`
      const files: Record<string, string> = { ...form.files, 'A.ts': code }
      expect(await loads(files)).toBe(!form.fails)
      const { problems } = checkRules({
        kind: 'script',
        name: 'A',
        fileName: 'A.ts',
        text: code,
        lookup: (path) => (path in files ? files[path] : null),
        sidecarFile: 'A.script.json',
        others: [],
      })
      const refused = problems.some((problem) => /Node\.js (?:does not load|loads)/.test(problem.message))
      // import x = require() is not a form of the load rules: the syntax check (TS1294) finds it.
      expect(refused).toBe(form.fails && form.title !== 'import x = require()')
    },
    60_000,
  )
})

const packagesOf = (side: 'product' | 'workbench', extra: Partial<ScriptPackages> = {}): ScriptPackages => ({
  root: '/project',
  side,
  folder: `/project/${side}/scripts`,
  dependencies: [],
  devDependencies: [],
  otherSide: side === 'product' ? 'workbench' : 'product',
  other: [],
  ...extra,
})

const projectMessages = (code: string, packages: ScriptPackages): string[] =>
  rulesOf(code, {}, { packages }).problems.map((problem) => problem.message)

describe('the packages of the side of a script', () => {
  const product = packagesOf('product', { dependencies: ['noise'], devDependencies: ['types-only'], other: ['png'] })

  it('accepts a type or a value import of a package of dependencies', () => {
    expect(projectMessages("import { noise } from 'noise'", product)).toEqual([])
    expect(projectMessages("import type { Noise } from 'noise'", product)).toEqual([])
    expect(projectMessages("import { a } from 'noise/sub'", product)).toEqual([])
    expect(projectMessages("import { a } from 'noise'", packagesOf('product', { dependencies: ['@s/noise'] }))).toEqual(
      [
        'The module "noise" cannot be imported. A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of product/package.json.',
      ],
    )
    expect(
      projectMessages("import { a } from '@s/noise/sub'", packagesOf('product', { dependencies: ['@s/noise'] })),
    ).toEqual([])
  })

  it('accepts a type import of a package of devDependencies', () => {
    expect(projectMessages("import type { T } from 'types-only'", product)).toEqual([])
    expect(projectMessages("export type { T } from 'types-only'", product)).toEqual([])
    expect(projectMessages("type Q = import('types-only').Q", product)).toEqual([])
  })

  it('refuses each value import of a package of devDependencies', () => {
    const refused =
      'Import only types of "types-only": it is in devDependencies of product/package.json. Move it to dependencies to import a value.'
    expect(projectMessages("import { a } from 'types-only'", product)).toEqual([refused])
    expect(projectMessages("export { a } from 'types-only'", product)).toEqual([refused])
    expect(projectMessages("import x = require('types-only')", product)).toEqual([refused])
    expect(projectMessages("const a = import('types-only')", product)).toEqual([refused])
  })

  it('refuses a package of the other side with the side names', () => {
    expect(projectMessages("import { bonus } from 'png'", product)).toEqual([
      'The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.',
    ])
    const workbench = packagesOf('workbench', { other: ['noise'] })
    expect(projectMessages("import { a } from 'noise'", workbench)).toEqual([
      'The package "noise" belongs to the product. A workbench script imports only the packages of workbench/package.json.',
    ])
  })

  it('gives the position and drops the resolution diagnostics of a package of the other side', () => {
    const { problems, dropped } = rulesOf("\nimport { bonus } from 'png'\n", {}, { packages: product })
    expect(problems).toMatchObject([{ line: 2, column: 23 }])
    expect(dropped).toEqual([{ start: 1, end: 28 }])
  })

  it('refuses a package of neither side', () => {
    expect(projectMessages("import { a } from 'left-pad'", packagesOf('workbench'))).toEqual([
      'The module "left-pad" cannot be imported. A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of workbench/package.json.',
    ])
  })

  it('keeps the text with no packages for a script with no project', () => {
    expect(messagesOf("import { a } from 'left-pad'")).toEqual([
      'The module "left-pad" cannot be imported. A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.',
    ])
    expect(messagesOf("import { a } from 'noise'")[0]).toContain('cannot be imported')
  })

  it('gives the type package of Wishem before the packages', () => {
    const packages = packagesOf('product', { dependencies: ['@thrashplay/wishem-scripts'] })
    expect(projectMessages("import type { S } from '@thrashplay/wishem-scripts'", packages)).toEqual([])
    expect(projectMessages("import { S } from '@thrashplay/wishem-scripts'", packages)).toEqual([TASK_ONLY])
  })

  it('does not apply the packages to a view', () => {
    const { problems } = rulesOf("import { a } from 'noise'", {}, { kind: 'view', packages: product })
    expect(problems[0].message).toContain('A view imports only')
  })
})

describe('a subpath that leaves the package folder', () => {
  const allowed =
    'A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of product/package.json.'
  const packages = packagesOf('product', { dependencies: ['noise', '@s/noise'], other: ['png'] })

  it.each([
    'noise/../../../workbench/node_modules/png/index',
    'noise/..',
    'noise/.',
    'noise/./x',
    'noise//x',
    'noise/',
    'noise/sub/../x',
    'noise/..\\x',
    'noise\\x',
    '@s/noise/../x',
    '@s/noise/./x',
    '@s/noise//x',
    '@s/noise/',
    '@s/noise/a\\b',
  ])('refuses %s with the module problem and drops the statement', (specifier) => {
    const { problems, dropped } = rulesOf(`import { a } from ${JSON.stringify(specifier)}`, {}, { packages })
    expect(problems.map((problem) => problem.message)).toEqual([
      `The module "${specifier}" cannot be imported. ${allowed}`,
    ])
    expect(dropped).toHaveLength(1)
  })

  it('refuses the specifier of a package of devDependencies and of the other side', () => {
    const lists = packagesOf('product', { devDependencies: ['types-only'], other: ['png'] })
    expect(projectMessages("import type { T } from 'types-only/../x'", lists)).toHaveLength(1)
    expect(projectMessages("import { a } from 'png/../x'", lists)).toEqual([
      `The module "png/../x" cannot be imported. ${allowed}`,
    ])
  })

  it('accepts a legal subpath', () => {
    expect(projectMessages("import { a } from 'noise/sub/file'", packages)).toEqual([])
    expect(projectMessages("import { a } from '@s/noise/sub/file.js'", packages)).toEqual([])
  })
})

describe('the order of the own dependencies and the other side', () => {
  it('accepts a package of the own dependencies that the other side holds too', () => {
    const packages = packagesOf('product', { dependencies: ['noise'], other: ['noise', 'png'] })
    expect(projectMessages("import { a } from 'noise'", packages)).toEqual([])
  })
})

describe('the name of a Node.js module', () => {
  const allowed =
    'A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of product/package.json.'

  it.each(['node:fs', 'fs', 'fs/promises', 'node:fs/promises', 'http'])('is never a package: %s', (name) => {
    const packages = packagesOf('product', {
      dependencies: [name, 'fs', 'http'],
      devDependencies: [name],
      other: [name],
    })
    expect(projectMessages(`import x from '${name}'`, packages)).toEqual([
      `The module "${name}" cannot be imported. ${allowed}`,
    ])
    expect(projectMessages(`import type { X } from '${name}'`, packages)).toEqual([
      `The module "${name}" cannot be imported. ${allowed}`,
    ])
  })

  it('is no package with a subpath', () => {
    const packages = packagesOf('product', { dependencies: ['http'] })
    expect(projectMessages("import x from 'http/agent'", packages)).toEqual([
      `The module "http/agent" cannot be imported. ${allowed}`,
    ])
  })
})

describe('the toolkit of a workbench view', () => {
  const UI = '@thrashplay/wishem-ui'
  const withMap = { kind: 'view', viewPackages: [UI] } as const
  const MESSAGE = `The module "${UI}/src/index.ts" cannot be imported. A view imports only react, react-dom, files of its folder, types of @thrashplay/wishem-renderer-react, and the components of ${UI}.`

  it('permits a value import of the name of the map', () => {
    expect(rulesOf(`import { Badge } from '${UI}'`, {}, withMap).problems).toEqual([])
    expect(rulesOf(`import type { BadgeProps } from '${UI}'`, {}, withMap).problems).toEqual([])
  })

  it('refuses a subpath of the name and names the permitted imports', () => {
    const { problems } = rulesOf(`import { Badge } from '${UI}/src/index.ts'`, {}, withMap)
    expect(problems).toEqual([{ file: 'A.ts', message: MESSAGE, line: 1, column: 23 }])
  })

  it('refuses another name with the same message form', () => {
    const { problems } = rulesOf("import x from 'other-ui'", {}, withMap)
    expect(problems[0]?.message).toBe(MESSAGE.replace(`${UI}/src/index.ts`, 'other-ui'))
  })

  it('refuses the name with no map (a product view)', () => {
    const { problems } = rulesOf(`import { Badge } from '${UI}'`, {}, { kind: 'view' })
    expect(problems).toEqual([
      {
        file: 'A.ts',
        message: `The module "${UI}" cannot be imported. A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.`,
        line: 1,
        column: 23,
      },
    ])
  })

  it('gives the map to no script', () => {
    const { problems } = rulesOf(`import { Badge } from '${UI}'`, {}, { viewPackages: [UI] })
    expect(problems[0]?.message).toContain('A script imports only')
  })
})

describe('the comments that drop a type problem', () => {
  it.each(
    ['ts-ignore', 'ts-expect-error'].flatMap((name) =>
      [
        `// @${name}`,
        `//@${name}: a reason`,
        `/// @${name}`,
        `/* @${name} */`,
        `/** @${name} */`,
        `/*\n * a reason\n * @${name} */`,
      ].map((comment) => [name, comment]),
    ),
  )('refuses @%s in the comment %j', (name, comment) => {
    expect(messagesOf(`export const a = 1\n${comment}\nexport default {}`)).toEqual([`@${name} is not permitted.`])
  })

  it('gives the position of each comment', () => {
    const { problems } = rulesOf('// @ts-ignore\n  /* @ts-expect-error */ export default {}')
    expect(problems.map((problem) => [problem.line, problem.column])).toEqual([
      [1, 1],
      [2, 3],
    ])
  })

  it.each([
    '// do not use @ts-ignore here',
    "export const a = '// @ts-ignore'",
    'export const a = `\n// @ts-expect-error\n`',
    '/* @ts-ignore\n */',
  ])('accepts the text %j', (code) => {
    expect(messagesOf(code)).toEqual([])
  })
})

describe('the import of a declaration file', () => {
  const files = { 'a.d.ts': '', 'b.d.mts': '', 'c.d.css.ts': '', 'dir/index.d.ts': '' }

  it.each(['./a.d.ts', './a.d.js', './a.d', './b.d.mts', './c.d.css.ts', './dir/index.d.ts', './dir/index.d'])(
    'refuses each form of the import of %s',
    (specifier) => {
      for (const code of [
        `import '${specifier}'`,
        `import { x } from '${specifier}'`,
        `import type { X } from '${specifier}'`,
        `export * from '${specifier}'`,
        `export type { X } from '${specifier}'`,
        `import x = require('${specifier}')`,
        `const a = import('${specifier}')`,
        `const a = import(\`${specifier}\`)`,
        `type Q = import('${specifier}').Q`,
      ]) {
        expect(messagesOf(code, files), code).toEqual([`The declaration file "${specifier}" cannot be imported.`])
      }
    },
  )

  it('refuses it in a view', () => {
    expect(rulesOf("import type { X } from './a.d.ts'", files, { kind: 'view' }).problems).toHaveLength(1)
  })

  it('accepts a file with d in its name', () => {
    const names = { 'd.ts': '', 'add.ts': '', 'a.d/b.ts': '' }
    expect(messagesOf("import './d.ts'\nimport './add.ts'\nimport './a.d/b.ts'", names)).toEqual([])
  })
})
