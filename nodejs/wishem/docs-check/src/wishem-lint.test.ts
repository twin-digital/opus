import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { architectureFolder } from './index.js'

const wishemFolder = join(architectureFolder, '..', '..')
const LINT_RULES = '@thrashplay/wishem-lint-rules'
const FRAGMENT = join('eslint.config.d', '20-wishem-rules.js')
const LINT_INPUTS = ['eslint.config.d/**', 'eslint-suppressions.json', 'src/**', 'tests/**', 'scripts/**']

interface Manifest {
  name: string
  devDependencies?: Record<string, string>
}

interface TurboConfig {
  extends?: string[]
  tasks?: { lint?: { inputs?: string[] } }
}

const readJson = (folder: string, file: string): unknown =>
  JSON.parse(readFileSync(join(wishemFolder, folder, file), 'utf8'))

const folders = readdirSync(wishemFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(wishemFolder, entry.name, 'package.json')))
  .map((entry) => entry.name)
  .sort()

describe('the lint rules of Wishem in each package', () => {
  it('finds the packages', () => {
    expect(folders).toContain('core')
    expect(folders).toContain('lint-rules')
  })

  it('each package except lint-rules has the development dependency on lint-rules', () => {
    const missing = folders.filter((folder) => {
      const manifest = readJson(folder, 'package.json') as Manifest
      return manifest.name !== LINT_RULES && manifest.devDependencies?.[LINT_RULES] !== 'workspace:*'
    })
    expect(missing, `no development dependency ${LINT_RULES} (workspace:*) in: ${missing.join(', ')}`).toEqual([])
  })

  it('each package has the config fragment that turns the rules on', () => {
    const missing = folders.filter((folder) => {
      const file = join(wishemFolder, folder, FRAGMENT)
      return !existsSync(file) || !readFileSync(file, 'utf8').includes(`export { default } from '${LINT_RULES}'`)
    })
    expect(missing, `no ${FRAGMENT} that exports the fragment in: ${missing.join(', ')}`).toEqual([])
  })

  it('each package has a turbo.json whose lint task reads the files that lint checks', () => {
    const missing = folders.filter((folder) => {
      if (!existsSync(join(wishemFolder, folder, 'turbo.json'))) {
        return true
      }
      const config = readJson(folder, 'turbo.json') as TurboConfig
      const inputs = config.tasks?.lint?.inputs ?? []
      return !config.extends?.includes('//') || LINT_INPUTS.some((input) => !inputs.includes(input))
    })
    expect(missing, `no turbo.json with the lint inputs in: ${missing.join(', ')}`).toEqual([])
  })
})
