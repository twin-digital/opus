// The real command in a child process, with a fake Electron release and a cache in a temporary folder.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { makeRunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import type { RunBuild } from '@thrashplay/wishem-product-build/run/run-build'
import { writeFakeRelease } from '@thrashplay/wishem-windows-export/testing'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openPromise } from 'yauzl'
import { reapWhenParentDies } from '../test-support/reap.ts'

const cli = path.resolve(import.meta.dirname, '..', 'dist', 'cli.js')
const BUILD_MS = 120_000
// An export with the fake release takes about 2 s.
const EXPORT_MS = 60_000
// A refusal ends in less than 1 s.
const QUICK_MS = 15_000
const OUT = path.join('build', 'fixture-windows.zip')

const USAGE = '       wishem export --build <folder> --out <file.zip> [--replace]'

interface Result {
  code: number | null
  stdout: string[]
  stderr: string[]
}

let fixture: RunBuild

beforeAll(async () => {
  fixture = await makeRunBuild({ page: true })
}, BUILD_MS)

afterAll(async () => {
  await fixture.dispose()
})

describe('wishem export (the real command)', () => {
  let root: string
  let releaseFile: string
  let cache: string
  const groups: number[] = []

  const killGroup = (pid: number) => {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The group has ended.
    }
  }

  const run = async (args: string[], limitMs: number, env: Record<string, string> = {}): Promise<Result> => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: root,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        // no `zip`, no `unzip`, and no other program
        PATH: path.join(root, 'no-programs'),
        WISHEM_TEST_ELECTRON_RELEASE: releaseFile,
        WISHEM_ELECTRON_CACHE: cache,
        ...env,
      },
    })
    if (child.pid !== undefined) {
      groups.push(child.pid)
      reapWhenParentDies(child.pid)
    }
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    const code = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        if (child.pid !== undefined) {
          killGroup(child.pid)
        }
        resolve(null)
      }, limitMs)
      child.on('close', (value) => {
        clearTimeout(timer)
        resolve(value)
      })
    })
    const lines = (text: string) => text.split('\n').filter((line) => line !== '')
    return { code, stdout: lines(out), stderr: lines(err) }
  }

  const argsOfFixture = (...more: string[]) => ['export', '--build', fixture.folder, '--out', OUT, ...more]

  const entryNames = async (file: string): Promise<string[]> => {
    const zip = await openPromise(file, { autoClose: false })
    try {
      const names: string[] = []
      for await (const entry of zip.eachEntry()) {
        names.push(entry.fileName)
      }
      return names
    } finally {
      zip.close()
    }
  }

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'wishem-cli-export-'))
    cache = path.join(root, 'cache')
    releaseFile = path.join(root, 'release.json')
    const release = await writeFakeRelease(path.join(root, 'release'))
    await writeFile(releaseFile, JSON.stringify(release))
  })

  afterEach(async () => {
    groups.splice(0).forEach(killGroup)
    await rm(root, { recursive: true, force: true })
  })

  it(
    'writes the zip and prints the lines of the examples',
    async () => {
      const result = await run(argsOfFixture(), EXPORT_MS)

      expect(result.stderr).toEqual([])
      expect(result.stdout).toEqual([
        'wishem: getting Electron 45.7.0',
        'wishem: writing the zip',
        `wishem: Windows export at ${OUT}`,
      ])
      expect(result.code).toBe(0)
      expect(await entryNames(path.join(root, OUT))).toContain('fixture/fixture.exe')
    },
    EXPORT_MS * 1.2,
  )

  it(
    'refuses a second export to the same file, and replaces it with --replace',
    async () => {
      expect((await run(argsOfFixture(), EXPORT_MS)).code).toBe(0)

      const refused = await run(argsOfFixture(), QUICK_MS)

      expect(refused.stderr).toEqual([`wishem: ${OUT} exists; use --replace`])
      expect(refused.stdout).toEqual([])
      expect(refused.code).toBe(1)

      const replaced = await run(argsOfFixture('--replace'), EXPORT_MS)

      expect(replaced.stderr).toEqual([])
      expect(replaced.stdout.at(-1)).toBe(`wishem: Windows export at ${OUT}`)
      expect(replaced.code).toBe(0)
    },
    (2 * EXPORT_MS + QUICK_MS) * 1.2,
  )

  it.each([
    ['no --out', ['export', '--build', 'x'], 'wishem: an export needs --build and --out'],
    ['no --build', ['export', '--out', OUT], 'wishem: an export needs --build and --out'],
    [
      '--godot-views',
      ['export', '--build', 'x', '--out', OUT, '--godot-views', 'y'],
      'wishem: --godot-views is not an option of wishem export',
    ],
  ])(
    'prints the usage and exits 2 with %s',
    async (_case, args, line) => {
      const result = await run(args, QUICK_MS)

      expect(result.stderr[0]).toBe(line)
      expect(result.stderr).toContain(USAGE)
      expect(result.stdout).toEqual([])
      expect(result.code).toBe(2)
    },
    QUICK_MS * 1.2,
  )

  it.each([
    ['an empty value', ['export', '--build', '', '--out', OUT]],
    ['a folder argument', ['export', 'folder', '--build', 'x', '--out', OUT]],
  ])(
    'prints the usage and exits 2 with %s',
    async (_case, args) => {
      const result = await run(args, QUICK_MS)

      expect(result.stderr[0]).toMatch(/^usage: wishem start /)
      expect(result.stderr).toContain(USAGE)
      expect(result.code).toBe(2)
    },
    QUICK_MS * 1.2,
  )

  it(
    'exits 1 with the line of the export for a relative WISHEM_ELECTRON_CACHE',
    async () => {
      const result = await run(argsOfFixture(), QUICK_MS, { WISHEM_ELECTRON_CACHE: 'cache' })

      expect(result.stderr).toEqual(['wishem: WISHEM_ELECTRON_CACHE must be an absolute path'])
      expect(result.stdout).toEqual([])
      expect(result.code).toBe(1)
      expect(await readdir(root)).not.toContain('build')
    },
    QUICK_MS * 1.2,
  )

  it(
    'exits 1 for a folder that is not a build',
    async () => {
      await mkdir(path.join(root, 'empty'))

      const result = await run(['export', '--build', 'empty', '--out', OUT], QUICK_MS)

      expect(result.stderr).toEqual(['wishem: empty is not a product build'])
      expect(result.stdout).toEqual([])
      expect(result.code).toBe(1)
    },
    QUICK_MS * 1.2,
  )

  it(
    'exits 1 with one line for a failure that is not a failure of the export',
    async () => {
      const result = await run(argsOfFixture(), QUICK_MS, {
        WISHEM_TEST_ELECTRON_RELEASE: path.join(root, 'absent.json'),
      })

      expect(result.stderr).toHaveLength(1)
      expect(result.stderr[0]).toMatch(/^wishem: ENOENT: .*absent\.json/)
      expect(result.code).toBe(1)
    },
    QUICK_MS * 1.2,
  )
})
