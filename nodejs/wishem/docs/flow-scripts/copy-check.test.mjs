// Usage: node --test copy-check.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FLOW_SCRIPTS, checkCopy, reasonOf } from './copy-check.mjs'
import { STATE_DIR } from './state-dir.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const T = { timeout: 60000 }
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const tmp = (prefix) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  temps.push(dir)
  return dir
}
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 30000,
  }).trim()
const put = (root, rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), text)
}

const FILES = { 'a.mjs': 'a\n', 'b.mjs': 'b\n', 'sub/c.mjs': 'c\n' }
let repo
let sub
before(() => {
  repo = tmp('copy-check-')
  git(repo, 'init', '-q', '-b', 'main')
  for (const [name, text] of Object.entries(FILES)) put(repo, `${FLOW_SCRIPTS}/${name}`, text)
  symlinkSync('a.mjs', join(repo, FLOW_SCRIPTS, 'link.mjs'))
  put(repo, 'other/x.txt', 'x')
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'one')
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
  sub = join(repo, 'other')
})

const makeCopy = (files = FILES) => {
  const dir = tmp('copy-check-copy-')
  for (const [name, text] of Object.entries(files)) put(dir, name, text)
  return dir
}

test('FLOW_SCRIPTS is the folder', () => {
  assert.equal(FLOW_SCRIPTS, 'nodejs/wishem/docs/flow-scripts')
})

test('current: one more file, link entry not in the copy', T, () => {
  const dir = makeCopy({ ...FILES, 'extra.mjs': 'x' })
  const r = checkCopy(dir, { cwd: repo })
  assert.deepEqual(r, { state: 'current', dir, changed: [], missing: [] })
})

test('old: changed and missing lists are sorted', T, () => {
  const dir = makeCopy({ 'b.mjs': 'other', 'sub/c.mjs': 'other' })
  const r = checkCopy(dir, { cwd: repo })
  assert.equal(r.state, 'old')
  assert.deepEqual(r.changed, ['b.mjs', 'sub/c.mjs'])
  assert.deepEqual(r.missing, ['a.mjs'])
})

test('old: a changed file of a subfolder', T, () => {
  const dir = makeCopy({ ...FILES, 'sub/c.mjs': 'changed' })
  const r = checkCopy(dir, { cwd: repo })
  assert.equal(r.state, 'old')
  assert.deepEqual(r.changed, ['sub/c.mjs'])
  assert.deepEqual(r.missing, [])
})

test('cwd is a subfolder of the repository', T, () => {
  assert.equal(checkCopy(makeCopy(), { cwd: sub }).state, 'current')
  assert.equal(checkCopy(makeCopy({ ...FILES, 'a.mjs': 'z' }), { cwd: sub }).state, 'old')
})

test('unknown: no repository', T, () => {
  const r = checkCopy(makeCopy(), { cwd: tmp('copy-check-norepo-') })
  assert.equal(r.state, 'unknown')
  assert.match(r.error, /not a git repository/)
})

test('unknown: no origin/main', T, () => {
  const other = tmp('copy-check-noref-')
  git(other, 'init', '-q', '-b', 'main')
  put(other, 'f.txt', 'f')
  git(other, 'add', '.')
  git(other, 'commit', '-q', '-m', 'one')
  const r = checkCopy(makeCopy(), { cwd: other })
  assert.equal(r.state, 'unknown')
  assert.ok(r.error.length > 0)
  assert.ok(!r.error.includes('\n'))
})

test('unknown: a ref with no files of the folder', T, () => {
  const other = tmp('copy-check-nofiles-')
  git(other, 'init', '-q', '-b', 'main')
  put(other, 'f.txt', 'f')
  git(other, 'add', '.')
  git(other, 'commit', '-q', '-m', 'one')
  git(other, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
  const r = checkCopy(makeCopy(), { cwd: other })
  assert.equal(r.state, 'unknown')
  assert.equal(r.error, `no files of ${FLOW_SCRIPTS}/ in origin/main`)
})

test('the ref option', T, () => {
  git(repo, 'update-ref', 'refs/heads/side', 'HEAD')
  assert.equal(checkCopy(makeCopy(), { cwd: repo, ref: 'side' }).state, 'current')
})

test('unknown: a file that cannot be read', T, () => {
  const dir = makeCopy()
  rmSync(join(dir, 'a.mjs'))
  mkdirSync(join(dir, 'a.mjs')) // a folder: EISDIR, not ENOENT
  const r = checkCopy(dir, { cwd: repo })
  assert.equal(r.state, 'unknown')
  assert.match(r.error, /EISDIR/)
})

test('reasonOf: old with more than 3 names', () => {
  const text = reasonOf({
    state: 'old',
    dir: '/d',
    changed: ['a.mjs', 'b.mjs', 'c.mjs'],
    missing: ['d.mjs', 'e.mjs'],
  })
  assert.equal(
    text,
    'copy of the flow scripts at /d differs from origin/main: 5 files differ (a.mjs, b.mjs, c.mjs, ...); ' +
      `run node ${STATE_DIR}/flow-main/${FLOW_SCRIPTS}/refresh-flow-main.mjs and then run the scripts from ${STATE_DIR}/flow-main`,
  )
})

test('reasonOf: old shows a missing file', () => {
  const text = reasonOf({ state: 'old', dir: '/d', changed: [], missing: ['d.mjs'] })
  assert.match(text, /: 1 files differ \(d\.mjs missing\); run node /)
})

test('reasonOf: unknown', () => {
  assert.equal(
    reasonOf({ state: 'unknown', dir: '/d', changed: [], missing: [], error: 'boom' }),
    `copy of the flow scripts at /d not checked: boom; run the scripts from <repo> with ${STATE_DIR}/flow-main`,
  )
})

const cli = (cwd, dir) => {
  const script = join(here, 'copy-check.mjs')
  return spawnSync('node', dir === undefined ? [script] : [script, dir], { cwd, env, encoding: 'utf8', timeout: 30000 })
}

test('CLI: exit 0 for current', T, () => {
  const dir = makeCopy()
  const r = cli(repo, dir)
  assert.equal(r.status, 0)
  assert.equal(r.stdout, `copy-check: current ${dir}\n`)
})

test('CLI: exit 1 for old', T, () => {
  const dir = makeCopy({ 'a.mjs': 'z', 'b.mjs': 'b\n' })
  const r = cli(repo, dir)
  assert.equal(r.status, 1)
  assert.equal(r.stdout, `copy-check: DIFFERS ${dir}: a.mjs, sub/c.mjs missing\n`)
})

test('CLI: exit 2 for unknown', T, () => {
  const r = cli(tmp('copy-check-cli-norepo-'), makeCopy())
  assert.equal(r.status, 2)
  assert.match(r.stdout, /^copy-check: unknown: .*not a git repository/)
})

test('CLI: the default folder is its own folder', T, () => {
  const r = cli(repo)
  assert.equal(r.status, 1)
  assert.match(r.stdout, new RegExp(`^copy-check: DIFFERS ${here}: `))
})
