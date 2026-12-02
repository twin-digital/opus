import { describe, expect, it } from 'vitest'
import { candidatesOf, findNeeds, importsOf, resolveRelative } from './resolve.js'

type Answer = string | true | null

const lookupOf = (answers: Record<string, Answer>) => (path: string) => (path in answers ? answers[path] : undefined)

describe('candidatesOf', () => {
  it.each([
    ['./x.js', ['x.ts', 'x.tsx', 'x.js']],
    ['./x.jsx', ['x.tsx']],
    ['./x.ts', ['x.ts']],
    ['./x.tsx', ['x.tsx']],
    ['./x.mts', ['x.mts']],
    ['./x.mjs', ['x.mjs']],
    ['./x.json', ['x.json']],
    ['./x', ['x.ts', 'x.tsx', 'x/index.ts', 'x/index.tsx']],
    [
      './Color.script.gen',
      ['Color.script.gen.ts', 'Color.script.gen.tsx', 'Color.script.gen/index.ts', 'Color.script.gen/index.tsx'],
    ],
    ['./sub/x.js', ['sub/x.ts', 'sub/x.tsx', 'sub/x.js']],
  ])('gives the candidates of %s', (specifier, expected) => {
    expect(candidatesOf(specifier, 'A.ts', 'script')).toEqual(expected)
  })

  it('joins the folder of the importing file', () => {
    expect(candidatesOf('../x.ts', 'sub/A.ts', 'script')).toEqual(['x.ts'])
  })

  it('gives the index of the folder for a dot', () => {
    expect(candidatesOf('.', 'sub/A.ts', 'script')).toEqual(['sub/index.ts', 'sub/index.tsx'])
  })

  it('gives no candidate for a path out of the root', () => {
    expect(candidatesOf('../x.ts', 'A.ts', 'script')).toBeUndefined()
    expect(candidatesOf('../../x', 'sub/A.ts', 'script')).toBeUndefined()
  })

  it('gives the file of an asset ending only for a view', () => {
    expect(candidatesOf('./a.css', 'A.tsx', 'view')).toEqual(['a.css'])
    expect(candidatesOf('./a.css', 'A.ts', 'script')).toEqual([
      'a.css.ts',
      'a.css.tsx',
      'a.css/index.ts',
      'a.css/index.tsx',
    ])
  })
})

describe('resolveRelative', () => {
  it('finds the first candidate that exists', () => {
    const lookup = lookupOf({ 'x.ts': null, 'x.tsx': 'a', 'x.js': 'b' })
    expect(resolveRelative('./x.js', 'A.ts', 'script', lookup)).toEqual({ kind: 'found', path: 'x.tsx' })
  })

  it('reports a missing file and a path out of the root', () => {
    expect(resolveRelative('./x', 'A.ts', 'script', lookupOf({}))).toEqual({ kind: 'missing' })
    expect(resolveRelative('../x', 'A.ts', 'script', lookupOf({}))).toEqual({ kind: 'outside' })
  })

  it('finds an index file and a name with a dot', () => {
    expect(resolveRelative('./x', 'A.ts', 'script', lookupOf({ 'x/index.ts': '' }))).toEqual({
      kind: 'found',
      path: 'x/index.ts',
    })
    expect(resolveRelative('./Color.script.gen', 'A.ts', 'script', lookupOf({ 'Color.script.gen.ts': '' }))).toEqual({
      kind: 'found',
      path: 'Color.script.gen.ts',
    })
  })
})

describe('importsOf', () => {
  it('finds each form of import', () => {
    const text = [
      "import a from './a.ts'",
      "import type { B } from './b.ts'",
      "export { d } from './d.ts'",
      "import f = require('./f.ts')",
      "const x = import('./g.ts')",
      "type Q = import('./h.ts').Q",
      "declare module 'zz' { import q from './q.ts' }",
      "import './side.ts'",
    ].join('\n')
    expect(importsOf('A.ts', text)).toEqual(
      expect.arrayContaining(['./a.ts', './b.ts', './d.ts', './f.ts', './g.ts', './h.ts', './q.ts', './side.ts']),
    )
  })
})

describe('findNeeds', () => {
  it('asks for each candidate once', () => {
    const lookup = lookupOf({ 'A.ts': "import './x.js'\nimport './x.js'" })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual(['x.ts', 'x.tsx', 'x.js'])
  })

  it('asks for the imports of a file that an answer gives, and not for answered paths', () => {
    const lookup = lookupOf({
      'A.ts': "import './b.ts'",
      'b.ts': "export { c } from './c.mts'\nconst d = import('./d.mjs')",
      'c.mts': '',
    })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual(['d.mjs'])
  })

  it('handles a cycle of two files', () => {
    const lookup = lookupOf({ 'A.ts': "import './b.ts'", 'b.ts': "import './A.ts'" })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual([])
  })

  it('follows a .js helper and the first existing candidate', () => {
    const lookup = lookupOf({
      'A.ts': "import './h.js'",
      'h.ts': null,
      'h.tsx': null,
      'h.js': "import './i.ts'",
    })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual(['i.ts'])
  })

  it('asks for nothing for a package, an absolute path, or a path out of the root', () => {
    const lookup = lookupOf({
      'A.ts':
        "import 'node:fs'\nimport '/etc/hostname'\nimport '../x.ts'\nimport type { S } from '@thrashplay/wishem-scripts'",
    })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual([])
  })

  it('does not follow an import of a file that is not reached', () => {
    const lookup = lookupOf({ 'A.ts': '', 'orphan.ts': "import './z.ts'" })
    expect(findNeeds('A.ts', 'script', lookup)).toEqual([])
  })
})
