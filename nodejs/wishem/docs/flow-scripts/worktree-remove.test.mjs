// Usage: node --test worktree-remove.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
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

const run = (tree, args = [], env = {}) =>
  spawnSync('node', [script, tree, ...args], { encoding: 'utf8', timeout: 30000, env: { ...process.env, ...env } })

// A fake `gh` that answers only the exact pull request and compare reads, and exits 1 for each other call.
const fakeGh = (behindBy, { pr = '5', head } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'worktree-remove-gh-'))
  temps.push(dir)
  const file = join(dir, 'gh')
  writeFileSync(
    file,
    `#!/bin/sh
[ "$1" = api ] || exit 1
case "$2" in
repos/twin-digital/opus/pulls/${pr}) echo '{"head":{"sha":"abc"}}';;
repos/twin-digital/opus/compare/${head}...abc) echo '{"behind_by":${behindBy}}';;
*) echo "unexpected gh call: $*" >&2; exit 1;;
esac
`,
  )
  chmodSync(file, 0o755)
  return { PATH: `${dir}:${process.env.PATH}` }
}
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

test('refuses the main checkout', () => {
  const { root } = makeRepo()
  const r = run(root)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /main checkout/)
  assert.equal(existsSync(join(root, 'a.txt')), true)
})

// A squash merge puts the change on origin/main as a new commit, so the branch commit stays off it.
const squashed = () => {
  const { root, tree } = makeRepo()
  writeFileSync(join(tree, 'b.txt'), 'b')
  git(tree, 'add', '.')
  git(tree, 'commit', '-q', '-m', 'work')
  const other = join(dirname(root), 'other')
  git(dirname(root), 'clone', '-q', join(dirname(root), 'origin.git'), other)
  writeFileSync(join(other, 'b.txt'), 'b')
  git(other, 'add', '.')
  git(other, 'commit', '-q', '-m', 'squash')
  git(other, 'push', '-q', 'origin', 'HEAD:main')
  git(root, 'fetch', '-q', 'origin')
  return { root, tree }
}

test('refuses a squash-merged branch without --pr', () => {
  const { root, tree } = squashed()
  const r = run(tree)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /not on origin\/main/)
  assert.match(branches(root), /feat/)
})

test('removes a squash-merged branch with --pr when its head is in the pull request', () => {
  const { root, tree } = squashed()
  const r = run(tree, ['--pr', '5'], fakeGh(0, { head: git(tree, 'rev-parse', 'HEAD') }))
  assert.equal(r.status, 0, r.stderr)
  assert.equal(existsSync(tree), false)
  assert.equal(branches(root), '')
})

test('refuses with --pr when the head is not in the pull request', () => {
  const { tree } = squashed()
  const r = run(tree, ['--pr', '5'], fakeGh(2, { head: git(tree, 'rev-parse', 'HEAD') }))
  assert.equal(r.status, 2)
  assert.equal(existsSync(tree), true)
})

test('refuses a worktree with a file in .superpowers/ unless --reports-copied', () => {
  const { root, tree } = makeRepo()
  writeFileSync(join(root, '.git', 'info', 'exclude'), '.superpowers/\n', { flag: 'a' })
  mkdirSync(join(tree, '.superpowers'))
  writeFileSync(join(tree, '.superpowers', 'review.txt'), 'r')
  const refused = run(tree)
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /\.superpowers\/ holds files \(\.superpowers\/review\.txt\)/)
  assert.equal(existsSync(tree), true)
  const copied = run(tree, ['--reports-copied'])
  assert.equal(copied.status, 0, copied.stderr)
  assert.equal(existsSync(tree), false)
})

test('reports "remove failed" and exits 2 when git cannot remove the worktree', () => {
  const { root, tree } = makeRepo()
  git(root, 'worktree', 'lock', tree)
  const r = run(tree)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /worktree-remove: remove failed: .*locked/)
  assert.equal(existsSync(tree), true)
  assert.match(branches(root), /feat/)
})

test('with --check, changes nothing and accepts what it would remove', () => {
  const { root, tree } = makeRepo()
  const result = run(tree, ['--check'])
  assert.equal(result.status, 0, result.stderr)
  assert.ok(existsSync(tree))
  assert.match(branches(root), /feat/)
})

test('with --check, refuses with the same reason', () => {
  const { tree } = makeRepo()
  writeFileSync(join(tree, 'new.txt'), 'x')
  const result = run(tree, ['--check'])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /uncommitted/)
})
