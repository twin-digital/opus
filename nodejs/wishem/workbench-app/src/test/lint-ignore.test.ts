// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const repoRoot = join(import.meta.dirname, '..', '..', '..', '..', '..')

/**
 * The format check of `lint` uses the ignore files of the repository root.
 * A test folder that those files miss can vanish while the check reads it (#1583).
 */
describe('format check ignore rules', () => {
  const rootIgnore = readFileSync(join(repoRoot, '.gitignore'), 'utf8')

  it('ignores the folder of the code guide', () => {
    expect(rootIgnore).toContain('nodejs/wishem/workbench-app/.e2e-code-guide/')
  })

  it('ignores the folders of the view package test', () => {
    expect(rootIgnore).toContain('nodejs/wishem/workbench-app/.e2e-view-packages-*/')
  })
})
