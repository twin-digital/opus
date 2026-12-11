// Usage: node --test worktree-remove.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'

const script = join(dirname(fileURLToPath(import.meta.url)), 'worktree-remove.mjs')
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim()

// A repository with a remote `origin` and one worktree on the branch `feat` at origin/main.
const makeRepo = () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-remove-test-')))
  temps.push(base)
  const origin = join(base, 'origin.git')
  const root = join(base, 'repo')
  git(base, 'init', '-q', '--bare', '-b', 'main', origin)
  git(base, 'clone', '-q', origin, root)
  git(root, 'checkout', '-q', '-b', 'main')
  writeFileSync(join(root, 'a.txt'), 'a')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  git(root, 'push', '-q', 'origin', 'main')
  const tree = join(base, 'tree')
  git(root, 'worktree', 'add', '-q', '-b', 'feat', tree, 'origin/main')
  return { root, tree }
}

const run = (tree) => spawnSync('node', [script, tree], { encoding: 'utf8', timeout: 30000 })
const branches = (root) => git(root, 'branch', '--list', 'feat')

test('removes a clean worktree with no unmerged commit, and its branch', () => {
  const { root, tree } = makeRepo()
  const r = run(tree)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(existsSync(tree), false)
  assert.equal(branches(root), '')
})

test('removes a worktree whose commits are on origin/main', () => {
  const { root, tree } = makeRepo()
  writeFileSync(join(tree, 'b.txt'), 'b')
  git(tree, 'add', '.')
  git(tree, 'commit', '-q', '-m', 'work')
  git(tree, 'push', '-q', 'origin', 'HEAD:main')
  const r = run(tree)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(existsSync(tree), false)
  assert.equal(branches(root), '')
})

test('refuses a worktree with a modified file', () => {
  const { root, tree } = makeRepo()
  writeFileSync(join(tree, 'a.txt'), 'changed')
  const r = run(tree)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /uncommitted/)
  assert.equal(existsSync(tree), true)
  assert.match(branches(root), /feat/)
})

test('refuses a worktree with an untracked file', () => {
  const { tree } = makeRepo()
  writeFileSync(join(tree, 'new.txt'), 'n')
  const r = run(tree)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /uncommitted/)
  assert.equal(existsSync(tree), true)
})

test('refuses a worktree with a commit that is not on origin/main', () => {
  const { root, tree } = makeRepo()
  writeFileSync(join(tree, 'b.txt'), 'b')
  git(tree, 'add', '.')
  git(tree, 'commit', '-q', '-m', 'work')
  const r = run(tree)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /not on origin\/main/)
  assert.equal(existsSync(tree), true)
  assert.match(branches(root), /feat/)
})

test('refuses a path that is not a worktree', () => {
  const { root } = makeRepo()
  const r = run(join(root, 'missing'))
  assert.equal(r.status, 2)
  assert.match(r.stderr, /not a worktree/)
})
