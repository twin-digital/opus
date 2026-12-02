// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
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

  const runMain = (dir: string) =>
    spawnSync(process.execPath, ['--import', REGISTER, join(dir, 'main.ts')], { encoding: 'utf8' })

  it('maps a .js import of a parent folder to the .ts source file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-register-'))
    mkdirSync(join(dir, 'sub'))
    writeFileSync(join(dir, 'dep.ts'), 'export const value: number = 7\n')
    writeFileSync(join(dir, 'sub', 'up.ts'), "import { value } from '../dep.js'\nconsole.log(value)\n")
    const result = spawnSync(process.execPath, ['--import', REGISTER, join(dir, 'sub', 'up.ts')], { encoding: 'utf8' })
    expect(result.stdout.trim()).toBe('7')
  })

  it('keeps the error for a bare specifier that ends in .js', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-register-'))
    writeFileSync(join(dir, 'main.ts'), "import 'nopkg.js'\n")
    const result = runMain(dir)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('nopkg.js')
    expect(result.stderr).not.toContain('nopkg.ts')
  })

  it('keeps an error that is not a missing module', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-register-'))
    mkdirSync(join(dir, 'dep.js'))
    writeFileSync(join(dir, 'dep.ts'), 'export const value = 1\n')
    writeFileSync(join(dir, 'main.ts'), "import './dep.js'\n")
    const result = runMain(dir)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('ERR_UNSUPPORTED_DIR_IMPORT')
  })
})
