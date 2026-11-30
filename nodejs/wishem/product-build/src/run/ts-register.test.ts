// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const REGISTER = join(import.meta.dirname, 'ts-register.ts')

describe('ts-register', () => {
  it('maps a relative .js import to the .ts source file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-register-'))
    writeFileSync(join(dir, 'dep.ts'), 'export const value: number = 42\n')
    writeFileSync(join(dir, 'main.ts'), "import { value } from './dep.js'\nconsole.log(value)\n")
    const result = spawnSync(process.execPath, ['--import', REGISTER, join(dir, 'main.ts')], { encoding: 'utf8' })
    expect(result.stderr).not.toContain('Error')
    expect(result.stdout.trim()).toBe('42')
  })

  it('keeps the error for a missing file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-register-'))
    writeFileSync(join(dir, 'main.ts'), "import './missing.js'\n")
    const result = spawnSync(process.execPath, ['--import', REGISTER, join(dir, 'main.ts')], { encoding: 'utf8' })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('missing')
  })
})
