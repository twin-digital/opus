import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { wishemPath } from '../test-support.js'
import type { CodeRequest } from './problems.js'
import { COUNT, COUNT_FIELD, checkView, checkViewOnDisk, countHead, viewRequest } from './view-test-support.js'

const TIMEOUT = 30_000
const VIEW = `${countHead('wishem: ViewTools')}const V = ({ count }: P) => <p>{count}</p>\nexport default V\n`
const pass = (code: string, files: Record<string, string | true | null> = {}) => {
  const result = checkView(code, files)
  expect(result.problems).toEqual([])
}

describe('the JSX and the packages of a view', () => {
  it(
    'passes react, react-dom, and the type package',
    () => {
      pass(VIEW)
      pass(
        "import { useState } from 'react'\nimport { createPortal } from 'react-dom'\n" +
          'const V = () => { const [n] = useState(1); return createPortal(<p>{n}</p>, document.body) }\nexport default V\n',
      )
    },
    TIMEOUT,
  )

  it(
    'gives no warning for a field that the prop map does not name',
    () => {
      const size = { id: 'fld_00000000-0000-4000-8000-000000000001', label: 'size', type: 'number' }
      const fields = [{ id: COUNT_FIELD, label: 'count', type: 'number' }, size]
      const definitions = [{ id: COUNT, label: 'Count', fields } as ComponentTypeDefinition]
      const result = checkView(VIEW, {}, { definitions })
      expect(result.problems).toEqual([])
      expect(result.warnings).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'finds a hook with a wrong type and an element that does not exist',
    () => {
      const hook =
        "import { useState } from 'react'\nconst V = () => { const [n] = useState<number>('a'); return <p>{n}</p> }\nexport default V\n"
      expect(checkView(hook).problems[0]).toMatchObject({ file: 'Count.tsx', line: 2, code: 'TS2345' })
      const tag = 'export default () => <notatag />\n'
      expect(checkView(tag).problems[0]).toMatchObject({ file: 'Count.tsx', line: 1, code: 'TS2339' })
    },
    TIMEOUT,
  )

  it(
    'finds a wrong value for setField',
    () => {
      const code =
        "import type { ViewTools } from '@thrashplay/wishem-renderer-react'\nimport type { Values } from './Count.view.gen.ts'\n" +
        "const V = ({ wishem }: { count: number | undefined; wishem: ViewTools<Values> }) => <button onClick={() => void wishem.setField('count', 'ten')} />\nexport default V\n"
      expect(checkView(code).problems[0]).toMatchObject({ code: 'TS2345', line: 3 })
    },
    TIMEOUT,
  )

  it(
    'refuses pixi.js and each value use of the type package',
    () => {
      const message =
        'The module "pixi.js" cannot be imported. A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.'
      const pixi = checkView(`import { Sprite } from 'pixi.js'\nexport const s = Sprite\n${VIEW}`)
      expect(pixi.problems).toEqual([{ file: 'Count.tsx', message, line: 1, column: 24 }])
      const value = checkView(`import { createViewTools } from '@thrashplay/wishem-renderer-react'\n${VIEW}`)
      expect(value.problems[0]).toMatchObject({
        message: 'Import only types of "@thrashplay/wishem-renderer-react": use import type.',
        line: 1,
      })
      const required = checkView("import x = require('@thrashplay/wishem-renderer-react')\n" + VIEW)
      expect(required.problems[0]?.message).toBe(
        'Import only types of "@thrashplay/wishem-renderer-react": use import type.',
      )
    },
    TIMEOUT,
  )

  it(
    'finds a second React view of one component type and not a PixiJS view',
    () => {
      const others = [{ name: 'Count', componentType: COUNT }]
      const second = checkView(VIEW, {}, { name: 'Other', others })
      expect(second.problems).toContainEqual({
        file: 'Other.view.json',
        message: `the sidecars Count.view.json and Other.view.json name the same component type ${COUNT}. No view is drawn.`,
      })
      const pixi = checkView(
        VIEW,
        {},
        {
          name: 'Other',
          others,
          sidecar: JSON.stringify({ kind: 'pixi', componentType: COUNT, props: { count: COUNT_FIELD } }),
        },
      )
      expect(pixi.problems).toEqual([
        {
          file: 'Other.view.json',
          message: 'Other.view.json: the kind "pixi" is not "react". The check takes React views only.',
        },
      ])
      expect(pixi.types).toBeUndefined()
    },
    TIMEOUT,
  )

  it(
    'gives a problem for a sidecar with no definition and no text',
    () => {
      const result = checkView(VIEW, {}, { definitions: [] })
      expect(result.problems).toEqual([
        { file: 'Count.view.json', message: `Count.view.json: the component type ${COUNT} has no definition` },
      ])
      expect(result.types).toBeUndefined()
    },
    TIMEOUT,
  )

  it(
    'resolves an import with no extension and a file of the folder',
    () => {
      const code = `import H from './Helper'\nimport { z } from './z.js'\nconst V = () => <H n={z} />\nexport default V\n`
      pass(code, {
        'Helper.ts': null,
        'Helper.tsx': 'export default ({ n }: { n: number }) => <b>{n}</b>',
        'z.ts': 'export const z = 1',
      })
    },
    TIMEOUT,
  )

  it(
    'works in a project folder with no node_modules and no package.json',
    async () => {
      const base = await mkdtemp(join(tmpdir(), 'wishem-view-'))
      try {
        const folder = join(base, 'views')
        await mkdir(folder)
        const result = checkView(VIEW, {}, { folder, root: folder })
        expect(result.problems).toEqual([])
      } finally {
        await rm(base, { recursive: true })
      }
    },
    TIMEOUT,
  )
})

describe('a member fetch in a view', () => {
  const head = countHead('wishem: ViewTools')
  const missing = (type: string) => `Property 'fetch' does not exist on type '${type}'.`
  const noFiles: Record<string, string> = {}
  it.each([
    {
      path: 'the view file, for a prop',
      code: `${head}const V = (props: P) => <p>{props.fetch}</p>\nexport default V\n`,
      files: noFiles,
      problem: { file: 'Count.tsx', message: missing('P'), code: 'TS2339' },
    },
    {
      path: 'the view file, with a similar member',
      code: `const api = { fetched: 1 }\nexport const n = api.fetch\n${VIEW}`,
      files: noFiles,
      problem: {
        file: 'Count.tsx',
        message: `${missing('{ fetched: number; }')} Did you mean 'fetched'?`,
        code: 'TS2551',
      },
    },
    {
      path: 'a helper file',
      code: `import { n } from './h.js'\nexport const m = n\n${VIEW}`,
      files: { 'h.ts': 'const api = { a: 1 }\nexport const n = api.fetch\n' },
      problem: { file: 'h.ts', message: missing('{ a: number; }'), code: 'TS2339' },
    },
  ])(
    'keeps the message of TypeScript in $path',
    ({ code, files, problem }) => {
      expect(checkView(code, files).problems).toEqual([expect.objectContaining(problem)])
    },
    TIMEOUT,
  )
})

const ENDINGS = ['css', 'module.css', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'woff', 'woff2']

describe('the assets of a view', () => {
  it.each(ENDINGS)(
    'accepts a file that exists with the ending .%s',
    (ending) => {
      pass(`import url from './a.${ending}'\nvoid url\n${VIEW}`, { [`a.${ending}`]: true })
    },
    TIMEOUT,
  )

  it.each(ENDINGS)(
    'refuses a file that does not exist with the ending .%s',
    (ending) => {
      const result = checkView(`import './a.${ending}'\n${VIEW}`, { [`a.${ending}`]: null })
      expect(result.problems).toEqual([
        { file: 'Count.tsx', message: `The file "./a.${ending}" does not exist.`, line: 1, column: 8, code: 'TS2307' },
      ])
    },
    TIMEOUT,
  )

  it(
    'types a plain asset as a string and a module of styles as a record',
    () => {
      const files = { 'a.css': true, 'b.module.css': true } as const
      pass(`import a from './a.css'\nimport b from './b.module.css'\nexport const s: string = a + b.x\n${VIEW}`, files)
      const wrong = checkView(`import a from './a.css'\nexport const n: number = a\n${VIEW}`, files)
      expect(wrong.problems[0]).toMatchObject({ code: 'TS2322', line: 2 })
      const record = checkView(`import b from './b.module.css'\nexport const n: number = b.x\n${VIEW}`, files)
      expect(record.problems[0]).toMatchObject({ code: 'TS2322', line: 2 })
    },
    TIMEOUT,
  )
})

describe('the root of a view', () => {
  const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
  const src = wishemPath('workbench-app/src/').replace(/\/$/, '')
  const appBar = async (root: string): Promise<CodeRequest> => {
    const folder = join(src, 'views')
    return {
      kind: 'view',
      name: 'AppBar',
      code: await readFile(join(folder, 'AppBar.tsx'), 'utf8'),
      sidecar: await readFile(join(folder, 'AppBar.view.json'), 'utf8'),
      definitions: [
        JSON.parse(
          await readFile(wishemPath(`workbench/model/definitions/${APP_BAR}.json`), 'utf8'),
        ) as ComponentTypeDefinition,
      ],
      folder,
      root,
      others: [],
    }
  }

  it(
    'passes AppBar with the source folder of the page as the import root',
    async () => {
      const result = await checkViewOnDisk(await appBar(src))
      expect(result.problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'refuses the import of the components folder with no import root',
    async () => {
      const result = await checkViewOnDisk(await appBar(join(src, 'views')))
      expect(result.problems).toContainEqual({
        file: 'AppBar.tsx',
        message: 'The file "../components/AppBar.js" is out of the folder.',
        line: 1,
        column: 24,
      })
    },
    TIMEOUT,
  )

  it(
    'refuses a path above the import root',
    () => {
      const root = '/virtual/project/src'
      const result = checkView(`import '../../secret.js'\n${VIEW}`, {}, { folder: `${root}/views`, root })
      expect(result.problems).toEqual([
        { file: 'Count.tsx', message: 'The file "../../secret.js" is out of the folder.', line: 1, column: 8 },
      ])
    },
    TIMEOUT,
  )

  it(
    'gives no problem for a package that a trusted file imports and does not find',
    () => {
      const root = '/virtual/project/src'
      const code = `import { x } from '../lib.js'\nexport const n: number = x\n${VIEW}`
      const files = { 'lib.ts': "import { q } from 'no-such-package'\nexport const x: number = q\n" }
      expect(checkView(code, files, { folder: `${root}/views`, root }).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'resolves the package of a trusted file from its real folder',
    async () => {
      const base = await mkdtemp(join(tmpdir(), 'wishem-root-'))
      try {
        await mkdir(join(base, 'node_modules', 'foo'), { recursive: true })
        await mkdir(join(base, 'src', 'views'), { recursive: true })
        await writeFile(join(base, 'node_modules', 'foo', 'package.json'), '{"name":"foo","types":"index.d.ts"}')
        await writeFile(join(base, 'node_modules', 'foo', 'index.d.ts'), 'export declare const n: number\n')
        await writeFile(join(base, 'src', 'lib.ts'), "import { n } from 'foo'\nexport const m = n\n")
        const root = join(base, 'src')
        const folder = join(root, 'views')
        const result = await checkViewOnDisk(
          viewRequest(`import { m } from '../lib.js'\nexport const s: string = m\n${VIEW}`, { folder, root }),
        )
        expect(result.problems.map((problem) => problem.code)).toEqual(['TS2322'])
      } finally {
        await rm(base, { recursive: true })
      }
    },
    TIMEOUT,
  )
})

describe('the toolkit of a workbench view', () => {
  const UI = '@thrashplay/wishem-ui'
  const uiFolder = dirname(createRequire(import.meta.url).resolve(`${UI}/package.json`))
  const viewPackages = { [UI]: uiFolder }
  const BADGE = (variant: string) =>
    `${countHead('wishem: ViewTools')}import { Badge } from '${UI}'\n` +
    `const V = ({ count }: P) => <Badge variant='${variant}'>{count}</Badge>\nexport default V\n`

  it(
    'gives a .js helper of a views folder no import rules of a script',
    () => {
      const code = `${countHead('wishem: ViewTools')}import { Badge } from './h.js'\nconst V = ({ count }: P) => <Badge>{count}</Badge>\nexport default V\n`
      const files = { 'h.js': `export { Badge } from '${UI}'\n` }
      expect(checkView(code, files, { viewPackages }).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'passes a Badge with the map',
    () => {
      expect(checkView(BADGE('info'), {}, { viewPackages }).problems).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'takes the types from the package: a wrong variant is a problem',
    () => {
      const { problems } = checkView(BADGE('nonsense'), {}, { viewPackages })
      expect(problems).toHaveLength(1)
      expect(problems[0]).toMatchObject({ file: 'Count.tsx', code: 'TS2322' })
      expect(problems[0]?.message).toContain('"nonsense"')
    },
    TIMEOUT,
  )

  it(
    'refuses a subpath, and a call with no map',
    () => {
      const subpath = BADGE('info').replace(`'${UI}'`, `'${UI}/src/index.ts'`)
      const sub = checkView(subpath, {}, { viewPackages })
      expect(sub.problems).toHaveLength(1)
      expect(sub.problems[0]?.message).toContain(
        `The module "${UI}/src/index.ts" cannot be imported. A view imports only`,
      )
      const none = checkView(BADGE('info'))
      expect(none.problems).toHaveLength(1)
      expect(none.problems[0]?.message).toBe(
        `The module "${UI}" cannot be imported. A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.`,
      )
    },
    TIMEOUT,
  )

  it(
    'gives a problem for the import when the package has no dist folder',
    async () => {
      const unbuilt = await mkdtemp(join(tmpdir(), 'wishem-ui-unbuilt-'))
      try {
        await writeFile(join(unbuilt, 'package.json'), await readFile(join(uiFolder, 'package.json')))
        const { problems } = checkView(BADGE('info'), {}, { viewPackages: { [UI]: unbuilt } })
        expect(problems).toHaveLength(1)
        expect(problems[0]).toMatchObject({ file: 'Count.tsx' })
        expect(problems[0]?.message).toContain(UI)
      } finally {
        await rm(unbuilt, { recursive: true, force: true })
      }
    },
    TIMEOUT,
  )
})
