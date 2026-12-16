import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { architectureFolder } from './index.js'

const wishemFolder = join(architectureFolder, '..', '..')
const LAUNCHER = '@thrashplay/wishem'
const DOCS_CHECK = '@thrashplay/wishem-docs-check'
const LINT_RULES = '@thrashplay/wishem-lint-rules'
const BENCH = '@thrashplay/wishem-bench'
const ART_JUDGE = '@thrashplay/wishem-art-judge'
const TRIAL_GAME = '@thrashplay/wishem-trial-game'
const DESIGNER_DRIVER = '@thrashplay/wishem-designer-driver'
const CHANGE_CHECK = '@thrashplay/wishem-change-check'
const IMAGE_TRIAL = '@thrashplay/wishem-image-trial'
const TOOLS = [DOCS_CHECK, LINT_RULES, BENCH, ART_JUDGE, TRIAL_GAME, DESIGNER_DRIVER, CHANGE_CHECK, IMAGE_TRIAL]

interface Manifest {
  name: string
  dependencies?: Record<string, string>
}

const readManifest = (folder: string) =>
  JSON.parse(readFileSync(join(wishemFolder, folder, 'package.json'), 'utf8')) as Manifest

const manifests = readdirSync(wishemFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) => {
    try {
      return [readManifest(entry.name)]
    } catch {
      return []
    }
  })

const launcher = manifests.find((manifest) => manifest.name === LAUNCHER)
const dependencies = launcher?.dependencies ?? {}

describe('the dependencies of @thrashplay/wishem', () => {
  it('@thrashplay/wishem depends on each Wishem package except docs-check, lint-rules, bench, art-judge, trial-game, designer-driver, change-check, and image-trial', () => {
    expect(launcher, `${LAUNCHER} has no package.json`).toBeDefined()
    const missing = manifests
      .map((manifest) => manifest.name)
      .filter((name) => name !== LAUNCHER && !TOOLS.includes(name) && !(name in dependencies))
      .sort()
    expect(missing, `${LAUNCHER} does not depend on: ${missing.join(', ')}`).toEqual([])
  })

  it('each entry has the range workspace:*', () => {
    const wrong = Object.entries(dependencies)
      .filter(([name]) => name.startsWith('@thrashplay/wishem'))
      .filter(([, range]) => range !== 'workspace:*')
      .map(([name, range]) => `${name} (${range})`)
    expect(wrong, `the range is not workspace:*: ${wrong.join(', ')}`).toEqual([])
  })

  it('the dependencies do not name docs-check, lint-rules, bench, art-judge, trial-game, designer-driver, change-check, or image-trial', () => {
    expect(Object.keys(dependencies)).not.toContain(DOCS_CHECK)
    expect(Object.keys(dependencies)).not.toContain(LINT_RULES)
    expect(Object.keys(dependencies)).not.toContain(BENCH)
    expect(Object.keys(dependencies)).not.toContain(ART_JUDGE)
    expect(Object.keys(dependencies)).not.toContain(TRIAL_GAME)
    expect(Object.keys(dependencies)).not.toContain(DESIGNER_DRIVER)
    expect(Object.keys(dependencies)).not.toContain(CHANGE_CHECK)
    expect(Object.keys(dependencies)).not.toContain(IMAGE_TRIAL)
  })
})
