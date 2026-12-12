import type { CodePart } from '@thrashplay/wishem-core'
import { describe, expect, it, vi } from 'vitest'
import {
  helperFiles,
  importGraph,
  importersOf,
  isHelperFile,
  isWritableHelperName,
  reachingCodeFiles,
} from './helper-files.js'

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }))

vi.mock('typescript', async (importOriginal) => {
  const original = await importOriginal<{ default: typeof import('typescript') }>()
  const real = original.default
  parse.mockImplementation((...args: Parameters<typeof real.createSourceFile>) => real.createSourceFile(...args))
  return { ...original, default: { ...real, createSourceFile: parse } }
})

const partOf = (files: Record<string, string>): CodePart => files

const SCRIPTS = {
  'scripts/Move.ts': "import { step } from './rules.js'\nexport default {}\n",
  'scripts/Move.script.json': '{}',
  'scripts/Hit.ts': "import { step } from './rules'\nexport default {}\n",
  'scripts/Hit.script.json': '{}',
  'scripts/rules.ts': 'export const step = 1\n',
  'scripts/Hit.script.gen.ts': 'export {}\n',
  'scripts/rules.test.ts': 'export {}\n',
  'scripts/data.json': '{}',
}

describe('isWritableHelperName', () => {
  it('accepts <name>.ts in scripts and <name>.ts or <name>.tsx in views', () => {
    expect(isWritableHelperName('scripts', 'rules.ts')).toBe(true)
    expect(isWritableHelperName('scripts', 'rules.tsx')).toBe(false)
    expect(isWritableHelperName('views', 'picture.tsx')).toBe(true)
    expect(isWritableHelperName('views', 'picture.ts')).toBe(true)
  })

  it('refuses a path, another extension, and a name with a character outside the rule', () => {
    for (const file of [
      '../rules.ts',
      'a/b.ts',
      'rules.js',
      'rules.json',
      '1rules.ts',
      'my-rules.ts',
      '.ts',
      'a.b.ts',
    ]) {
      expect(isWritableHelperName('scripts', file)).toBe(false)
    }
  })
})

describe('isHelperFile and helperFiles', () => {
  it('lists the files that are no code file, sidecar, generated file, or test file, in code-point order', () => {
    const part = partOf(SCRIPTS)
    expect(helperFiles(part, 'scripts')).toEqual(['data.json', 'rules.ts'])
    expect(isHelperFile(part, 'scripts', 'rules.ts')).toBe(true)
    expect(isHelperFile(part, 'scripts', 'Move.ts')).toBe(false)
    expect(isHelperFile(part, 'scripts', 'Move.script.json')).toBe(false)
    expect(isHelperFile(part, 'scripts', 'Hit.script.gen.ts')).toBe(false)
    expect(isHelperFile(part, 'scripts', 'rules.test.ts')).toBe(false)
    expect(isHelperFile(part, 'scripts', '../rules.ts')).toBe(false)
  })

  it('takes a .ts file with no sidecar as a helper file, and a view code file as no helper file', () => {
    const part = partOf({
      'views/Count.tsx': 'x',
      'views/Count.view.json': '{}',
      'views/Lone.tsx': 'x',
      'views/picture.ts': 'x',
      'scripts/Count.ts': 'x',
    })
    expect(helperFiles(part, 'views')).toEqual(['Lone.tsx', 'picture.ts'])
    expect(helperFiles(part, 'scripts')).toEqual(['Count.ts'])
  })

  it('gives an empty list for a folder with only scripts and sidecars', () => {
    expect(helperFiles(partOf({ 'views/A.tsx': 'x', 'views/A.view.json': '{}' }), 'views')).toEqual([])
  })
})

describe('importersOf', () => {
  const importers = (files: Record<string, string>, file = 'rules.ts') =>
    importersOf(partOf({ 'scripts/rules.ts': 'export const a = 1\n', ...files }), 'scripts', file)

  it('finds a static import, with a .js or no extension, in code-point order', async () => {
    expect(await importersOf(partOf(SCRIPTS), 'scripts', 'rules.ts')).toEqual(['Hit.ts', 'Move.ts'])
  })

  it('finds an export from, a dynamic import, and an import type', async () => {
    expect(
      await importers({
        'scripts/B.ts': "export { a } from './rules.js'\n",
        'scripts/C.ts': "export const f = () => import('./rules.js')\n",
        'scripts/D.ts': "import type { a } from './rules.js'\n",
        'scripts/E.ts': "import { a } from './other.js'\n",
      }),
    ).toEqual(['B.ts', 'C.ts', 'D.ts'])
  })

  it('finds a .js path to a .ts file, and a .js file that imports it', async () => {
    expect(
      await importers({ 'scripts/F.mjs': "import { a } from './rules.ts'\n", 'scripts/G.js': "import './rules.js'\n" }),
    ).toEqual(['F.mjs', 'G.js'])
  })

  it('ignores a package, an import of a file outside the folder, and the file itself', async () => {
    expect(
      await importers({
        'scripts/H.ts': "import x from 'rules.ts'\nimport y from '../rules.ts'\n",
        'scripts/rules.ts': "import './rules.js'\n",
      }),
    ).toEqual([])
  })

  it('resolves in the views folder with .tsx', async () => {
    const part = partOf({ 'views/pic.tsx': 'export const p = 1\n', 'views/A.tsx': "import { p } from './pic.js'\n" })
    expect(await importersOf(part, 'views', 'pic.tsx')).toEqual(['A.tsx'])
  })
})

describe('reachingCodeFiles', () => {
  it('walks a chain of two helper files to the code files', async () => {
    const part = partOf({
      'scripts/a.ts': "import './b.js'\n",
      'scripts/b.ts': 'export {}\n',
      'scripts/Move.ts': "import './a.js'\n",
      'scripts/Move.script.json': '{}',
      'scripts/Hit.ts': "import './b.js'\n",
      'scripts/Hit.script.json': '{}',
      'scripts/Lone.ts': "import './other.js'\n",
      'scripts/Lone.script.json': '{}',
    })
    expect(await reachingCodeFiles(part, 'scripts', 'b.ts')).toEqual(['Hit.ts', 'Move.ts'])
    expect(await reachingCodeFiles(part, 'scripts', 'a.ts')).toEqual(['Move.ts'])
  })

  it('ends on a cycle', async () => {
    const part = partOf({
      'scripts/a.ts': "import './b.js'\n",
      'scripts/b.ts': "import './a.js'\n",
      'scripts/Move.ts': "import './a.js'\n",
      'scripts/Move.script.json': '{}',
    })
    expect(await reachingCodeFiles(part, 'scripts', 'b.ts')).toEqual(['Move.ts'])
  })
})

const DEEP = `export const deep = ${'['.repeat(1500)}\n`

describe('importGraph', () => {
  it('parses each source file one time in a call of reachingCodeFiles', async () => {
    const part = partOf({
      'scripts/a.ts': "import './b.js'\n// graph-once\n",
      'scripts/b.ts': "import './c.js'\n// graph-once\n",
      'scripts/c.ts': 'export {}\n// graph-once\n',
      'scripts/Move.ts': "import './a.js'\n// graph-once\n",
      'scripts/Move.script.json': '{}',
    })
    parse.mockClear()
    expect(await reachingCodeFiles(part, 'scripts', 'c.ts')).toEqual(['Move.ts'])
    expect(parse).toHaveBeenCalledTimes(4)
  })

  it('does not parse a file again while its text is the same', async () => {
    const part = partOf({
      'scripts/a.ts': "import './b.js'\n// graph-cache\n",
      'scripts/b.ts': 'export {}\n// graph-cache\n',
    })
    await importGraph(part, 'scripts')
    parse.mockClear()
    expect(await importersOf(part, 'scripts', 'b.ts')).toEqual(['a.ts'])
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives no import for a file that TypeScript cannot parse', async () => {
    const part = partOf({
      'scripts/deep.js': DEEP,
      'scripts/rules.ts': 'export const a = 1\n',
      'scripts/Move.ts': "import './rules.js'\n",
      'scripts/Move.script.json': '{}',
    })
    expect(await importersOf(part, 'scripts', 'rules.ts')).toEqual(['Move.ts'])
    expect(await reachingCodeFiles(part, 'scripts', 'rules.ts')).toEqual(['Move.ts'])
  })
})
