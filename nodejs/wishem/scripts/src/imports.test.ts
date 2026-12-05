import { describe, expect, it } from 'vitest'
import { packageImports } from './imports.js'
import { packageNameOf as fromNode } from './node.js'
import { packageNameOf } from './package-name.js'

describe('packageImports', () => {
  it('gives the names of static imports, sorted and with no repeat', () => {
    const code = `import { b } from 'beta'\nimport a from "alpha"\nimport * as c from 'alpha'\nimport d, { e } from 'delta'`
    expect(packageImports(code)).toEqual(['alpha', 'beta', 'delta'])
  })

  it('gives the names of type-only imports', () => {
    expect(packageImports(`import type { T } from 'types-only'\nimport { type U } from 'inline-type'`)).toEqual([
      'inline-type',
      'types-only',
    ])
  })

  it('gives the names of re-exports', () => {
    expect(packageImports(`export * from 'one'\nexport { a } from 'two'\nexport * as ns from 'three'`)).toEqual([
      'one',
      'three',
      'two',
    ])
  })

  it('gives the name of a side effect import', () => {
    expect(packageImports(`import 'effect'`)).toEqual(['effect'])
  })

  it('gives the name of a dynamic import with a literal', () => {
    expect(packageImports(`const m = await import('lazy')\nawait import("lazy-2", { with: {} })`)).toEqual([
      'lazy',
      'lazy-2',
    ])
  })

  it('gives no name for a dynamic import with no literal', () => {
    expect(packageImports('await import(name)\nawait import(`x-${y}`)')).toEqual([])
  })

  it('reads a multi-line import', () => {
    expect(packageImports(`import {\n  a,\n  b as c,\n} from\n  'multi'`)).toEqual(['multi'])
  })

  it('skips comments', () => {
    const code = `// import x from 'line'\n/* import y from 'block'\n */ import z from 'real'`
    expect(packageImports(code)).toEqual(['real'])
  })

  it('skips strings and templates that hold an import', () => {
    const code = [
      `const a = "import x from 'in-string'"`,
      "const b = `import y from 'in-template'`",
      'const c = `${1} import z from "in-tail"`',
      `const d = 'it\\'s' + "from 'x'"`,
      `import ok from 'ok'`,
    ].join('\n')
    expect(packageImports(code)).toEqual(['ok'])
  })

  it('reads code after a template with a substitution', () => {
    expect(packageImports("const a = `x${{ y: 1 }.y}z`\nimport ok from 'ok'")).toEqual(['ok'])
  })

  it('skips a regular expression that holds a quote or a comment mark', () => {
    const code = `const r = /'|\\/\\/|[/']/g\nconst s = a / b\nimport ok from 'ok'`
    expect(packageImports(code)).toEqual(['ok'])
  })

  it('skips relative, absolute, node:, other protocol, and # specifiers', () => {
    const code = [
      `import a from './a.js'`,
      `import b from '../b.js'`,
      `import c from '/abs.js'`,
      `import d from 'node:fs'`,
      `import e from 'data:text/javascript,1'`,
      `import f from '#internal'`,
      `import g from ''`,
    ].join('\n')
    expect(packageImports(code)).toEqual([])
  })

  it('gives the name of a scoped package and of a subpath', () => {
    expect(packageImports(`import a from '@scope/name/sub/path.js'\nimport b from 'noise/sub'`)).toEqual([
      '@scope/name',
      'noise',
    ])
  })

  it('does not take other code that has the word from', () => {
    const code = `export const a = 1\nconst from = 'x'\nexport function f() { return Array.from('abc') }\nobj.import('y')`
    expect(packageImports(code)).toEqual([])
  })

  it('gives the name of an import after an export that has no semicolon', () => {
    expect(packageImports(`export { a }\nimport b from 'next'`)).toEqual(['next'])
  })
})

describe('packageNameOf', () => {
  it('is the same function in the root entry and in the node entry', () => {
    expect(fromNode).toBe(packageNameOf)
    expect(packageNameOf('@scope/name/sub')).toBe('@scope/name')
  })
})
