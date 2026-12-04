import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const source = readFileSync(resolve(root, 'scripts', 'e2e-server.ts'), 'utf8')
const ignored = readFileSync(resolve(root, '.gitignore'), 'utf8').split('\n')
const block = /const modeName =([\s\S]*?)\nconst workbenchViewsCopy/.exec(source)?.[1] ?? ''
const modes = [...block.matchAll(/(?:(\w+) \?\s*|: )'([\w-]+)'/g)].map((match) => ({
  flag: match[1],
  name: match[2],
}))

describe('e2e-server workbench views folders', () => {
  it('gives each mode its own folder', () => {
    const names = modes.map((mode) => mode.name)
    expect(names.length).toBeGreaterThan(8)
    expect(new Set(names).size).toBe(names.length)
  })

  it('has a mode for the agent ring', () => {
    expect(modes.find((mode) => mode.flag === 'withAgentRing')?.name).toBe('agent-ring')
  })

  it('has a mode for the write tools', () => {
    expect(modes.find((mode) => mode.flag === 'withWriteTools')?.name).toBe('write-tools')
  })

  it('has a mode for the wish box with its port, its folders, and its routes', () => {
    expect(modes.find((mode) => mode.flag === 'withWishBox')?.name).toBe('wish-box')
    expect(source).toMatch(/withWishBox \? 4198/)
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-wish-box-${name}-'))`)
      expect(ignored).toContain(`.e2e-wish-box-${name}-*/`)
    }
    expect(source).toContain("'/__wish-requests'")
    expect(source).toContain("'/__wish-box-syncs'")
  })

  it('ignores the folder of each mode in git', () => {
    for (const mode of modes) {
      expect(ignored).toContain(`.e2e-${mode.name}-wb-views/`)
    }
  })
})
