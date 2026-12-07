import { spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import setupTmpGuard, { PID_FILE } from './tmp-guard.js'

// readdir gives the names in descending order, so only an explicit sort gives the ascending order
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    readdirSync: (dir: string) => actual.readdirSync(dir).sort().reverse(),
  }
})

const VARS = ['TMPDIR', 'TEMP', 'TMP', 'VITEST_TMP_STRICT'] as const

/** The folder of the guard under test; fails when `TMPDIR` is not set. */
const guardFolder = (): string => {
  const folder = process.env.TMPDIR
  if (folder === undefined) {
    throw new Error('TMPDIR is not set')
  }
  return folder
}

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
    // each test has its own base folder
    const base = mkdtempSync(path.join(tmpdir(), 'tmp-guard-test-'))
    cleanup.push(base)
    process.env.TMPDIR = base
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
    const folder = guardFolder()
    cleanup.push(folder)

    expect(existsSync(folder)).toBe(true)
    expect(readdirSync(folder)).toEqual([PID_FILE])
    expect(readFileSync(path.join(folder, PID_FILE), 'utf8')).toBe(String(process.pid))
    expect(process.env.TEMP).toBe(folder)
    expect(process.env.TMP).toBe(folder)
    expect(tmpdir()).toBe(folder)
    teardown()
  })

  it('removes the folder at teardown', () => {
    const teardown = setupTmpGuard()
    const folder = guardFolder()
    mkdirSync(path.join(folder, 'leftover', 'deep'), { recursive: true })
    writeFileSync(path.join(folder, 'leftover', 'deep', 'a.txt'), 'a')

    teardown()

    expect(existsSync(folder)).toBe(false)
  })

  it('removes a folder that holds read-only files and folders', () => {
    const teardown = setupTmpGuard()
    const folder = guardFolder()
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
    mkdirSync(path.join(guardFolder(), 'leftover'))

    expect(() => {
      teardown()
    }).not.toThrow()
  })

  it('fails in strict mode with the list of the entries that the run left', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard(undefined, { settleMs: 0 })
    const folder = guardFolder()
    mkdirSync(path.join(folder, 'b-entry'))
    writeFileSync(path.join(folder, 'a-entry'), 'x')

    expect(() => {
      teardown()
    }).toThrow(/a-entry[\s\S]*b-entry/)
    expect(existsSync(folder)).toBe(false)
  })

  it('names the newest file of an entry and its age in the strict error', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard(undefined, { settleMs: 0 })
    const entry = path.join(guardFolder(), 'wishem-owner-ABC123')
    mkdirSync(path.join(entry, 'cache'), { recursive: true })
    writeFileSync(path.join(entry, 'cache', 'late.json'), '{}')

    expect(() => {
      teardown()
    }).toThrow(/wishem-owner-ABC123\n\s+newest: wishem-owner-ABC123\/cache\/late\.json, changed \d+ s ago/)
  })

  it('does not fail in strict mode for an entry that a removal in progress deletes during the wait', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard()
    const entry = path.join(guardFolder(), 'wishem-slow-removal')
    mkdirSync(entry)
    const remover = spawn(
      process.execPath,
      ['-e', `setTimeout(() => require('node:fs').rmSync(${JSON.stringify(entry)}, { recursive: true }), 600)`],
      { stdio: 'ignore', detached: true },
    )
    remover.unref()

    expect(() => {
      teardown()
    }).not.toThrow()
  })

  it('does not report the compile cache of Node.js in strict mode', () => {
    process.env.VITEST_TMP_STRICT = '1'
    const teardown = setupTmpGuard()
    mkdirSync(path.join(guardFolder(), 'node-compile-cache'))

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
    const teardown = setupTmpGuard({ config: { provide: { tmpStrict: true } } }, { settleMs: 0 })
    mkdirSync(path.join(guardFolder(), 'leftover'))

    expect(() => {
      teardown()
    }).toThrow(/leftover/)
  })

  it('gives two guards at the same time different folders', () => {
    const base = guardFolder()
    const teardownOne = setupTmpGuard()
    const one = guardFolder()
    process.env.TMPDIR = base
    const teardownTwo = setupTmpGuard()
    const two = guardFolder()

    expect(two).not.toBe(one)
    teardownOne()
    expect(existsSync(one)).toBe(false)
    expect(existsSync(two)).toBe(true)
    teardownTwo()
  })

  describe('signals', () => {
    const counts = () => [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]

    it('removes the folder and exits with the code of the signal', () => {
      const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
      try {
        const before = counts()
        setupTmpGuard()
        const folder = guardFolder()
        mkdirSync(path.join(folder, 'leftover'))
        process.emit('SIGTERM')

        expect(existsSync(folder)).toBe(false)
        expect(exit).toHaveBeenCalledWith(143)
        expect(counts()).toEqual(before)
      } finally {
        exit.mockRestore()
      }
    })

    it('exits with 130 on SIGINT', () => {
      const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
      try {
        setupTmpGuard()
        process.emit('SIGINT')

        expect(exit).toHaveBeenCalledWith(130)
      } finally {
        exit.mockRestore()
      }
    })

    it('removes its handlers at teardown', () => {
      const before = counts()
      setupTmpGuard()()

      expect(counts()).toEqual(before)
    })
  })

  describe('sweep of old folders', () => {
    const HOUR = 60 * 60 * 1000

    const makeOld = (name: string, pid: number | undefined, ageMs: number) => {
      const folder = path.join(guardFolder(), name)
      mkdirSync(folder)
      if (pid !== undefined) {
        writeFileSync(path.join(folder, PID_FILE), String(pid))
      }
      const when = new Date(Date.now() - ageMs)
      utimesSync(folder, when, when)
      return folder
    }

    const sweep = (alive: number[]) => {
      const teardown = setupTmpGuard(undefined, { isAlive: (pid) => alive.includes(pid) })
      teardown()
    }

    it('removes an old folder whose process does not run', () => {
      const old = makeOld('vitest-run-dead', 4242, 2 * HOUR)
      sweep([])

      expect(existsSync(old)).toBe(false)
    })

    it('keeps an old folder whose process runs', () => {
      const old = makeOld('vitest-run-live', 4242, 2 * HOUR)
      sweep([4242])

      expect(existsSync(old)).toBe(true)
    })

    it('keeps an old folder with no PID file', () => {
      const old = makeOld('vitest-run-nopid', undefined, 2 * HOUR)
      sweep([])

      expect(existsSync(old)).toBe(true)
    })

    it('keeps a folder younger than 1 hour', () => {
      const young = makeOld('vitest-run-young', 4242, HOUR / 2)
      sweep([])

      expect(existsSync(young)).toBe(true)
    })

    it('keeps a folder that does not have the name of a run folder', () => {
      const other = makeOld('other-dir', 4242, 2 * HOUR)
      sweep([])

      expect(existsSync(other)).toBe(true)
    })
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
