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
      'IMAGE_BYTES_FIELD',
      'IMAGE_TYPE',
      'RUNNER_COMPONENT',
      'RUNNER_ENTITY',
      'RUNNER_MOVE_X_FIELD',
      'RUNNER_MOVE_Y_FIELD',
      'RUNNER_SWINGS_FIELD',
      'RUNNER_SWORD_FIELD',
      'RUNNER_TYPE',
      'RUNNER_X_FIELD',
      'SAMPLE_ENTITY',
      'SPRITE_IMAGE_FIELD',
      'SPRITE_TYPE',
    ])
  })

  it('has source files', () => {
    expect(Object.keys(sources)).toContain('./index.ts')
  })

  it('imports no script, directly or through a module of src', () => {
    const seen = new Set<string>()
    const walk = (name: string) => {
      if (seen.has(name)) {
        return
      }
      seen.add(name)
      const text = sources[name] ?? ''
      const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
      for (const specifier of specifiers) {
        expect(specifier, name).not.toMatch(/(^|\/)scripts(\/|$)/)
        expect(specifier, name).not.toMatch(/\.script(\.gen)?(\.js|\.json)?$/)
        if (specifier.startsWith('.')) {
          walk(`./${specifier.replace(/^\.\//, '').replace(/\.js$/, '.ts')}`)
        }
      }
    }
    walk('./index.ts')
    expect([...seen].sort()).toEqual(['./colors.ts', './ids.ts', './index.ts'])
  })

  it('imports no view and no module of React or PixiJS', () => {
    for (const [name, text] of Object.entries(sources)) {
      if (name.endsWith('.test.ts')) {
        continue
      }
      const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
      for (const specifier of specifiers) {
        expect(specifier, name).not.toMatch(/^react(-dom)?(\/|$)/)
        expect(specifier, name).not.toMatch(/wishem-renderer-react/)
        expect(specifier, name).not.toMatch(/^pixi\.js(\/|$)/)
        expect(specifier, name).not.toMatch(/wishem-renderer-pixi/)
        expect(specifier, name).not.toMatch(/views\//)
      }
    }
  })
})
