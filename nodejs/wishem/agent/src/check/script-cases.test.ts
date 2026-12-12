import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { blocksOf } from '../../tests/markdown-blocks.js'
import { wishemPath } from '../test-support.js'
import { GLOBAL_FETCH_PROBLEM, startCheck } from './check-program.js'
import type { CodeCheck, CodeRequest } from './problems.js'

const TIMEOUT = 60_000

const runCheck = async (request: CodeRequest, read: (path: string) => Promise<string | null>): Promise<CodeCheck> => {
  const running = startCheck(request)
  for (let round = 0; round < 20; round++) {
    const needs = running.needs()
    if (needs.length === 0) {
      break
    }
    const entries = await Promise.all(needs.map(async (path) => [path, await read(path)] as const))
    running.give(Object.fromEntries(entries))
  }
  return running.run()
}

const readJsonFolder = async (folder: string): Promise<ComponentTypeDefinition[]> =>
  Promise.all(
    (await readdir(folder))
      .sort()
      .map(async (name) => JSON.parse(await readFile(join(folder, name), 'utf8')) as ComponentTypeDefinition),
  )

const scriptFolders = [
  { title: 'sample-product/scripts', scripts: 'sample-product/scripts', model: 'sample-product/model/definitions' },
  { title: 'workbench/scripts', scripts: 'workbench/scripts', model: 'workbench/model/definitions' },
]

describe.each(scriptFolders)('the scripts of $title', ({ scripts, model }) => {
  it(
    'give no problem',
    async () => {
      const folder = wishemPath(`${scripts}/`).replace(/\/$/, '')
      const definitions = await readJsonFolder(wishemPath(`${model}/`))
      const sidecars = (await readdir(folder)).filter((name) => name.endsWith('.script.json')).sort()
      const all = await Promise.all(
        sidecars.map(async (file) => {
          const text = await readFile(join(folder, file), 'utf8')
          return {
            name: file.slice(0, -'.script.json'.length),
            text,
            componentType: (JSON.parse(text) as { componentType: string }).componentType,
          }
        }),
      )
      expect(all.length).toBeGreaterThan(0)
      for (const script of all) {
        const result = await runCheck(
          {
            kind: 'script',
            name: script.name,
            code: await readFile(join(folder, `${script.name}.ts`), 'utf8'),
            sidecar: script.text,
            definitions,
            folder,
            root: folder,
            others: all
              .filter((other) => other.name !== script.name)
              .map(({ name, componentType }) => ({ name, componentType })),
          },
          async (path) => {
            try {
              return await readFile(join(folder, path), 'utf8')
            } catch {
              return null
            }
          },
        )
        expect({ name: script.name, problems: result.problems }).toEqual({ name: script.name, problems: [] })
      }
    },
    TIMEOUT,
  )
})

const ID = (letter: string) =>
  `${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}`

const guideFixtures: { title: string; sidecar: object; definition: ComponentTypeDefinition; helper?: true }[] = [
  {
    title: 'a helper file',
    helper: true,
    sidecar: {},
    definition: { id: `ct_${ID('1')}`, label: 'Unused', fields: [] },
  },
  {
    title: 'a counter',
    sidecar: { componentType: `ct_${ID('1')}`, props: { count: `fld_${ID('1')}` } },
    definition: {
      id: `ct_${ID('1')}`,
      label: 'Counter',
      fields: [{ id: `fld_${ID('1')}`, label: 'count', type: 'number' }],
    },
  },
  {
    title: 'the values of a custom event',
    sidecar: { componentType: `ct_${ID('3')}`, props: { moveX: `fld_${ID('6')}`, moveY: `fld_${ID('9')}` } },
    definition: {
      id: `ct_${ID('3')}`,
      label: 'Mover',
      fields: [
        { id: `fld_${ID('6')}`, label: 'moveX', type: 'number' },
        { id: `fld_${ID('9')}`, label: 'moveY', type: 'number' },
      ],
    },
  },
  {
    title: 'the prompt of an asset',
    sidecar: { componentType: `ct_${ID('5')}`, props: { picked: `fld_${ID('a')}`, prompt: `fld_${ID('b')}` } },
    definition: {
      id: `ct_${ID('5')}`,
      label: 'Picked',
      fields: [
        { id: `fld_${ID('a')}`, label: 'picked', type: 'asset' },
        { id: `fld_${ID('b')}`, label: 'prompt', type: 'string' },
      ],
    },
  },
  {
    title: 'a total and a seed',
    sidecar: { componentType: `ct_${ID('2')}`, props: { total: `fld_${ID('2')}`, seed: `fld_${ID('3')}` } },
    definition: {
      id: `ct_${ID('2')}`,
      label: 'Stats',
      fields: [
        { id: `fld_${ID('2')}`, label: 'total', type: 'number' },
        { id: `fld_${ID('3')}`, label: 'seed', type: 'number' },
      ],
    },
  },
  {
    title: 'a write through a reference',
    sidecar: { componentType: `ct_${ID('4')}`, props: { target: `fld_${ID('4')}`, prompt: `fld_${ID('5')}` } },
    definition: {
      id: `ct_${ID('4')}`,
      label: 'Prompt',
      fields: [
        { id: `fld_${ID('4')}`, label: 'target', type: 'component', requires: [{ name: 'image', type: 'string' }] },
        { id: `fld_${ID('5')}`, label: 'prompt', type: 'string' },
      ],
    },
  },
  {
    title: 'a push of an image into a list',
    sidecar: {
      componentType: `ct_${ID('7')}`,
      props: { target: `fld_${ID('7')}`, image: `fld_${ID('8')}`, images: `fld_${ID('c')}` },
    },
    definition: {
      id: `ct_${ID('7')}`,
      label: 'Push',
      fields: [
        {
          id: `fld_${ID('7')}`,
          label: 'target',
          type: 'component',
          requires: [{ name: 'images', type: 'image-list' }],
        },
        { id: `fld_${ID('8')}`, label: 'image', type: 'string' },
        { id: `fld_${ID('c')}`, label: 'images', type: 'image-list' },
      ],
    },
  },
]

describe('the ts examples of guide/script-api.md', () => {
  it(
    'give no problem',
    async () => {
      const text = await readFile(new URL('../../guide/script-api.md', import.meta.url), 'utf8')
      const examples = blocksOf(text).filter((block) => block.language === 'ts')
      expect(examples).toHaveLength(guideFixtures.length)
      for (const [index, example] of examples.entries()) {
        const fixture = guideFixtures[index]
        const result = await runCheck(
          {
            kind: 'script',
            name: fixture.helper === true ? 'box.ts' : 'Example',
            code: example.text,
            sidecar: fixture.helper === true ? '' : JSON.stringify(fixture.sidecar),
            definitions: [fixture.definition],
            folder: '/virtual/guide',
            root: '/virtual/guide',
            others: [],
            ...(fixture.helper === true ? { helper: true } : {}),
          },
          () => Promise.resolve(null),
        )
        expect({ line: example.line, problems: result.problems }).toEqual({ line: example.line, problems: [] })
      }
    },
    TIMEOUT,
  )
})

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const TASK_IMPORTS =
  "import { task } from '@thrashplay/wishem-scripts'\nimport type { Handlers } from './A.script.gen.ts'\n"

const checkTaskScript = (code: string, files: Record<string, string> = {}): Promise<CodeCheck> =>
  runCheck(
    {
      kind: 'script',
      name: 'A',
      code,
      sidecar: JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } }),
      definitions: [{ id: COLOR, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }],
      folder: '/virtual/task',
      root: '/virtual/task',
      others: [],
    },
    (path) => Promise.resolve(files[path] ?? null),
  )

/**
 * A task whose body is `body`. The task gets `props`, `fetch`, `signal`, and `bytes`.
 */
const taskOf = (body: string): string =>
  `${TASK_IMPORTS}export default {\n  'time/advance': task(async (props, { fetch, signal, bytes }) => {\n${body}\n    return { color: props.color }\n  }),\n} satisfies Handlers\n`

const FETCH_BODY = `
    const service = new URL('/v1/image', 'http://127.0.0.1:1')
    service.searchParams.set('q', new URLSearchParams({ a: 'b' }).toString())
    const response = await fetch(service, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ description: 'a slime' }),
    })
    if (!response.ok || response.status !== 200) {
      throw new Error(response.statusText)
    }
    const bytesOfBody = new Uint8Array(await response.arrayBuffer())
    const json = (await response.json()) as { image: string }
    const decoded = Uint8Array.from(atob(json.image), (c) => c.charCodeAt(0))
    const encoded = new TextEncoder().encode('text')
    const timeout = AbortSignal.timeout(1000)
    await bytes.put(bytesOfBody, 'image/png')
    void [decoded, encoded, timeout]`

describe('the web globals of a task script', () => {
  it(
    'accepts a task that fetches, reads the response, and decodes base64',
    async () => {
      expect((await checkTaskScript(taskOf(FETCH_BODY))).problems).toEqual([])
    },
    TIMEOUT,
  )

  it.each([
    ['Buffer', "const data = Buffer.from('a', 'base64')\n    void data"],
    ['process', 'const env = process.env\n    void env'],
    ['setTimeout', 'setTimeout(() => undefined, 1)'],
    ['document', 'void document'],
  ])(
    'gives a problem for %s',
    async (name, body) => {
      const { problems } = await checkTaskScript(taskOf(`    ${body}`))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.message).toContain(name)
      expect(['TS2304', 'TS2591', 'TS2584']).toContain(problems[0]?.code)
    },
    TIMEOUT,
  )

  it(
    'gives TS2322 for a wrong prop in the result of a task',
    async () => {
      const code = `${TASK_IMPORTS}export default {\n  'time/advance': task(async () => ({ color: 1 })),\n} satisfies Handlers\n`
      const { problems } = await checkTaskScript(code)
      expect(problems.map((problem) => problem.code)).toEqual(['TS2322'])
    },
    TIMEOUT,
  )
})

const HANDLERS_IMPORT = "import type { Handlers } from './A.script.gen.ts'\n"
const URL_TEXT = "'http://127.0.0.1:9/a'"

/**
 * A script whose pure handler has `body`, after the top-level code `top`.
 */
const pureOf = (body: string, top = ''): string =>
  `${HANDLERS_IMPORT}${top}export default {\n  'time/advance': (props, context) => {\n${body}\n    return { color: props.color }\n  },\n} satisfies Handlers\n`

/**
 * A script whose task has `body`, with no `fetch` from its context.
 */
const bareTaskOf = (body: string): string =>
  `${TASK_IMPORTS}export default {\n  'time/advance': task(async (props) => {\n${body}\n    return { color: props.color }\n  }),\n} satisfies Handlers\n`

/**
 * The line and the column of the last `fetch` of `code`.
 */
const lastFetchOf = (code: string): { line: number; column: number } => {
  const lines = code.slice(0, code.lastIndexOf('fetch')).split('\n')
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 }
}

describe('a global fetch in a script', () => {
  it.each([
    ['a top-level await', pureOf('', `const data = await fetch(${URL_TEXT})\nvoid data\n`), 'TS2304'],
    ['a pure handler', pureOf(`    void fetch(${URL_TEXT})`), 'TS2304'],
    ['globalThis.fetch in a task', bareTaskOf(`    await globalThis.fetch(${URL_TEXT})`), 'TS7017'],
    ['a similar name in scope', pureOf(`    void fetch(${URL_TEXT})`, 'const fetcher = 1\nvoid fetcher\n'), 'TS2552'],
    ['context.fetch in a pure handler', pureOf('    void context.fetch'), 'TS2339'],
    ['a destructure of globalThis', pureOf('', 'const { fetch } = globalThis\n'), 'TS2339'],
  ])(
    'gives one problem with the text for %s',
    async (_title, code, diagnostic) => {
      const { problems } = await checkTaskScript(code)
      expect(problems).toEqual([
        { file: 'A.ts', ...lastFetchOf(code), message: GLOBAL_FETCH_PROBLEM, code: diagnostic },
      ])
    },
    TIMEOUT,
  )

  it(
    'gives the problem for a helper file of the folder',
    async () => {
      const code = `${TASK_IMPORTS}import { download } from './download.ts'\nexport default {\n  'time/advance': task(async () => {\n    await download(${URL_TEXT})\n    return {}\n  }),\n} satisfies Handlers\n`
      const helper = 'export const download = async (url: string) => (await fetch(url)).arrayBuffer()\n'
      const { problems } = await checkTaskScript(code, { 'download.ts': helper })
      expect(problems).toEqual([
        { file: 'download.ts', ...lastFetchOf(helper), message: GLOBAL_FETCH_PROBLEM, code: 'TS2304' },
      ])
    },
    TIMEOUT,
  )

  it(
    'accepts a helper that gets the fetch of a task',
    async () => {
      const code = `${TASK_IMPORTS}import { download } from './download.ts'\nexport default {\n  'time/advance': task(async (_props, { fetch }) => {\n    await download(fetch, ${URL_TEXT})\n    return {}\n  }),\n} satisfies Handlers\n`
      const helper =
        "import type { TaskFetch } from '@thrashplay/wishem-scripts'\nexport const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()\n"
      expect((await checkTaskScript(code, { 'download.ts': helper })).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'accepts a local name fetch',
    async () => {
      const code = pureOf('    const fetch = (n: number) => n + 1\n    void fetch(1)')
      expect((await checkTaskScript(code)).problems).toEqual([])
    },
    TIMEOUT,
  )
})

const checkNamed = (name: string, code: string): Promise<CodeCheck> =>
  runCheck(
    {
      kind: 'script',
      name,
      code,
      sidecar: JSON.stringify({ componentType: COLOR, props: { color: COLOR_FIELD } }),
      definitions: [{ id: COLOR, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }],
      folder: '/virtual/assets',
      root: '/virtual/assets',
      others: [],
    },
    () => Promise.resolve(null),
  )

const newAssetsProblem = (handler: string): string =>
  `The handler "${handler}" returns "newAssets", but only a task can add assets.`

describe('new assets in a script', () => {
  it.each([
    ['with no annotation', "export default { 'time/advance': () => ({ newAssets: [] }) }\n"],
    [
      'with satisfies Handlers',
      "import type { Handlers } from './Color.script.gen.ts'\nexport default { 'time/advance': () => ({ color: 'a', newAssets: [] }) } satisfies Handlers\n",
    ],
    [
      'in one of two returns',
      "export default { 'time/advance': (props: { color?: string }) => (props.color ? { color: props.color } : { newAssets: [] }) }\n",
    ],
    [
      'in a result with an index signature',
      "export default { 'time/advance': () => ({ newAssets: [] }) as Record<string, never[]> & { newAssets: never[] } }\n",
    ],
  ])(
    'gives one problem for a pure handler %s',
    async (_title, code) => {
      const { problems } = await checkNamed('Color', code)
      expect(problems.map((problem) => problem.message)).toEqual([newAssetsProblem('time/advance')])
    },
    TIMEOUT,
  )

  it(
    'accepts a task with newAssets',
    async () => {
      const code =
        "import { task } from '@thrashplay/wishem-scripts'\nimport type { Handlers } from './Generator.script.gen.ts'\nexport default {\n  generate: task(async (_props, { newId }) => ({ newAssets: [{ id: newId('asset'), components: [] }] })),\n} satisfies Handlers<'generate'>\n"
      expect((await checkNamed('Generator', code)).problems).toEqual([])
    },
    TIMEOUT,
  )

  const typed =
    "import { task, type Script } from '@thrashplay/wishem-scripts'\ntype P = { readonly color: string | undefined }\n"
  const body = "() => ({ color: 'a', newAssets: [] })"
  const literal = `{ 'time/advance': ${body} }`
  const taskLiteral = "{ 'time/advance': task(async () => ({ color: 'a', newAssets: [] })) }"
  const annotated = (initializer: string): string =>
    `${typed}const script: Script<P> = ${initializer}\nexport default script\n`

  it.each([
    ['an arrow function', annotated(literal)],
    ['a function expression', annotated("{ 'time/advance': function () { return { color: 'a', newAssets: [] } } }")],
    ['a method', annotated("{ 'time/advance'() { return { color: 'a', newAssets: [] } } }")],
    ['a computed name', annotated(`{ ['time/advance']: ${body} }`)],
    [
      'one of two returns',
      annotated("{ 'time/advance': (props) => (props.color ? { color: 'b' } : { color: 'a', newAssets: [] }) }"),
    ],
    ['parentheses around the literal', annotated(`(${literal})`)],
    ['satisfies around the literal', annotated(`${literal} satisfies Script<P>`)],
    ['as around the literal', `${typed}const script = ${literal} as Script<P>\nexport default script\n`],
    ['each wrapper around the literal', annotated(`((${literal}) satisfies Script<P>) as Script<P>`)],
    ['an export list', `${typed}const script: Script<P> = ${literal}\nexport { script as default }\n`],
    ['the annotation any', `const script: any = ${literal}\nexport default script\n`],
    ['no annotation', `const script = ${literal}\nexport default script\n`],
  ])(
    'gives one problem for a variable with %s',
    async (_title, code) => {
      const { problems } = await checkNamed('Color', code)
      expect(problems.map((problem) => problem.message)).toEqual([newAssetsProblem('time/advance')])
    },
    TIMEOUT,
  )

  it(
    'gives one problem for each pure handler of a variable, and none for a task',
    async () => {
      const code = annotated(
        `{ 'time/advance': ${body}, enable: ${body}, start: task(async () => ({ color: 'a', newAssets: [] })) }`,
      )
      const { problems } = await checkNamed('Color', code)
      expect(problems.map((problem) => problem.message)).toEqual([
        newAssetsProblem('time/advance'),
        newAssetsProblem('enable'),
      ])
    },
    TIMEOUT,
  )

  it.each([
    ['the type Script', annotated(taskLiteral)],
    ['as around the literal', `${typed}const script = ${taskLiteral} as Script<P>\nexport default script\n`],
  ])(
    'accepts a task with newAssets in a variable with %s',
    async (_title, code) => {
      expect((await checkNamed('Color', code)).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'accepts the handlers and the tasks of a script with the type Script',
    async () => {
      const code =
        "import { task } from '@thrashplay/wishem-scripts'\nimport type { Script } from '@thrashplay/wishem-scripts'\nconst script: Script<{ readonly color: string | undefined }> = {\n  'time/advance': () => undefined,\n  start: task(async () => undefined),\n}\nexport default script\n"
      expect((await checkNamed('Color', code)).problems).toEqual([])
    },
    TIMEOUT,
  )
})
