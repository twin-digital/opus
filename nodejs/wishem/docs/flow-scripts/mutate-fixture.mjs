// Helpers of mutate.test.mjs and mutate-safety.test.mjs. Each repository is a temporary git repository with a
// linked worktree, a fake test command, and a fake heavy. A test removes its folder and its processes at the end.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const script = join(import.meta.dirname, 'mutate.mjs')
export const REAL_HEAVY = join(import.meta.dirname, 'heavy.mjs')
const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false']

export const SOURCE = `import { readFileSync } from 'node:fs'
type T = 1 | true
export interface I { a: 1 }
export const f = async (a: number, b?: number): Promise<number> => {
  // 5 > 3 comment
  if (a > 3) return 1
  if (a === 2 && b !== undefined) {
    throw new Error('x')
  }
  console.log('hello', 5)
  await g(a, b)
  const t = a ?? 7
  try {
    g(1, 2)
  } catch (error) {
    cleanup()
  } finally {
    done()
  }
  return t + (flag ? 1 : 0)
}
const flag = true
const code = 'ENOENT'
`

// A fake test command. It reads `src/a.ts` of its working folder. `SLEEP_ON` names the text of the mutation.
// SPAWN makes a child of the mutated run: orphan, inherit (holds the output), reaper (a child and its reaper), abort.
const FAKE_TEST = `import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const text = readFileSync('src/a.ts', 'utf8')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const env = process.env
const mutated = Boolean(env.SLEEP_ON) && text.includes(env.SLEEP_ON)
if (mutated && env.PID_FILE) writeFileSync(env.PID_FILE, String(process.pid))
if (env.ARGS_LOG) appendFileSync(env.ARGS_LOG, process.argv.slice(2).join(' ') + '\\n')
if (env.SLEEP_ALL) await wait(Number(env.SLEEP_ALL))
if (mutated && env.SPAWN === 'abort') process.abort()
if (mutated && env.SPAWN) {
  const idle = 'setInterval(() => {}, 1000)'
  const child = spawn(process.execPath, ['-e', idle], {
    cwd: '/',
    detached: true,
    env: {},
    stdio: env.SPAWN === 'inherit' ? 'inherit' : 'ignore',
  })
  const pids = [child.pid]
  if (env.SPAWN === 'reaper') {
    const code = 'const [p, c] = process.argv.slice(1).map(Number); setInterval(() => { try { process.kill(p, 0) } catch { try { process.kill(c, "SIGKILL") } catch {} process.exit(0) } }, 200)'
    const reaper = spawn(process.execPath, ['-e', code, String(process.pid), String(child.pid)], { detached: true, stdio: 'ignore' })
    pids.push(reaper.pid)
  }
  writeFileSync(env.CHILD_FILE, pids.join(' '))
  if (env.SPAWN === 'leave') {
    await wait(1500)
    process.exit(0)
  }
  if (env.IGNORE_TERM) process.on('SIGTERM', () => {})
  await wait(Number(env.SLEEP_MS ?? 60000))
}
if (mutated) await wait(Number(env.SLEEP_MS ?? 5000))
// Writes a vitest JSON report and ends. KIND: assertion (default), timeout, hook, unhandled, none, zero.
const finish = (name, kind = env.KIND ?? 'assertion') => {
  const file = join(process.cwd(), 'src/a.test.ts')
  const test = { fullName: name, status: 'failed', failureMessages: [kind === 'timeout' ? 'Error: STACK_TRACE_ERROR' : 'AssertionError'] }
  const body = {
    zero: { ran: 0, failed: 0, files: [{ name: file, status: 'passed', assertionResults: [] }] },
    hook: { ran: 0, failed: 0, files: [{ name: file, status: 'failed', assertionResults: [{ fullName: name, status: 'skipped' }] }] },
    unhandled: { ran: 1, failed: 0, files: [{ name: file, status: 'passed', assertionResults: [{ fullName: name, status: 'passed' }] }] },
  }[kind] ?? { ran: 1, failed: 1, files: [{ name: file, status: 'failed', assertionResults: [test] }] }
  if (kind !== 'none')
    writeFileSync(env.MUTATE_REPORT, JSON.stringify({ numPassedTests: body.ran - body.failed, numFailedTests: body.failed, testResults: body.files }))
  process.exit(kind === 'zero' ? 0 : Number(env.EXIT ?? 1))
}
if (env.KIND && (!env.KIND_ON || text.includes(env.KIND_ON))) finish('suite always fails')
if (env.FAIL_ALL) finish('suite always fails')
if (env.FLAKE_FILE) {
  const count = existsSync(env.FLAKE_FILE) ? Number(readFileSync(env.FLAKE_FILE, 'utf8')) : 0
  writeFileSync(env.FLAKE_FILE, String(count + 1))
  if (count >= 1) {
    finish('suite flaky')
  }
}
if (env.MUTANT_FAIL && text.includes(env.MUTANT_FAIL)) {
  finish('suite checks the value')
}
writeFileSync(env.MUTATE_REPORT, JSON.stringify({ numPassedTests: 1, numFailedTests: 0, testResults: [{ name: join(process.cwd(), 'src/a.test.ts'), status: 'passed', assertionResults: [{ fullName: 'ok', status: 'passed' }] }] }))
console.log('ok')
`

const FAKE_HEAVY = `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const busy = process.env.FAKE_BUSY_FILE
if (process.env.HEAVY_LOG) appendFileSync(process.env.HEAVY_LOG, process.argv.slice(2).join(' ') + '\\n')
if (process.env.FAKE_HEAVY_DRY) process.exit(0)
if (busy) {
  const left = Number(readFileSync(busy, 'utf8'))
  if (left > 0) {
    writeFileSync(busy, String(left - 1))
    console.error('heavy: each slot is busy. Run the same command again.')
    process.exit(75)
  }
}
const [command, ...rest] = process.argv.slice(2)
const result = spawnSync(command, rest, { stdio: 'inherit' })
process.exit(result.status ?? 1)
`

export const git = (cwd, ...args) => spawnSync('git', [...GIT, ...args], { cwd, encoding: 'utf8' })

export const isAlive = (pid) => {
  try {
    return !readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z ')
  } catch {
    return false
  }
}

/** Makes a repository with a package, a linked worktree, and the fake commands. Removes all of it after the test. */
export const makeRepo = (t, sources = { 'pkg/src/a.ts': SOURCE }) => {
  const base = mkdtempSync(join(tmpdir(), 'mutate-test-'))
  const main = join(base, 'main')
  mkdirSync(main)
  git(main, 'init', '-q', '-b', 'main')
  writeFileSync(join(main, '.gitignore'), '.superpowers/\n')
  for (const pkg of new Set(Object.keys(sources).map((name) => name.split('/')[0]))) {
    mkdirSync(join(main, pkg), { recursive: true })
    writeFileSync(join(main, pkg, 'package.json'), `{"name":"@t/${pkg}"}\n`)
  }
  for (const [name, text] of Object.entries(sources)) {
    mkdirSync(join(main, name, '..'), { recursive: true })
    writeFileSync(join(main, name), text)
  }
  git(main, 'add', '-A')
  git(main, 'commit', '-q', '-m', 'init')
  const wt = join(base, 'wt')
  git(main, 'worktree', 'add', '-q', '-b', 'feat', wt)
  const tools = join(base, 'tools')
  mkdirSync(tools)
  writeFileSync(join(tools, 'fake-test.mjs'), FAKE_TEST)
  writeFileSync(join(tools, 'fake-heavy.mjs'), FAKE_HEAVY)
  for (const name of ['state', 'locks']) mkdirSync(join(base, name))
  const repo = { base, main, wt, tools, stateDir: join(base, 'state'), ready: false }
  t.after(() => {
    const file = join(base, 'children')
    if (existsSync(file))
      for (const pid of readFileSync(file, 'utf8').split(' ').map(Number))
        if (pid > 1 && isAlive(pid)) process.kill(pid, 'SIGKILL')
    rmSync(base, { recursive: true, force: true })
  })
  return repo
}

export const envOf = (repo, extra = {}) => ({
  ...process.env,
  MUTATE_HEAVY: join(repo.tools, 'fake-heavy.mjs'),
  MUTATE_SLOT_WAIT_MS: '0',
  MUTATE_COMMAND: fakeCommand(repo),
  MUTATE_INSTALL: 'true',
  MUTATE_BUILD: 'true',
  WISHEM_STATE_DIR: repo.stateDir,
  WISHEM_LOCK_DIR: join(repo.base, 'locks'),
  CHILD_FILE: join(repo.base, 'children'),
  ...extra,
})

export const mutate = (repo, args, { cwd = repo.wt, env = {} } = {}) => {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: envOf(repo, env) })
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

/** Starts a call without waiting for it. Resolves with {child, exited}. */
export const startMutate = (repo, args, env = {}) => {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: repo.wt,
    env: envOf(repo, env),
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  child.stdout.on('data', (chunk) => (out += chunk))
  child.stderr.on('data', (chunk) => (out += chunk))
  const exited = new Promise((resolve) => child.on('close', (status) => resolve({ status, out })))
  return { child, exited }
}

export const readState = (repo, name = '@t_pkg') =>
  JSON.parse(readFileSync(join(repo.wt, '.superpowers/mutate', name, 'state.json'), 'utf8'))
export const resultsOf = (repo, name) => readState(repo, name).results
export const sandboxFile = (repo, rel = 'pkg/src/a.ts', name = '@t_pkg') =>
  join(repo.wt, '.superpowers/mutate', name, 'tree', rel)

export const listLines = (repo, name = '@t_pkg') =>
  readFileSync(join(repo.wt, '.superpowers/mutate', name, 'list.txt'), 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const [id, place, kind, change] = line.split('\t')
      return { id, place, kind, change }
    })

export const fakeCommand = (repo) => `${process.execPath} ${join(repo.tools, 'fake-test.mjs')}`

/** Makes the sandbox once. */
export const prepare = (repo) => {
  if (repo.ready) return
  const result = mutate(repo, ['setup', 'pkg'])
  if (result.status !== 0) throw new Error(`setup fails: ${result.out}`)
  repo.ready = true
}

export const idOf = (repo, kind, text) => {
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const found = listLines(repo).find((l) => l.kind === kind && l.change.includes(text))
  if (found === undefined) throw new Error(`no mutation ${kind} ${text}`)
  return found.id
}

export const runArgs = (_repo, args) => ['run', 'pkg', 'src/a.ts', ...args]

export const run = (repo, args, options) => {
  prepare(repo)
  return mutate(repo, runArgs(repo, args), options)
}

export const waitFor = async (condition, what, tries = 150) => {
  for (let index = 0; index < tries; index++) {
    if (condition()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`timeout: ${what}`)
}

/** Starts a run whose test hangs on the mutation of `flag`. Resolves when the test process runs the mutation. */
export const startHanging = async (repo, env = {}) => {
  prepare(repo)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const pidFile = join(repo.base, 'test.pid')
  const call = startMutate(repo, runArgs(repo, ['--only', id, '--timeout', '30']), {
    SLEEP_ON: 'const flag = false',
    SLEEP_MS: '60000',
    PID_FILE: pidFile,
    ...env,
  })
  await waitFor(() => existsSync(pidFile), 'test process')
  return { ...call, pid: () => Number(readFileSync(pidFile, 'utf8')), id }
}
