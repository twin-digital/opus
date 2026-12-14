// Usage: node --test ship.test.mjs
// Runs ship.mjs in a temporary repository with a bare remote and fake check scripts.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const script = join(import.meta.dirname, 'ship.mjs')
const roots = []
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

const fakeScript = (path, body) => {
  writeFileSync(path, `${body}\n`)
  chmodSync(path, 0o755)
}

/** Makes a repository on a branch with a bare remote and fake scripts. `checkExit` is the exit code of the fake check-change. */
const world = (checkExit, verifyExit = 1, lastLine = 'CHECK fake') => {
  const root = mkdtempSync(join(tmpdir(), 'ship-test-'))
  roots.push(root)
  const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000 })
  const remote = join(root, 'remote.git')
  const work = join(root, 'work')
  const state = join(root, 'state')
  mkdirSync(state)
  git(root, 'init', '-q', '--bare', remote)
  git(root, 'init', '-q', '-b', 'main', work)
  git(work, 'config', 'user.email', 't@example.com')
  git(work, 'config', 'user.name', 't')
  git(work, 'remote', 'add', 'origin', remote)
  writeFileSync(join(work, 'a.txt'), 'a\n')
  git(work, 'add', '.')
  git(work, 'commit', '-q', '-m', 'init')
  git(work, 'push', '-q', 'origin', 'main')
  git(work, 'fetch', '-q', 'origin')
  git(work, 'checkout', '-q', '-b', 'topic')
  const finish = join(root, 'finish-check.mjs')
  const check = join(root, 'check-change.mjs')
  fakeScript(finish, `#!${process.execPath}\nconsole.log('PASS fake')`)
  fakeScript(
    check,
    `#!${process.execPath}\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(join(root, 'calls.log'))}, process.argv.slice(2).join(' ') + '\\n')\nif (process.argv[2] === \x27run\x27) appendFileSync(${JSON.stringify(join(root, 'defer.log'))}, process.env.WISHEM_UNIT_DEFER ?? \x27\x27)\nconsole.log(${JSON.stringify(lastLine)})\nprocess.exit(process.argv[2] === \x27verify\x27 ? ${verifyExit} : ${checkExit})`,
  )
  const ship = (...args) => {
    writeFileSync(join(work, 'a.txt'), `${Math.random()}\n`)
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: work,
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        SHIP_FINISH_CHECK: finish,
        SHIP_CHECK_CHANGE: check,
        WISHEM_STATE_DIR: state,
      },
    })
    return { ...result, text: `${result.stdout}${result.stderr}` }
  }
  const shipCommitted = (...args) => {
    writeFileSync(join(work, 'a.txt'), 'committed\n')
    git(work, 'commit', '-q', '-am', 'committed')
    const head = git(work, 'rev-parse', 'HEAD').stdout.trim()
    mkdirSync(join(state, 'receipts'), { recursive: true })
    const receipt = join(state, 'receipts', `${head.slice(0, 8)}-aaaaaaaaaaaa.json`)
    writeFileSync(receipt, '{}')
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: work,
      encoding: 'utf8',
      timeout: 30_000,
      env: { ...process.env, SHIP_FINISH_CHECK: finish, SHIP_CHECK_CHANGE: check, WISHEM_STATE_DIR: state },
    })
    return { ...result, text: `${result.stdout}${result.stderr}`, receipt }
  }
  const pushed = () => git(remote, 'branch', '--list', 'topic').stdout.trim() !== ''
  const calls = () => (existsSync(join(root, 'calls.log')) ? readFileSync(join(root, 'calls.log'), 'utf8') : '')
  const deferred = () => readFileSync(join(root, 'defer.log'), 'utf8')
  const wipLog = () =>
    existsSync(join(state, 'ship-wip.log')) ? readFileSync(join(state, 'ship-wip.log'), 'utf8') : ''
  return { ship, shipCommitted, pushed, calls, deferred, wipLog }
}

test('a push runs lint and tests of the changed packages first', () => {
  const w = world(0)
  const result = w.ship('change', '--all')
  assert.equal(result.status, 0, result.text)
  assert.match(w.calls(), /^run --lint-test/)
  assert.ok(w.pushed())
})

test('a failed check stops the push and keeps the commit', () => {
  const w = world(1)
  const result = w.ship('change', '--all')
  assert.equal(result.status, 1)
  assert.match(result.text, /ship: checks failed/)
  assert.equal(w.pushed(), false)
})

test('a check that stops with exit 3 stops the push and tells to run again', () => {
  const w = world(3)
  const result = w.ship('change', '--all')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /ship: lint and tests stopped before the end: run ship\.mjs again$/m)
  assert.equal(w.pushed(), false)
})

test('a check that leaves the unit-test parts stops the push and names that call first', () => {
  const step = 'run check-change.mjs run --lint-test in its own Bash call (timeout 600000 ms), then run ship.mjs again'
  const w = world(3, 1, step)
  const result = w.ship('change', '--all')
  assert.equal(result.status, 1)
  assert.equal(
    result.stderr.trimEnd().split('\n').at(-1),
    'ship: unit-test parts remain: run check-change.mjs run --lint-test in its own Bash call (timeout 600000 ms); on exit 3 run it again, on exit 0 run ship.mjs again',
  )
  assert.equal(w.pushed(), false)
})

test('--wip with a reason skips the checks and logs the reason', () => {
  const w = world(1)
  const result = w.ship('change', '--all', '--wip', 'half done, the tests need the next commit')
  assert.equal(result.status, 0, result.text)
  assert.equal(w.calls(), '')
  assert.ok(w.pushed())
  assert.match(w.wipLog(), /topic\t[0-9a-f]+\thalf done, the tests need the next commit\n$/)
  assert.match(result.text, /wip=logged/)
})

test('--wip without a reason is refused before a commit', () => {
  const w = world(0)
  const result = w.ship('change', '--all', '--wip')
  assert.equal(result.status, 1)
  assert.match(result.text, /--wip needs a reason/)
  assert.equal(w.pushed(), false)
  assert.equal(w.wipLog(), '')
})

test('--no-push runs no check', () => {
  const w = world(1)
  const result = w.ship('change', '--all', '--no-push')
  assert.equal(result.status, 0, result.text)
  assert.equal(w.calls(), '')
})

test('lint and tests run with the unit-test parts deferred', () => {
  const { ship, deferred } = world(0)
  const result = ship('change a', '--all')
  assert.equal(result.status, 0, result.text)
  assert.equal(deferred(), '1')
})

test('a valid receipt of the same HEAD with lint and tests skips the second run', () => {
  const w = world(0, 0)
  const result = w.shipCommitted('change')
  assert.equal(result.status, 0, result.text)
  assert.match(w.calls(), /^verify \S+ --need lint,test\n$/)
  assert.doesNotMatch(w.calls(), /run --lint-test/)
  assert.ok(w.pushed())
})

test('a receipt that does not verify runs lint and tests', () => {
  const w = world(0, 1)
  const result = w.shipCommitted('change')
  assert.equal(result.status, 0, result.text)
  assert.match(w.calls(), /run --lint-test/)
})
