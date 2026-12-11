// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GUIDE_BASE } from './code-guide.js'

const repoRoot = join(import.meta.dirname, '..', '..', '..', '..', '..')

const isIgnored = (path: string): boolean => {
  const out = execFileSync(
    'pnpm',
    [
      'exec',
      'prettier',
      '--file-info',
      path,
      '--ignore-path',
      join(repoRoot, '.gitignore'),
      '--ignore-path',
      join(repoRoot, '.prettierignore'),
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  )
  return (JSON.parse(out) as { ignored: boolean }).ignored
}

/**
 * The format check of `lint` uses the ignore files of the repository root.
 * A test folder that those files miss can vanish while the check reads it (#1583).
 */
describe('format check ignore rules', () => {
  it('ignores the folder of the code guide', () => {
    expect(isIgnored(join(GUIDE_BASE, 'run-1', 'a.ts'))).toBe(true)
  })
})
