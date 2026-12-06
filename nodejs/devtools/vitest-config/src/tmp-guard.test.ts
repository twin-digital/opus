import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import setupTmpGuard from './tmp-guard.js'

const VARS = ['TMPDIR', 'TEMP', 'TMP', 'VITEST_TMP_STRICT'] as const

describe('tmp guard', () => {
  const saved: Record<string, string | undefined> = {}
  const cleanup: string[] = []

  let savedExitCode: typeof process.exitCode

  beforeEach(() => {
    savedExitCode = process.exitCode
    for (const name of VARS) {
      saved[name] = process.env[name]
    }
    delete process.env.VITEST_TMP_STRICT
  })

  afterEach(() => {
    process.exitCode = savedExitCode
    for (const name of VARS) {
      if (saved[name] === undefined) {
        Reflect.deleteProperty(process.env, name)
      } else {
        process.env[name] = saved[name]
      }
    }
    for (const dir of cleanup.splice(0)) {
      rmSync(dir, { force: true, recursive: true })
    }
  })

  it('points TMPDIR, TEMP and TMP at a fresh empty folder', () => {
    const teardown = setupTmpGuard()
    const folder = process.env.TMPDIR ?? ''
    cleanup.push(folder)

    expect(existsSync(folder)).toBe(true)
    expect(readdirSync(folder)).toEqual([])
    expect(process.env.TEMP).toBe(folder)
    expect(process.env.TMP).toBe(folder)
    expect(tmpdir()).toBe(folder)
    teardown()
  })

  it('removes the folder at teardown', () => {
    const teardown = setupTmpGuard()
    const folder = process.env.TMPDIR ?? ''
    mkdirSync(path.join(folder, 'leftover', 'deep'), { recursive: true })
    writeFileSync(path.join(folder, 'leftover', 'deep', 'a.txt'), 'a')

    teardown()

    expect(existsSync(folder)).toBe(false)
  })

  it('removes a folder that holds read-only files and folders', () => {
    const teardown = setupTmpGuard()
    const folder = process.env.TMPDIR ?? ''
    const inner = path.join(folder, 'product', 'definitions')
    mkdirSync(inner, { recursive: true })
    const file = path.join(inner, 'a.json')
    writeFileSync(file, '{}')
    chmodSync(file, 0o444)
    chmodSync(inner, 0o555)

    teardown()

    expect(existsSync(folder)).toBe(false)
  })

  it('does not fail in the default mode when the run leaves entries', () => {
    const teardown = setupTmpGuard()
    mkdirSync(path.join(process.env.TMPDIR ?? '', 'leftover'))

    expect(() => {
      teardown()
    }).not.toThrow()
  })

  it('fails in strict mode with the list of the entries that the run left', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard()
    const folder = process.env.TMPDIR ?? ''
    mkdirSync(path.join(folder, 'wishem-one-abc'))
    writeFileSync(path.join(folder, 'two.txt'), 'x')

    expect(() => {
      teardown()
    }).toThrow(/two\.txt[\s\S]*wishem-one-abc/)
    expect(existsSync(folder)).toBe(false)
  })

  it('does not report the compile cache of Node.js in strict mode', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard()
    mkdirSync(path.join(process.env.TMPDIR ?? '', 'node-compile-cache'))

    expect(() => {
      teardown()
    }).not.toThrow()
  })

  it('passes in strict mode when the folder is empty', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard()

    expect(() => {
      teardown()
    }).not.toThrow()
  })

  it('reads the strict mode from the provided project value', () => {
    const teardown = setupTmpGuard({ config: { provide: { tmpStrict: true } } })
    mkdirSync(path.join(process.env.TMPDIR ?? '', 'leftover'))

    expect(() => {
      teardown()
    }).toThrow(/leftover/)
  })

  describe('in a vitest run', () => {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'leak')
    const vitestCli = path.join(path.dirname(fileURLToPath(import.meta.resolve('vitest/package.json'))), 'vitest.mjs')

    const run = (strict: boolean, config = 'vitest.config.ts') => {
      const scratch = mkdtempSync(path.join(tmpdir(), 'tmp-guard-run-'))
      cleanup.push(scratch)
      const env: Record<string, string | undefined> = {
        ...process.env,
        LEAK_FILE: path.join(scratch, 'where.txt'),
        TMPDIR: scratch,
        VITEST_TMP_STRICT: strict ? '1' : undefined,
      }
      const result = spawnSync(
        process.execPath,
        ['--conditions=source', vitestCli, 'run', '--root', root, '--config', config],
        {
          encoding: 'utf8',
          env,
        },
      )
      return { ...result, scratch }
    }

    it('gives the workers a guard folder inside TMPDIR and removes it', () => {
      const result = run(false)
      const leaked = readFileSync(path.join(result.scratch, 'where.txt'), 'utf8')

      expect(result.status).toBe(0)
      expect(path.dirname(leaked).startsWith(result.scratch + path.sep)).toBe(true)
      expect(readdirSync(result.scratch)).toEqual(['where.txt'])
    }, 60_000)

    it('fails the run in strict mode and lists the leftover', () => {
      const result = run(true)

      expect(result.status).not.toBe(0)
      expect(result.stdout + result.stderr).toContain('leaked-by-fixture')
      expect(readdirSync(result.scratch)).toEqual(['where.txt'])
    }, 60_000)

    it('fails the run when the project config provides tmpStrict', () => {
      const result = run(false, 'vitest.strict.config.ts')

      expect(result.status).not.toBe(0)
      expect(result.stdout + result.stderr).toContain('leaked-by-fixture')
    }, 60_000)
  })
})
