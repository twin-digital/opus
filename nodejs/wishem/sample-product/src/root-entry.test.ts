import { describe, expect, it } from 'vitest'
import * as root from './index.js'

const sources = import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true })

describe('the root entry', () => {
  it('exports the IDs and COLORS, and no behaviors', () => {
    expect(Object.keys(root).sort()).toEqual([
      'COLORS',
      'COLOR_COMPONENT',
      'COLOR_FIELD',
      'COLOR_TYPE',
      'COUNTER_COMPONENT',
      'COUNTER_TYPE',
      'COUNT_FIELD',
      'SAMPLE_ENTITY',
    ])
  })

  it('has source files', () => {
    expect(Object.keys(sources)).toContain('./index.ts')
  })

  it('imports no view and no module of React', () => {
    for (const [name, text] of Object.entries(sources)) {
      if (name.endsWith('.test.ts')) {
        continue
      }
      const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
      for (const specifier of specifiers) {
        expect(specifier, name).not.toMatch(/^react(-dom)?(\/|$)/)
        expect(specifier, name).not.toMatch(/wishem-renderer-react/)
        expect(specifier, name).not.toMatch(/views\//)
      }
    }
  })
})
