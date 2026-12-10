// Usage: node --test work-state.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { ENV, fresh, run } from './control-fixture.mjs'

const flagged = (number) => ({
  number,
  title: `Issue ${number}`,
  flags: ['STALE'],
  active: false,
  tasks: [],
  summary: null,
  lastMs: Date.now() - 30 * 3_600_000,
  pulls: [],
})
const snapshot = (count) => ({
  at: Date.now(),
  current: Array.from({ length: count }, (_, i) => flagged(i + 1)),
  leftovers: [],
})
const store = (dir, value) => {
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(join(dir, 'work', 'state.json'), JSON.stringify(value))
}

test('work-state lines: with the default max, at most 11 lines (the SLOTS line is one of them)', () => {
  const dir = fresh()
  store(dir, snapshot(15))
  const lines = run(dir, 'work-state.mjs', ['lines']).out.split('\n')
  assert.equal(lines.length, 11)
  assert.match(lines[0], /^WORK \(0 min old\): 15 issues in work, 0 active, 15 flagged/)
  assert.equal(lines[1], 'SLOTS: not built')
  assert.equal(lines[10], '- 8 more flagged: node work-state.mjs lines --max 100')
})

test('work-state lines: --max sets the number of flagged lines, and no snapshot gives one line', () => {
  const dir = fresh()
  assert.match(run(dir, 'work-state.mjs', ['lines']).out, /^WORK: no snapshot yet/)
  store(dir, snapshot(3))
  assert.equal(run(dir, 'work-state.mjs', ['lines', '--max', '1']).out.split('\n').length, 5)
  assert.equal(run(dir, 'work-state.mjs', ['lines', '--max', '5']).out.split('\n').length, 6)
})

test('work-state lines: a fault in milestones.json gives one alert line and no order', () => {
  const dir = fresh()
  const milestones = [
    { number: 45, title: 'B', released: true, state: 'todo' },
    { number: 38, title: 'A', released: true, state: 'todo' },
  ]
  store(dir, { ...snapshot(1), milestones })
  writeFileSync(join(dir, 'control/milestones.json'), '{"order":[45,38],"paused":{"45":{}},"oops":')
  const lines = run(dir, 'work-state.mjs', ['lines']).out.split('\n')
  assert.match(lines[2], /^ALERT milestone order unknown: milestones\.json: not JSON/)
  assert.doesNotMatch(lines.join('\n'), /Milestone order:/)
})

test('work-state json prints the snapshot, and an unknown command exits 2', () => {
  const dir = fresh()
  store(dir, snapshot(2))
  assert.equal(JSON.parse(run(dir, 'work-state.mjs', ['json']).out).current.length, 2)
  const result = run(dir, 'work-state.mjs', ['nothing'])
  assert.equal(result.code, 2)
  assert.match(result.err, /^usage: node work-state\.mjs/)
})

test('work-state build writes the snapshot from the worktrees and exits 1 when the repository fails', () => {
  const dir = fresh()
  mkdirSync('.superpowers', { recursive: true })
  const repo = resolve(mkdtempSync(join('.superpowers', 'repo-')))
  try {
    spawnSync('git', ['init', '-q', repo])
    spawnSync('git', [
      '-C',
      repo,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'base',
    ])
    const script = join(import.meta.dirname, 'work-state.mjs')
    const env = { ...process.env, ...ENV, WISHEM_STATE_DIR: dir, WISHEM_REPO_DIR: repo }
    const good = spawnSync(process.execPath, [script, 'build'], { encoding: 'utf8', env })
    assert.equal(good.status, 0, good.stderr)
    assert.match(
      good.stdout,
      /^WORK \(0 min old\): 0 issues in work, 0 active, 0 flagged, 0 worktrees with no open issue/,
    )
    assert.equal(JSON.parse(readFileSync(join(dir, 'work', 'state.json'), 'utf8')).localError, null)
    const bad = spawnSync(process.execPath, [script, 'build'], {
      encoding: 'utf8',
      env: { ...env, WISHEM_REPO_DIR: join(dir, 'none') },
    })
    assert.equal(bad.status, 1)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('makeWork get: a fault in milestones.json does not stop the page, and the error shows', () => {
  const dir = fresh()
  store(dir, { ...snapshot(1), milestones: [{ number: 45, title: 'B', state: 'todo' }] })
  writeFileSync(join(dir, 'control/milestones.json'), '{"order":[45],"paused":{}}')
  const code = `import { makeWork } from './work-lib.mjs'; const w = makeWork(process.argv[1] + '/work').get(); console.log(JSON.stringify({ error: w.controlError, held: w.milestones.map((m) => m.released) }))`
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code, dir], {
    cwd: import.meta.dirname,
    encoding: 'utf8',
    env: { ...process.env, ...ENV, WISHEM_STATE_DIR: dir },
    timeout: 60_000,
  })
  assert.equal(result.status, 0, result.stderr)
  const out = JSON.parse(result.stdout)
  assert.match(out.error, /released is not a list/)
  assert.deepEqual(out.held, [false])
})

test('work-state lines --all: a full row for a flagged issue, a token for each other issue, at most 25 issues by default', () => {
  const dir = fresh()
  const issue = (number, flags) => ({ ...flagged(number), flags, stage: 'build', agents: [] })
  store(dir, {
    at: Date.now(),
    current: [...Array.from({ length: 29 }, (_, i) => issue(i + 1, [])), issue(30, ['STALE'])],
    leftovers: [],
  })
  const rows = run(dir, 'work-state.mjs', ['lines', '--all'])
    .out.split('\n')
    .filter((line) => line.startsWith('- '))
  assert.match(rows[0], /^- STALE #30 build/)
  assert.match(rows[1], /^- #1 build #2 build/)
  assert.equal(rows.at(-1), '- 5 more: node work-state.mjs lines --all --max 100')
})

test('work-state watch: a wrong --every gives the usage line and exit code 2', () => {
  const dir = fresh()
  const result = run(dir, 'work-state.mjs', ['watch', '--every', '0'])
  assert.equal(result.code, 2)
  assert.match(result.err, /--every needs a number of seconds above 0/)
})
