// Helpers of the tests of `wishem test`: the built command in a child process, and copies of a project in a temporary folder.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { reapWhenParentDies } from './reap.ts'

const packageRoot = path.resolve(import.meta.dirname, '..')
const wishemRoot = path.resolve(packageRoot, '..')
export const CLI = path.join(packageRoot, 'dist', 'cli.js')

export const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
export const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
export const HERO_BODY = 'c_bb2f95ae-c8c9-4a9d-89d2-5dd6cca0ce77'
export const HERO_SWORD = 'c_e3d31698-b8ea-4c95-89fc-c4f5e320bfc6'
export const HERO_BEACON = 'c_4e800f8a-5f48-4d1b-8597-08721d947d56'
export const CREATURE_BODY = 'c_8f0f2a51-3b7e-4b6a-9a1d-6f0c2d7e5b18'
export const X_FIELD = 'fld_cd8d12b4-40f4-4608-a4b0-bf554146819e'
export const DEFEATED_FIELD = 'fld_ad0db88a-aba3-446c-b100-193f4cd7aaf0'
export const MOOD_FIELD = 'fld_4d24387b-1a01-4f83-83c2-07e930327be8'

export const USAGE = [
  'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
  '       wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>] [--replace]',
  '       wishem export --build <folder> --out <file.zip> [--replace]',
  '       wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]',
]

export interface Result {
  code: number | null
  stdout: string[]
  stderr: string[]
}

/**
 * The folders of a copy of a project: `model`, `scripts`, and `tests` (not made until a test writes a file).
 */
export interface Project {
  root: string
  model: string
  scripts: string
  tests: string
}

const groups: number[] = []
const roots: string[] = []

const killGroup = (pid: number | undefined) => {
  if (pid === undefined) {
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}

/**
 * Copies the model and the scripts of the sample product (`sample-product`) or of the fight (`agent/fixtures/play-test`).
 */
export const copyProject = async (source: 'sample-product' | 'agent/fixtures/play-test'): Promise<Project> => {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'wishem-cli-test-')))
  roots.push(root)
  const from = path.join(
    wishemRoot,
    ...(source === 'sample-product' ? ['sample-product'] : ['agent', 'fixtures', 'play-test']),
  )
  await cp(path.join(from, 'model'), path.join(root, 'model'), { recursive: true })
  await cp(path.join(from, 'scripts'), path.join(root, 'scripts'), { recursive: true })
  return { root, model: path.join(root, 'model'), scripts: path.join(root, 'scripts'), tests: path.join(root, 'tests') }
}

/**
 * Writes a kept play-test file (an object, or text) in the tests folder of the project.
 */
export const keep = async (project: Project, name: string, content: unknown): Promise<void> => {
  await mkdir(project.tests, { recursive: true })
  const text = typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`
  await writeFile(path.join(project.tests, `${name}.playtest.json`), text)
}

export const countTest = (value: number, ticks = 3) => ({
  rule: `${String(ticks)} ticks make the count ${String(value)}`,
  steps: [{ advance: { ticks } }],
  expect: [{ step: 1, component: COUNTER, field: COUNT_FIELD, value }],
})

export const baseArgs = (project: Project, extra: string[] = []) => [
  'test',
  '--product',
  project.model,
  '--product-scripts',
  project.scripts,
  ...extra,
]

/**
 * The sha256 of each file under `folder` (and the kind of each folder), by relative path.
 */
export const snapshot = async (folder: string): Promise<Record<string, string>> => {
  const result: Record<string, string> = {}
  const walk = async (current: string) => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name)
      const relative = path.relative(folder, file)
      if (entry.isDirectory()) {
        result[relative] = 'folder'
        await walk(file)
      } else if ((await lstat(file)).isFile()) {
        result[relative] = createHash('sha256')
          .update(await readFile(file))
          .digest('hex')
      }
    }
  }
  await walk(folder)
  return result
}

const lines = (text: string) => text.split('\n').filter((line) => line !== '')

export interface Running {
  child: ReturnType<typeof spawn>
  stdout: () => string[]
  stderr: () => string[]
  exit: Promise<number | null>
}

/**
 * Starts the built command in its own process group. `cleanup` kills the group.
 */
export const start = (args: string[], env: Record<string, string> = {}): Running => {
  const child = spawn(process.execPath, [CLI, ...args], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  if (child.pid !== undefined) {
    groups.push(child.pid)
    reapWhenParentDies(child.pid)
  }
  let out = ''
  let err = ''
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
  const exit = new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })
  return { child, stdout: () => lines(out), stderr: () => lines(err), exit }
}

/**
 * Runs the command to its end, or kills it after `limitMs` (the code is then `null`).
 */
export const run = async (args: string[], limitMs: number, env: Record<string, string> = {}): Promise<Result> => {
  const running = start(args, env)
  const timer = setTimeout(() => {
    killGroup(running.child.pid)
  }, limitMs)
  const code = await running.exit
  clearTimeout(timer)
  return { code, stdout: running.stdout(), stderr: running.stderr() }
}

/**
 * Kills each process group of the commands that the test started, and removes each copy.
 */
export const cleanup = async (): Promise<void> => {
  groups.splice(0).forEach(killGroup)
  for (const root of roots.splice(0)) {
    await rm(root, { recursive: true, force: true })
  }
}
