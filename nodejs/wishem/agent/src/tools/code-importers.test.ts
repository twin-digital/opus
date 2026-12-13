import { describe, expect, it } from 'vitest'
import { codeImportersOf } from './code-importers.js'

const importersOfBadge = (texts: Record<string, string>) =>
  codeImportersOf({ 'Badge.tsx': 'export default null\n', ...texts }, 'Badge.tsx', 'view')

describe('codeImportersOf', () => {
  it('finds a static import', () => {
    expect(importersOfBadge({ 'Panel.tsx': "import Badge from './Badge.tsx'\nexport default Badge\n" })).toEqual([
      'Panel.tsx',
    ])
  })

  it('finds an export from', () => {
    expect(importersOfBadge({ 'all.ts': "export { default as Badge } from './Badge.tsx'\n" })).toEqual(['all.ts'])
  })

  it('finds a .js path to a .ts file', () => {
    const texts = {
      'Util.ts': 'export const one = 1\n',
      'Count.ts': "import { one } from './Util.js'\nexport default one\n",
    }
    expect(codeImportersOf(texts, 'Util.ts', 'script')).toEqual(['Count.ts'])
  })

  it('finds a dynamic import', () => {
    expect(importersOfBadge({ 'Lazy.tsx': "export const load = () => import('./Badge.tsx')\n" })).toEqual(['Lazy.tsx'])
  })

  it('gives no file that imports nothing, another file, or a package', () => {
    expect(
      importersOfBadge({
        'Plain.tsx': 'export default null\n',
        'Other.tsx': "import Plain from './Plain.tsx'\nimport react from 'react'\nexport default [Plain, react]\n",
        'Badge.view.json': "import Badge from './Badge.tsx'",
      }),
    ).toEqual([])
  })

  it('does not give the file itself, and does not follow imports further', () => {
    const texts = {
      'Badge.tsx': "import Badge from './Badge.tsx'\nexport default Badge\n",
      'Panel.tsx': "import Badge from './Badge.tsx'\nexport default Badge\n",
      'Page.tsx': "import Panel from './Panel.tsx'\nexport default Panel\n",
    }
    expect(codeImportersOf(texts, 'Badge.tsx', 'view')).toEqual(['Panel.tsx'])
  })

  it('gives the files in code-point order', () => {
    const code = "import './Badge.tsx'\n"
    expect(importersOfBadge({ '\u{1F600}.ts': code, 'b.ts': code, 'Ａ.ts': code, 'Z.ts': code })).toEqual([
      'Z.ts',
      'b.ts',
      'Ａ.ts',
      '\u{1F600}.ts',
    ])
  })
})
