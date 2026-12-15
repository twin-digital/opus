// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const HOOK = new URL('./version-hook.ts', import.meta.url).href

describe('the load of a typed file by the version hook', () => {
  let folder = ''

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('loads a typed file under node_modules with no warning', { timeout: 30_000 }, () => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-hook-'))
    const stages = join(folder, 'node_modules', 'stages')
    mkdirSync(stages, { recursive: true })
    writeFileSync(join(stages, 'Pick.ts'), 'export const size: number = 32\n')
    const address = `${pathToFileURL(join(stages, 'Pick.ts')).href}?load=1`
    const code = [
      `const { registerVersionHook } = await import(${JSON.stringify(HOOK)})`,
      'registerVersionHook()',
      `console.log((await import(${JSON.stringify(address)})).size)`,
      "process.emitWarning('a later warning')",
    ].join('\n')

    const child = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      encoding: 'utf8',
      env: {},
      timeout: 15_000,
    })

    expect(child.stdout).toBe('32\n')
    expect(child.stderr).toContain('a later warning')
    expect(child.stderr).not.toContain('stripTypeScriptTypes')
  })
})
