import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { newProject } from './new-project.js'
import { nodeVersionProblem } from './node-version.js'
import { USAGE } from './usage.js'

const BIN = join(import.meta.dirname, '..', '..', 'bin', 'wishem.js')
const SAMPLE = join(import.meta.dirname, '..', '..', '..', 'sample-product')
const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'

/**
 * Measured: `wishem test` with one kept play-test takes 0.6 s. Each limit is far above 3 times that, and below the test timeout.
 */
const RUN_MS = 30_000
const TEST_MS = 90_000

interface Result {
  code: number | null
  stdout: string[]
  stderr: string[]
}

const folders: string[] = []
const groups: number[] = []

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}

afterEach(async () => {
  groups.splice(0).forEach(killGroup)
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const temp = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wishem-launcher-test-'))
  folders.push(folder)
  return folder
}

const lines = (text: string) => text.split('\n').filter((line) => line !== '')

/**
 * Runs `wishem` in its own process group. The run is killed at the limit.
 */
const wishem = (args: string[], cwd: string): Promise<Result> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    if (child.pid !== undefined) {
      groups.push(child.pid)
    }
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
    const timer = setTimeout(() => {
      if (child.pid !== undefined) {
        killGroup(child.pid)
      }
    }, RUN_MS)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout: lines(out), stderr: lines(err) })
    })
  })

describe.skipIf(nodeVersionProblem(process.versions.node) !== undefined)('wishem test as a process', () => {
  it(
    'ends with exit code 0 in a new project that has no kept play-test',
    async () => {
      const root = join(await temp(), 'game')
      await newProject(root)
      const result = await wishem(['test'], root)
      expect(result.stderr).toEqual([])
      expect(result.stdout).toEqual([`wishem: no kept play-test in ${join(root, 'product', 'tests')}`])
      expect(result.code).toBe(0)
    },
    TEST_MS,
  )

  it(
    'runs the kept play-test of the project in the current folder and ends with exit code 0',
    async () => {
      const root = join(await temp(), 'game')
      await newProject(root)
      await cp(join(SAMPLE, 'model'), join(root, 'product', 'model'), { recursive: true })
      await cp(join(SAMPLE, 'scripts'), join(root, 'product', 'scripts'), { recursive: true })
      await mkdir(join(root, 'product', 'tests'), { recursive: true })
      await writeFile(
        join(root, 'product', 'tests', 'count-adds-three.playtest.json'),
        JSON.stringify({
          rule: 'Three ticks make the count 3.',
          steps: [{ advance: { ticks: 3 } }],
          expect: [{ step: 1, component: COUNTER, field: COUNT_FIELD, value: 3 }],
        }),
      )
      const result = await wishem(['test'], root)
      expect(result.stderr).toEqual([])
      expect(result.stdout).toEqual([
        `wishem: 1 kept play-test in ${join(root, 'product', 'tests')}`,
        'pass count-adds-three',
        'wishem: 1 passed, 0 failed',
      ])
      expect(result.code).toBe(0)
    },
    TEST_MS,
  )

  it(
    'takes the folder of the project as an argument',
    async () => {
      const root = join(await temp(), 'game')
      await newProject(root)
      const result = await wishem(['test', root], await temp())
      expect(result.code).toBe(0)
      expect(result.stdout).toEqual([`wishem: no kept play-test in ${join(root, 'product', 'tests')}`])
    },
    TEST_MS,
  )

  it(
    'prints the error of the other subcommands and ends with exit code 1 in a folder that is not a project',
    async () => {
      const folder = await temp()
      const result = await wishem(['test'], folder)
      expect(result.code).toBe(1)
      expect(result.stdout).toEqual([])
      expect(result.stderr).toEqual([
        `wishem: ${await realpath(folder)} is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>`,
      ])
    },
    TEST_MS,
  )

  it(
    'prints the usage and ends with exit code 2 for a second folder',
    async () => {
      const result = await wishem(['test', 'a', 'b'], await temp())
      expect(result.code).toBe(2)
      expect(result.stderr.join('\n')).toContain(USAGE)
    },
    TEST_MS,
  )
})
