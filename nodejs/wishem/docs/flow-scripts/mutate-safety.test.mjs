// Usage: node --test mutate-safety.test.mjs
// Tests of the safety rules of mutate.mjs: the sandbox, the lock, the process cleanup, and the time limits.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  REAL_HEAVY,
  SOURCE,
  git,
  idOf,
  isAlive,
  listLines,
  makeRepo,
  mutate,
  prepare,
  readState,
  resultsOf,
  run,
  runArgs,
  sandboxFile,
  startHanging,
  startMutate,
  waitFor,
} from './mutate-fixture.mjs'

const AGENT_FILE = 'pkg/src/a.ts'
const read = (repo, rel = AGENT_FILE) => readFileSync(join(repo.wt, rel), 'utf8')

for (const [signal, code] of [
  ['SIGTERM', 143],
  ['SIGINT', 130],
  ['SIGHUP', 129],
]) {
  test(`run mutates only the sandbox and leaves no process after ${signal}`, async (t) => {
    const repo = makeRepo(t)
    const hanging = await startHanging(repo)
    const testPid = hanging.pid()
    assert.ok(isAlive(testPid))
    assert.ok(readFileSync(sandboxFile(repo), 'utf8').includes('flag = false'))
    assert.equal(read(repo), SOURCE)
    assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
    hanging.child.kill(signal)
    const ended = await hanging.exited
    assert.equal(ended.status, code)
    assert.doesNotMatch(ended.out, /restored/)
    assert.ok(!isAlive(testPid), 'the test process ends with the call')
    assert.equal(mutate(repo, ['list', 'pkg', 'src/a.ts']).status, 0, 'the lock is free')
  })
}

test('an edit of the agent after a SIGKILL stays, with or without a commit', async (t) => {
  const repo = makeRepo(t)
  const hanging = await startHanging(repo)
  const testPid = hanging.pid()
  hanging.child.kill('SIGKILL')
  await hanging.exited
  writeFileSync(join(repo.wt, AGENT_FILE), `${SOURCE}// my edit\n`)
  const report = mutate(repo, ['report'])
  assert.equal(report.status, 1, report.out)
  assert.equal(read(repo), `${SOURCE}// my edit\n`)
  git(repo.wt, 'commit', '-qam', 'edit')
  const again = run(repo, ['--only', hanging.id])
  assert.equal(again.status, 0, again.out)
  assert.equal(read(repo), `${SOURCE}// my edit\n`)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
  assert.ok(!isAlive(testPid), 'a call sweeps the processes of the dead run')
  assert.equal(resultsOf(repo)[hanging.id].state, 'survived')
})

test('an edit during a run stays after a SIGTERM', async (t) => {
  const repo = makeRepo(t)
  const hanging = await startHanging(repo)
  writeFileSync(join(repo.wt, AGENT_FILE), `${SOURCE}// edit during the run\n`)
  hanging.child.kill('SIGTERM')
  await hanging.exited
  assert.equal(read(repo), `${SOURCE}// edit during the run\n`)
})

test('a file that moves after a SIGKILL does not stop any command', async (t) => {
  const repo = makeRepo(t)
  const hanging = await startHanging(repo)
  hanging.child.kill('SIGKILL')
  await hanging.exited
  git(repo.wt, 'mv', AGENT_FILE, 'pkg/src/c.ts')
  git(repo.wt, 'commit', '-qm', 'move')
  assert.doesNotMatch(mutate(repo, ['report']).out, /error/i)
  const listed = mutate(repo, ['list', 'pkg', 'src/c.ts'])
  assert.equal(listed.status, 0, listed.out)
  assert.equal(mutate(repo, ['clean', 'pkg']).status, 0)
})

test('absolute paths, a path outside the package, and a symbolic link end in exit 2', (t) => {
  const repo = makeRepo(t, { 'pkg/src/a.ts': SOURCE })
  writeFileSync(join(repo.main, AGENT_FILE), `${SOURCE}// change in the main checkout\n`)
  const before = readFileSync(join(repo.main, AGENT_FILE), 'utf8')
  for (const args of [
    ['list', join(repo.main, 'pkg'), 'src/a.ts'],
    ['list', 'pkg', join(repo.main, AGENT_FILE)],
    ['run', 'pkg', join(repo.main, AGENT_FILE)],
  ]) {
    const result = mutate(repo, args)
    assert.equal(result.status, 2, result.out)
    assert.match(result.out, /absolute path/)
  }
  const outside = join(repo.base, 'outside.ts')
  writeFileSync(outside, SOURCE)
  symlinkSync(outside, join(repo.wt, 'pkg/src/link.ts'))
  git(repo.wt, 'add', '-A')
  git(repo.wt, 'commit', '-qm', 'link')
  for (const command of ['list', 'run']) {
    const result = mutate(repo, [command, 'pkg', 'src/link.ts'])
    assert.equal(result.status, 2, result.out)
    assert.match(result.out, /symbolic link/)
  }
  assert.equal(readFileSync(outside, 'utf8'), SOURCE)
  assert.equal(readFileSync(join(repo.main, AGENT_FILE), 'utf8'), before)
  assert.match(mutate(repo, ['list', 'pkg', 'src/nothing.ts']).out, /does not exist or is not tracked/)
  writeFileSync(join(repo.wt, 'pkg/src/new.ts'), SOURCE)
  assert.match(mutate(repo, ['list', 'pkg', 'src/new.ts']).out, /not tracked/)
})

test('results stay only when the source, the tests, and the lockfile are equal', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  assert.equal(run(repo, ['--only', id]).status, 0)
  writeFileSync(join(repo.wt, 'pkg/src/a.test.ts'), 'x')
  git(repo.wt, 'add', '-A')
  git(repo.wt, 'commit', '-qm', 'test')
  const tests = mutate(repo, ['list', 'pkg', 'src/a.ts'])
  assert.match(tests.out, /dropped 1 results/)
  assert.deepEqual(resultsOf(repo), {})
  assert.equal(run(repo, ['--only', id]).status, 0)
  writeFileSync(join(repo.wt, AGENT_FILE), `// one line more\n${SOURCE}`)
  git(repo.wt, 'commit', '-qam', 'source')
  const source = mutate(repo, ['list', 'pkg', 'src/a.ts'])
  assert.match(source.out, /dropped 1 results/)
  assert.deepEqual(resultsOf(repo), {})
  assert.equal(run(repo, ['--only', id]).status, 2, 'the old id has another line now')
  writeFileSync(join(repo.wt, 'pnpm-lock.yaml'), 'a: 1\n')
  git(repo.wt, 'add', '-A')
  git(repo.wt, 'commit', '-qm', 'lock')
  const fresh = idOf(repo, 'boolean', 'const flag = false')
  assert.equal(run(repo, ['--only', fresh]).status, 0)
  writeFileSync(join(repo.wt, 'pnpm-lock.yaml'), 'a: 2\n')
  git(repo.wt, 'commit', '-qam', 'lock 2')
  assert.match(mutate(repo, ['list', 'pkg', 'src/a.ts']).out, /dropped 1 results/)
})

test('a second call is refused while a run holds the lock, and a stale lock needs no cleanup', async (t) => {
  const repo = makeRepo(t)
  const first = idOf(repo, 'number', 'a ?? 8')
  assert.equal(run(repo, ['--only', first]).status, 0)
  const hanging = await startHanging(repo)
  for (const args of [
    ['list', 'pkg', 'src/a.ts'],
    ['report'],
    ['judge', first, 'equivalent', 'x'],
    runArgs(repo, []),
    ['clean', 'pkg'],
  ]) {
    const result = mutate(repo, args)
    assert.equal(result.status, 2, `${args[0]}: ${result.out}`)
    assert.match(result.out, /holds the lock/)
  }
  assert.equal(resultsOf(repo)[first].judged, undefined)
  hanging.child.kill('SIGKILL')
  await hanging.exited
  writeFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg/lock'), '1')
  assert.equal(mutate(repo, ['clean', 'pkg']).status, 0, 'a call sweeps the test process of the dead run')
  assert.equal(mutate(repo, ['setup', 'pkg']).status, 0)
  const calls = Array.from({ length: 6 }, () => startMutate(repo, ['list', 'pkg', 'src/a.ts']))
  const ended = await Promise.all(calls.map((call) => call.exited))
  for (const result of ended) assert.ok([0, 2].includes(result.status), result.out)
  assert.ok(ended.some((result) => result.status === 0))
  assert.equal(mutate(repo, ['judge', first, 'equivalent', 'same']).status, 0)
  assert.equal(resultsOf(repo)[first].judged.reason, 'same')
})

test('two packages of one worktree have two sandboxes and share no file', async (t) => {
  const repo = makeRepo(t, { 'pkg/src/a.ts': SOURCE, 'pk2/src/a.ts': SOURCE })
  prepare(repo)
  assert.equal(mutate(repo, ['setup', 'pk2']).status, 0)
  const ids = {}
  for (const name of ['pkg', 'pk2']) {
    mutate(repo, ['list', name, 'src/a.ts'])
    ids[name] = listLines(repo, `@t_${name}`).find((l) => l.change.includes('const flag = false')).id
  }
  const command = []
  const calls = ['pkg', 'pk2'].map((name) =>
    startMutate(repo, ['run', name, 'src/a.ts', ...command, '--only', ids[name]], { SLEEP_ALL: '1000' }),
  )
  for (const call of await Promise.all(calls.map((entry) => entry.exited))) assert.equal(call.status, 0, call.out)
  assert.deepEqual(Object.keys(resultsOf(repo, '@t_pkg')), [ids.pkg])
  assert.deepEqual(Object.keys(resultsOf(repo, '@t_pk2')), [ids.pk2])
  assert.notEqual(sandboxFile(repo), sandboxFile(repo, 'pk2/src/a.ts', '@t_pk2'))
})

test('setup is a command of its own: steps end by the limit, run again, and the disk is checked', (t) => {
  const repo = makeRepo(t)
  const slow = mutate(repo, ['setup', 'pkg', '--max-minutes', '0.3'], { env: { MUTATE_INSTALL: 'sleep 100' } })
  assert.equal(slow.status, 3, slow.out)
  assert.match(slow.out, /run setup again/)
  const done = mutate(repo, ['setup', 'pkg'])
  assert.equal(done.status, 0, done.out)
  assert.match(done.out, /setup done in \d+ s, disk used \d+ MB/)
  assert.equal(mutate(repo, ['setup', 'pkg']).status, 0, 'setup can run again')
  const full = mutate(repo, ['setup', 'pkg'], { env: { MUTATE_MIN_FREE_GB: '99999999' } })
  assert.equal(full.status, 2)
  assert.match(full.out, /GB free/)
})

test('setup says why git worktree add is refused', (t) => {
  const repo = makeRepo(t)
  const dir = join(repo.wt, '.superpowers/mutate/@t_pkg/tree')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'file'), 'x')
  const result = mutate(repo, ['setup', 'pkg'])
  assert.equal(result.status, 2)
  assert.match(result.out, /git worktree add fails/)
})

test('clean removes the sandbox, can run again, and run then asks for setup', (t) => {
  const repo = makeRepo(t)
  prepare(repo)
  assert.ok(existsSync(sandboxFile(repo)))
  assert.equal(mutate(repo, ['clean', 'pkg']).status, 0)
  assert.ok(!existsSync(join(repo.wt, '.superpowers/mutate/@t_pkg/tree')))
  assert.ok(!git(repo.wt, 'worktree', 'list').stdout.includes('@t_pkg/tree'))
  assert.equal(mutate(repo, ['clean', 'pkg']).status, 0)
  assert.match(mutate(repo, runArgs(repo, [])).out, /run setup first/)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('a run is cut by --max-minutes within the time of the call, and a next call goes on', (t) => {
  const repo = makeRepo(t)
  const total = (mutate(repo, ['list', 'pkg', 'src/a.ts']), listLines(repo).length)
  const options = ['--max-minutes', '0.7', '--timeout', '5']
  const began = Date.now()
  const first = run(repo, options, { env: { SLEEP_ALL: '1500' } })
  assert.equal(first.status, 3, first.out)
  assert.ok(Date.now() - began <= 42_000, `${Date.now() - began} ms`)
  const done = Object.keys(resultsOf(repo)).length
  assert.ok(done > 0 && done < total, `${done} of ${total}`)
  run(repo, options, { env: { SLEEP_ALL: '1500' } })
  assert.ok(Object.keys(resultsOf(repo)).length > done)
})

test('a busy slot ends the call with exit 75 inside the time, and the limits must fit', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const busy = join(repo.base, 'busy')
  writeFileSync(busy, '2')
  const waited = run(repo, ['--only', id], { env: { FAKE_BUSY_FILE: busy } })
  assert.equal(waited.status, 0, waited.out)
  writeFileSync(busy, '999')
  const began = Date.now()
  const stuck = run(repo, ['--only', id, '--max-minutes', '0.6', '--timeout', '3'], { env: { FAKE_BUSY_FILE: busy } })
  assert.equal(stuck.status, 75)
  assert.ok(Date.now() - began <= 36_000)
  const toolong = run(repo, ['--only', id, '--timeout', '130', '--max-minutes', '10'])
  assert.equal(toolong.status, 2)
  assert.match(toolong.out, /use at most 60/)
  const slot = run(repo, ['--only', id, '--timeout', '120', '--max-minutes', '10'], {
    env: { MUTATE_SLOT_WAIT_MS: '15000' },
  })
  assert.equal(slot.status, 2, 'the call stays below 140 s, with the wait for a slot in it')
})

// The tests below run the real heavy.mjs with its own lock folder, and a test that starts children.
const realHeavy = { MUTATE_HEAVY: REAL_HEAVY, MUTATE_SLOT_WAIT_MS: '15000' }
const spawnRun = async (repo, mode, extra = {}) => {
  const hanging = await startHanging(repo, { ...realHeavy, SPAWN: mode, ...extra })
  const childFile = join(repo.base, 'children')
  await waitFor(() => existsSync(childFile), 'children')
  return hanging
}
const pidsOf = (repo) => readFileSync(join(repo.base, 'children'), 'utf8').split(' ').map(Number)

for (const mode of ['orphan', 'reaper']) {
  test(`the end of a run leaves no process: a child with an empty environment (${mode})`, async (t) => {
    const repo = makeRepo(t)
    const hanging = await spawnRun(repo, mode)
    const pids = pidsOf(repo)
    assert.ok(pids.every(isAlive))
    hanging.child.kill('SIGTERM')
    await hanging.exited
    assert.deepEqual(pids.filter(isAlive), [])
  })
}

test('a child that outlives its parent is found by the record of the run', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const env = { ...realHeavy, SLEEP_ON: 'const flag = false', SPAWN: 'leave' }
  const result = run(repo, ['--only', id, '--timeout', '20'], { env })
  assert.equal(result.status, 0, result.out)
  assert.deepEqual(pidsOf(repo).filter(isAlive), [])
})

test('a child that holds the output and a test that ignores SIGTERM do not hang the call', async (t) => {
  const repo = makeRepo(t)
  prepare(repo)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const began = Date.now()
  const call = startMutate(repo, runArgs(repo, ['--only', id, '--timeout', '3']), {
    ...realHeavy,
    SLEEP_ON: 'const flag = false',
    SPAWN: 'inherit',
    IGNORE_TERM: '1',
    PID_FILE: join(repo.base, 'test.pid'),
  })
  const ended = await call.exited
  assert.equal(ended.status, 0, ended.out)
  assert.equal(resultsOf(repo)[id].state, 'timeout')
  assert.ok(Date.now() - began < 25_000, `${Date.now() - began} ms`)
  assert.deepEqual(pidsOf(repo).filter(isAlive), [])
})

test('a test that aborts Node leaves no core file, and the next call is not refused', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { ...realHeavy, SLEEP_ON: 'const flag = false', SPAWN: 'abort' } })
  assert.equal(result.status, 0, result.out)
  const dir = join(repo.wt, '.superpowers/mutate/@t_pkg/tree/pkg')
  assert.deepEqual(
    readdirSync(dir).filter((name) => name.startsWith('core')),
    [],
  )
  assert.equal(run(repo, ['--only', id]).status, 0)
  assert.equal(readState(repo).format, 3)
})

test('after a SIGKILL the lock helper ends the test processes, and no slot or source file stays held', async (t) => {
  const repo = makeRepo(t)
  const hanging = await startHanging(repo, realHeavy)
  const testPid = hanging.pid()
  hanging.child.kill('SIGKILL')
  await hanging.exited
  await waitFor(() => !isAlive(testPid), 'the sweep of the test process', 100)
  const locks = join(repo.base, 'locks')
  for (const name of readdirSync(locks))
    assert.equal(spawnSync('flock', ['-n', join(locks, name), 'true']).status, 0, `${name} is free`)
  assert.equal(read(repo), SOURCE)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
  assert.equal(mutate(repo, ['list', 'pkg', 'src/a.ts']).status, 0)
})

const buildLines = (log) =>
  (existsSync(log) ? readFileSync(log, 'utf8') : '').split('\n').filter((line) => line.includes('turbo run build'))

test('setup builds the package itself and builds again after a move to a new HEAD', (t) => {
  const repo = makeRepo(t)
  const log = join(repo.base, 'heavy.log')
  const env = { MUTATE_BUILD: undefined, FAKE_HEAVY_DRY: '1', HEAVY_LOG: log }
  assert.equal(mutate(repo, ['setup', 'pkg'], { env }).status, 0)
  const first = buildLines(log)
  assert.equal(first.length, 1)
  assert.match(first[0], /--filter=@t\/pkg\.\.\.$/, 'the filter includes the package, not only its dependencies')
  assert.equal(mutate(repo, ['setup', 'pkg'], { env }).status, 0)
  assert.equal(buildLines(log).length, 1, 'the same HEAD does not build again')
  writeFileSync(join(repo.wt, 'pkg/src/b.ts'), 'export const b = 1\n')
  git(repo.wt, 'add', '-A')
  git(repo.wt, 'commit', '-qm', 'new head')
  assert.equal(mutate(repo, ['setup', 'pkg'], { env }).status, 0)
  assert.equal(buildLines(log).length, 2, 'a new HEAD builds again')
})

const DIST_TEST = "import { flag } from './a.js'\nconst built = '../dist/a.js'\nexport const both = [flag, built]\n"

test('a test that reads dist/ is named in the report and marks the survivors that it covers', (t) => {
  const repo = makeRepo(t, { 'pkg/src/a.ts': SOURCE, 'pkg/src/a.test.ts': DIST_TEST })
  const done = run(repo, ['--max-per-file', '5'])
  assert.equal(done.status, 0, done.out)
  const report = mutate(repo, ['report', 'pkg'])
  assert.match(report.out, /MUTATE DIST TESTS: src\/a\.test\.ts /)
  const survivors = report.out.split('\n').filter((line) => line.startsWith('SURVIVED '))
  assert.ok(survivors.length > 0)
  for (const line of survivors) assert.match(line, /\(dist tests do not see it\)$/)
})

test('a test that imports a source file with dist/ is named; a package with no dist/ has no line', (t) => {
  const named = makeRepo(t, {
    'pkg/src/a.ts': SOURCE,
    'pkg/src/helper.ts': "export const built = '../dist/a.js'\n",
    'pkg/src/a.test.ts': "import { flag } from './a.js'\nimport { built } from './helper.js'\nexport const both = [flag, built]\n",
  })
  assert.equal(run(named, ['--max-per-file', '5']).status, 0)
  assert.match(mutate(named, ['report', 'pkg']).out, /MUTATE DIST TESTS: src\/a\.test\.ts /)
  const plain = makeRepo(t, {
    'pkg/src/a.ts': SOURCE,
    'pkg/src/a.test.ts': "import { flag } from './a.js'\nexport const one = flag\n",
  })
  assert.equal(run(plain, ['--max-per-file', '5']).status, 0)
  const report = mutate(plain, ['report', 'pkg'])
  assert.doesNotMatch(report.out, /DIST TESTS|dist tests/)
})
