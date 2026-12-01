// Usage: node --test mutate.test.mjs
// Each test uses a temporary git repository with a linked worktree and a fake test command.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'mutate.mjs')
const GIT = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false']

const SOURCE = `import { readFileSync } from 'node:fs'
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

// A fake test command: fails with `FAIL <name>` when the file has the text in MUTANT_FAIL.
const FAKE_TEST = `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
const text = readFileSync('src/a.ts', 'utf8')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const env = process.env
if (env.PID_FILE) writeFileSync(env.PID_FILE, String(process.pid))
if (env.ARGS_LOG) appendFileSync(env.ARGS_LOG, process.argv.slice(2).join(' ') + '\\n')
if (env.SLEEP_ALL) await wait(Number(env.SLEEP_ALL))
if (env.SLEEP_ON && text.includes(env.SLEEP_ON)) await wait(Number(env.SLEEP_MS ?? 5000))
if (env.FAIL_ALL) {
  console.log('FAIL src/a.test.ts > suite > always fails')
  process.exit(1)
}
if (env.FLAKE_FILE) {
  const count = existsSync(env.FLAKE_FILE) ? Number(readFileSync(env.FLAKE_FILE, 'utf8')) : 0
  writeFileSync(env.FLAKE_FILE, String(count + 1))
  if (count % 2 === 0) {
    console.log('FAIL src/a.test.ts > suite > flaky')
    process.exit(1)
  }
}
if (env.MUTANT_FAIL && text.includes(env.MUTANT_FAIL)) {
  console.log('FAIL src/a.test.ts > suite > checks the value')
  process.exit(1)
}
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
    process.exit(75)
  }
}
const [command, ...rest] = process.argv.slice(2)
const result = spawnSync(command, rest, { stdio: 'inherit' })
process.exit(result.status ?? 1)
`

const git = (cwd, ...args) => spawnSync('git', [...GIT, ...args], { cwd, encoding: 'utf8' })

/** Makes a repository with a package, a linked worktree, and the fake commands. */
const makeRepo = (sources = { 'pkg/src/a.ts': SOURCE }) => {
  const base = mkdtempSync(join(tmpdir(), 'mutate-test-'))
  const main = join(base, 'main')
  mkdirSync(main)
  git(main, 'init', '-q', '-b', 'main')
  writeFileSync(join(main, '.gitignore'), '.superpowers/\n')
  mkdirSync(join(main, 'pkg/src'), { recursive: true })
  writeFileSync(join(main, 'pkg/package.json'), '{"name":"@t/pkg"}\n')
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
  const stateDir = join(base, 'state')
  mkdirSync(stateDir)
  return { base, main, wt, tools, stateDir }
}

const envOf = (repo, extra = {}) => ({
  ...process.env,
  MUTATE_HEAVY: join(repo.tools, 'fake-heavy.mjs'),
  WISHEM_STATE_DIR: repo.stateDir,
  ...extra,
})

const mutate = (repo, args, { cwd = repo.wt, env = {} } = {}) => {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: envOf(repo, env) })
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

const listLines = (repo, name = '@t_pkg') =>
  readFileSync(join(repo.wt, '.superpowers/mutate', `${name}.list.txt`), 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const [id, place, kind, change] = line.split('\t')
      return { id, place, kind, change }
    })

test('list refuses to run in the main checkout', () => {
  const repo = makeRepo()
  const result = mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'], { cwd: repo.main })
  assert.equal(result.status, 2)
  assert.match(result.out, /linked worktree/)
})

test('list refuses a tree that is not clean', () => {
  const repo = makeRepo()
  writeFileSync(join(repo.wt, 'pkg/src/a.ts'), `${SOURCE}// edit\n`)
  const result = mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  assert.equal(result.status, 2)
  assert.match(result.out, /not clean/)
})

test('list gives a usage error for a bad call', () => {
  const repo = makeRepo({ 'pkg/src/a.ts': SOURCE, 'pkg/src/a.test.ts': 'x', 'other/b.ts': 'x' })
  assert.equal(mutate(repo, ['list']).status, 2)
  assert.equal(mutate(repo, ['list', 'pkg']).status, 2)
  assert.equal(mutate(repo, ['list', 'pkg', 'pkg/src/a.ts', '--nope']).status, 2)
  assert.match(mutate(repo, ['list', 'pkg', 'pkg/src/missing.ts']).out, /does not exist/)
  assert.match(mutate(repo, ['list', 'pkg', 'pkg/src/a.test.ts']).out, /test file/)
  assert.match(mutate(repo, ['list', 'pkg', 'other/b.ts']).out, /not in the package/)
  assert.equal(mutate(repo, ['bogus']).status, 2)
})

test('list makes each kind of mutation', () => {
  const repo = makeRepo()
  const result = mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  assert.equal(result.status, 0, result.out)
  const lines = listLines(repo)
  const has = (kind, before, after) =>
    assert.ok(
      lines.some((l) => l.kind === kind && l.change.includes(before) && l.change.includes(after)),
      `${kind} ${before} => ${after}\n${lines.map((l) => `${l.kind} ${l.change}`).join('\n')}`,
    )
  has('compare', 'if (a > 3)', 'if (a >= 3)')
  has('equality', 'a === 2', 'a !== 2')
  has('logical', '&&', '||')
  has('negate', 'if (a > 3)', 'if (!(a > 3))')
  has('guard', 'if (a > 3)', 'if (false)')
  has('early-return', 'return 1', ';')
  has('call', 'g(1, 2)', ';')
  has('call', 'cleanup()', ';')
  has('call', 'await g(a, b)', ';')
  has('boolean', 'const flag = true', 'const flag = false')
  has('number', 'a ?? 7', 'a ?? 8')
  has('await', 'await g(a, b)', 'g(a, b)')
  has('finally', 'finally {', 'finally {}')
  has('catch', 'catch (error) {', 'catch (error) {}')
  has('error-code', "'ENOENT'", "'ENOENT_'")
  has('optional-arg', 'g(a, b)', 'g(a)')
  has('nullish', 'a ?? 7', 'const t = a')
})

test('list leaves out type code, comments, imports, and log text', () => {
  const repo = makeRepo()
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const text = listLines(repo)
    .map((l) => l.change)
    .join('\n')
  for (const left of ['type T', 'interface I', '5 > 3 comment', 'readFileSync', 'console.log', "'hello'"]) {
    assert.ok(!text.includes(left), `${left} is mutated`)
  }
})

test('list gives each mutation one stable id and writes nothing to the sources', () => {
  const repo = makeRepo()
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const first = listLines(repo)
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const second = listLines(repo)
  assert.deepEqual(second, first)
  assert.equal(new Set(first.map((l) => l.id)).size, first.length)
  assert.match(first[0].id, /^a:\d+:[a-z-]+:[0-9a-f]{6}$/)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('list keeps at most --max-per-file mutations of a file', () => {
  const repo = makeRepo()
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const all = listLines(repo)
  assert.ok(all.length > 10)
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts', '--max-per-file', '5'])
  const few = listLines(repo)
  assert.equal(few.length, 5)
  for (const line of few) assert.ok(all.some((other) => other.id === line.id))
})

const stateOf = (repo, name = '@t_pkg') =>
  JSON.parse(readFileSync(join(repo.wt, '.superpowers/mutate', `${name}.json`), 'utf8'))
const resultsOf = (repo) => stateOf(repo).results
const fakeCommand = (repo) => `${process.execPath} ${join(repo.tools, 'fake-test.mjs')}`
const idOf = (repo, kind, text) => {
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const found = listLines(repo).find((l) => l.kind === kind && l.change.includes(text))
  assert.ok(found, `${kind} ${text}`)
  return found.id
}
const run = (repo, args, options) =>
  mutate(repo, ['run', 'pkg', 'pkg/src/a.ts', '--command', fakeCommand(repo), ...args], options)
const writeCsv = (repo, age, memory, throttled) =>
  writeFileSync(
    join(repo.stateDir, 'resources.csv'),
    `time,mem_pct,throttled_pct\n${new Date(Date.now() - age).toISOString()},${memory},${throttled}\n`,
  )

test('run records killed with the first failing test, survived, and restores the file', () => {
  const repo = makeRepo()
  const killed = idOf(repo, 'compare', 'a >= 3')
  const survived = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', killed, survived], { env: { MUTANT_FAIL: 'a >= 3' } })
  assert.equal(result.status, 0, result.out)
  const results = resultsOf(repo)
  assert.equal(results[killed].state, 'killed')
  assert.match(results[killed].test, /checks the value/)
  assert.equal(results[survived].state, 'survived')
  assert.equal(Object.keys(results).length, 2)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('run reports a timeout apart from a kill and runs it again with a longer limit', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const slow = run(repo, ['--only', id, '--timeout', '1'], { env: { SLEEP_ON: 'const flag = false' } })
  assert.equal(slow.status, 0, slow.out)
  assert.equal(resultsOf(repo)[id].state, 'timeout')
  assert.equal(resultsOf(repo)[id].limit, 1)
  const again = run(repo, ['--only', id, '--timeout', '8'], { env: { SLEEP_ON: 'const flag = false' } })
  assert.equal(again.status, 0, again.out)
  assert.equal(resultsOf(repo)[id].state, 'survived')
})

test('run records a mutation that does not parse as not run', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const state = stateOf(repo)
  state.mutations.find((m) => m.id === id).replacement = '}}}'
  writeFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg.json'), JSON.stringify(state))
  const result = run(repo, ['--only', id])
  assert.equal(result.status, 0, result.out)
  assert.equal(resultsOf(repo)[id].state, 'notrun')
  assert.match(resultsOf(repo)[id].reason, /does not compile/)
})

test('run stops with exit 4 when the baseline fails and marks the mutations not run', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { FAIL_ALL: '1' } })
  assert.equal(result.status, 4)
  assert.match(result.out, /baseline fails.*always fails/)
  assert.equal(resultsOf(repo)[id].state, 'notrun')
  assert.equal(resultsOf(repo)[id].reason, 'baseline fails')
  const fixed = run(repo, ['--only', id])
  assert.equal(fixed.status, 0, fixed.out)
  assert.equal(resultsOf(repo)[id].state, 'survived')
})

test('run stops with exit 4 and a clear line when the baseline is flaky', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { FLAKE_FILE: join(repo.base, 'flake') } })
  assert.equal(result.status, 4)
  assert.match(result.out, /baseline flaky: passed 1 of 3 runs/)
  assert.equal(resultsOf(repo)[id], undefined)
})

test('run waits when heavy has no slot, and stops with exit 75 when the time ends', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const busy = join(repo.base, 'busy')
  writeFileSync(busy, '2')
  const waited = run(repo, ['--only', id], { env: { FAKE_BUSY_FILE: busy } })
  assert.equal(waited.status, 0, waited.out)
  assert.equal(resultsOf(repo)[id].state, 'survived')
  const other = idOf(repo, 'number', 'a ?? 8')
  writeFileSync(busy, '999')
  const stuck = run(repo, ['--only', other, '--max-minutes', '0.15'], { env: { FAKE_BUSY_FILE: busy } })
  assert.equal(stuck.status, 75)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('run stops with exit 5 when the resource log shows memory or throttling above the limit', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  writeCsv(repo, 1000, 85, 0)
  const high = run(repo, ['--only', id])
  assert.equal(high.status, 5)
  assert.match(high.out, /memory 85/)
  writeCsv(repo, 1000, 10, 25)
  assert.match(run(repo, ['--only', id]).out, /throttling 25/)
  assert.equal(resultsOf(repo)[id], undefined)
  writeCsv(repo, 10 * 60_000, 99, 99)
  assert.equal(run(repo, ['--only', id]).status, 0)
  writeCsv(repo, 1000, 80, 20)
  assert.equal(run(repo, ['--only', id]).status, 0)
})

test('run stops at --max-minutes with exit 3 and a next call goes on', () => {
  const repo = makeRepo()
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const total = listLines(repo).length
  const slow = { SLEEP_ALL: '1500' }
  const first = run(repo, ['--max-minutes', '0.2', '--timeout', '4'], { env: slow })
  assert.equal(first.status, 3, first.out)
  const done = Object.keys(resultsOf(repo)).length
  assert.ok(done > 0 && done < total, `${done} of ${total}`)
  run(repo, ['--max-minutes', '0.2', '--timeout', '4'], { env: slow })
  assert.ok(Object.keys(resultsOf(repo)).length > done)
})

test('run picks the test files that import the file, also by another file', () => {
  const repo = makeRepo({
    'pkg/src/a.ts': SOURCE,
    'pkg/src/a.test.ts': "import './a.js'",
    'pkg/src/b.test.ts': "import './b.js'",
    'pkg/src/b.ts': 'export const b = 1',
    'pkg/src/d.ts': "export * from './a.js'",
    'pkg/src/c.test.ts': "import './d.js'",
  })
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'args.log')
  assert.equal(run(repo, ['--only', id], { env: { ARGS_LOG: log } }).status, 0)
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').at(-1), 'src/a.test.ts src/c.test.ts')
  const explicit = join(repo.base, 'explicit.log')
  run(repo, ['--only', id, '--tests', 'src/b.test.ts'], { env: { ARGS_LOG: explicit } })
  assert.equal(readFileSync(explicit, 'utf8').trim().split('\n').at(-1), 'src/b.test.ts')
})

test('run uses all test files when no test file imports the file', () => {
  const repo = makeRepo({ 'pkg/src/a.ts': SOURCE, 'pkg/src/b.test.ts': 'x', 'pkg/src/c.test.ts': 'y' })
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'args.log')
  run(repo, ['--only', id], { env: { ARGS_LOG: log } })
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').at(-1), 'src/b.test.ts src/c.test.ts')
})

test('run marks a survivor that only the type check finds as survived (types)', () => {
  const repo = makeRepo()
  const id = idOf(repo, 'boolean', 'const flag = false')
  const source =
    "import { readFileSync } from 'node:fs'\nprocess.exit(readFileSync('src/a.ts', 'utf8').includes('flag = false') ? 1 : 0)\n"
  writeFileSync(join(repo.tools, 'fake-types.mjs'), source)
  const types = `${process.execPath} ${join(repo.tools, 'fake-types.mjs')}`
  const result = run(repo, ['--only', id, '--types', '--types-command', types])
  assert.equal(result.status, 0, result.out)
  assert.equal(resultsOf(repo)[id].state, 'survived-types')
})

test('run starts each test through heavy with the limits of the rules', () => {
  const repo = makeRepo()
  writeFileSync(join(repo.wt, 'pkg/package.json'), '{"name":"@t/pkg","devDependencies":{"vitest":"1"}}\n')
  git(repo.wt, 'commit', '-qam', 'vitest')
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'heavy.log')
  mutate(repo, ['run', 'pkg', 'pkg/src/a.ts', '--only', id], { env: { HEAVY_LOG: log, FAKE_HEAVY_DRY: '1' } })
  const line = readFileSync(log, 'utf8').trim().split('\n')[0]
  assert.match(
    line,
    /^env NODE_OPTIONS=--max-old-space-size=1024 NO_COLOR=1 timeout \d+ pnpm exec vitest run --maxWorkers=2 --bail=1$/,
  )
})

const waitFor = async (condition, what) => {
  for (let index = 0; index < 100; index++) {
    if (condition()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.fail(`timeout: ${what}`)
}
const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Starts a run whose test hangs on the mutation; resolves when the test process runs. */
const startHanging = async (repo) => {
  const id = idOf(repo, 'boolean', 'const flag = false')
  const pidFile = join(repo.base, 'test.pid')
  const env = { ...envOf(repo), SLEEP_ON: 'const flag = false', SLEEP_MS: '30000', PID_FILE: pidFile }
  const child = spawn(
    process.execPath,
    [script, 'run', 'pkg', 'pkg/src/a.ts', '--command', fakeCommand(repo), '--only', id, '--timeout', '30'],
    { cwd: repo.wt, env, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const exited = new Promise((resolve) => child.on('close', (code) => resolve(code)))
  const source = join(repo.wt, 'pkg/src/a.ts')
  await waitFor(() => readFileSync(source, 'utf8').includes('flag = false') && existsSync(pidFile), 'test process')
  return { child, exited, pid: () => Number(readFileSync(pidFile, 'utf8')), id }
}

for (const [signal, code] of [
  ['SIGTERM', 143],
  ['SIGINT', 130],
]) {
  test(`run restores the file and leaves no process after ${signal}`, async () => {
    const repo = makeRepo()
    const hanging = await startHanging(repo)
    const testPid = hanging.pid()
    assert.ok(isAlive(testPid))
    hanging.child.kill(signal)
    assert.equal(await hanging.exited, code)
    assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
    await waitFor(() => !isAlive(testPid), 'the test process ends')
    assert.ok(!existsSync(join(repo.wt, '.superpowers/mutate/@t_pkg.journal.json')))
    assert.ok(!existsSync(join(repo.wt, '.superpowers/mutate/@t_pkg.lock')))
  })
}

test('the next call restores the file and kills the test process after SIGKILL', async () => {
  const repo = makeRepo()
  const hanging = await startHanging(repo)
  const testPid = hanging.pid()
  hanging.child.kill('SIGKILL')
  await hanging.exited
  assert.match(git(repo.wt, 'status', '--porcelain').stdout, /a\.ts/)
  assert.ok(isAlive(testPid))
  const next = mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  assert.equal(next.status, 0, next.out)
  assert.match(next.out, /restored pkg\/src\/a\.ts/)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
  await waitFor(() => !isAlive(testPid), 'the test process ends')
  assert.ok(!existsSync(join(repo.wt, '.superpowers/mutate/@t_pkg.journal.json')))
  const again = run(repo, ['--only', hanging.id])
  assert.equal(again.status, 0, again.out)
})

const runThree = (repo) => {
  const killed = idOf(repo, 'compare', 'a >= 3')
  const first = idOf(repo, 'boolean', 'const flag = false')
  const second = idOf(repo, 'number', 'a ?? 8')
  const result = run(repo, ['--only', killed, first, second], { env: { MUTANT_FAIL: 'a >= 3' } })
  assert.equal(result.status, 0, result.out)
  return { killed, first, second }
}

test('report prints the score and each survivor with the line before and after', () => {
  const repo = makeRepo()
  const { first, second } = runThree(repo)
  const result = mutate(repo, ['report', 'pkg'])
  assert.equal(result.status, 1)
  assert.match(result.out, /score 33\.3 % \(killed 1 \/ killed \+ survived 3\)/)
  assert.match(result.out, new RegExp(`SURVIVED ${first.replaceAll(/[()]/g, '.')} pkg/src/a\\.ts:\\d+ boolean`))
  assert.match(result.out, /- const flag = true\n\s*\+ const flag = false/)
  assert.ok(result.out.includes(second))
  assert.equal(mutate(repo, ['report']).out, result.out)
})

test('judge marks a survivor equivalent and the score shows it apart', () => {
  const repo = makeRepo()
  const { first, second, killed } = runThree(repo)
  assert.equal(mutate(repo, ['judge', first, 'equivalent', 'same result']).status, 0)
  const partly = mutate(repo, ['report'])
  assert.match(partly.out, /equivalent 1/)
  assert.match(partly.out, /adjusted 50\.0 %/)
  assert.ok(!partly.out.includes(`SURVIVED ${first}`))
  assert.equal(partly.status, 1)
  mutate(repo, ['judge', second, 'equivalent', 'no effect'])
  const all = mutate(repo, ['report'])
  assert.equal(all.status, 1, 'the mutations with no result stay open')
  assert.doesNotMatch(all.out, /SURVIVED/)
  assert.match(all.out, /adjusted 100\.0 %/)
  assert.match(readFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg.report.txt'), 'utf8'), /EQUIVALENT .*same result/)
  assert.equal(mutate(repo, ['judge', killed, 'equivalent', 'x']).status, 1)
})

test('judge gives an error for a bad call or an unknown mutation', () => {
  const repo = makeRepo()
  const { first } = runThree(repo)
  assert.equal(mutate(repo, ['judge', 'nope:1:call:000000', 'equivalent', 'x']).status, 1)
  assert.equal(mutate(repo, ['judge', first, 'equivalent']).status, 2)
  assert.equal(mutate(repo, ['judge', first, 'fine', 'x']).status, 2)
  assert.equal(mutate(repo, ['judge']).status, 2)
})

test('report keeps to 40 lines and writes the full list to a file', () => {
  const repo = makeRepo()
  mutate(repo, ['list', 'pkg', 'pkg/src/a.ts'])
  const ids = listLines(repo)
    .slice(0, 24)
    .map((l) => l.id)
  assert.equal(run(repo, ['--only', ...ids]).status, 0)
  const result = mutate(repo, ['report'])
  const shown = result.out.trimEnd().split('\n')
  assert.ok(shown.length <= 40, `${shown.length} lines`)
  assert.match(result.out, /and \d+ more/)
  const full = readFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg.report.txt'), 'utf8')
  for (const id of ids) assert.ok(full.includes(id), id)
  assert.ok(result.out.includes('@t_pkg.report.txt'))
})

test('report lists timeouts and not run mutations apart from the survivors', () => {
  const repo = makeRepo()
  const slow = idOf(repo, 'boolean', 'const flag = false')
  run(repo, ['--only', slow, '--timeout', '1'], { env: { SLEEP_ON: 'const flag = false' } })
  const state = stateOf(repo)
  const other = state.mutations.find((m) => m.id !== slow)
  state.results[other.id] = { state: 'notrun', reason: 'does not compile (syntax)', limit: 1 }
  writeFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg.json'), JSON.stringify(state))
  const result = mutate(repo, ['report'])
  assert.equal(result.status, 1)
  assert.match(result.out, new RegExp(`TIMEOUT ${slow.replaceAll(/[()]/g, '.')} .*limit 1 s`))
  assert.match(result.out, /NOT RUN .*does not compile \(syntax\)/)
  assert.match(result.out, /timeout 1, not run 1/)
  assert.match(result.out, /pending \d+/)
  assert.doesNotMatch(result.out, /SURVIVED/)
})

test('report gives exit 2 when there is no state', () => {
  const repo = makeRepo()
  assert.equal(mutate(repo, ['report']).status, 2)
})

test('run refuses a main checkout and a tree that is not clean', () => {
  const repo = makeRepo()
  assert.equal(mutate(repo, ['run', 'pkg', 'pkg/src/a.ts'], { cwd: repo.main }).status, 2)
  writeFileSync(join(repo.wt, 'pkg/src/a.ts'), `${SOURCE}// edit\n`)
  const result = run(repo, [])
  assert.equal(result.status, 2)
  assert.match(result.out, /not clean/)
})
