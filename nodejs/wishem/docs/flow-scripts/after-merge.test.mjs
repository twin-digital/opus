// Usage: node --test after-merge.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { afterMerge } from './after-merge.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim()

// A temporary repository with one worktree at .claude/worktrees/w on the branch `feat`.
const makeRepo = () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'after-merge-test-')))
  temps.push(root)
  git(root, 'init', '-q', '-b', 'main')
  writeFileSync(join(root, '.gitignore'), '.claude/\nignored.txt\n')
  writeFileSync(join(root, 'a.txt'), 'a')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  const tree = join(root, '.claude', 'worktrees', 'w')
  git(root, 'worktree', 'add', '-q', '-b', 'feat', tree)
  writeFileSync(join(tree, 'b.txt'), 'b')
  git(tree, 'add', '.')
  git(tree, 'commit', '-q', '-m', 'work')
  return { root, tree, head: git(tree, 'rev-parse', 'HEAD') }
}

const PR = (over = {}) => ({ merged: true, merge_commit_sha: 'm'.repeat(40), head: { sha: 'h'.repeat(40) }, ...over })
const ITEMS = {
  items: [
    { id: 'PVTI_1', content: { number: 11 } },
    { id: 'PVTI_2', content: { number: 12 } },
  ],
}

const make = ({ pull = PR(), runs = [[{ databaseId: 777, createdAt: 'x' }]], repoRoot = '/nowhere' } = {}) => {
  const calls = []
  let polls = 0
  let clock = 0
  const deps = {
    repoRoot,
    now: () => clock,
    sleep: (ms) => {
      clock += ms
    },
    gh: (args) => {
      calls.push(['gh', args.join(' ')])
      if (args[0] === 'api') return JSON.stringify(pull)
      if (args[0] === 'project') return JSON.stringify(ITEMS)
      if (args[0] === 'run') return JSON.stringify(runs[Math.min(polls++, runs.length - 1)])
      throw new Error(`unexpected gh ${args.join(' ')}`)
    },
    setBoard: (id, status) => calls.push(['board', id, status]),
    dropRow: (match) => calls.push(['drop', match]),
  }
  return { deps, calls, clock: () => clock }
}
const run = async (args, options) => {
  const made = make(options)
  const result = await afterMerge(args, made.deps)
  return { ...result, ...made }
}

test('refuses a pull request that is not merged and writes nothing', async () => {
  const result = await run(['5', '--issue', '11'], { pull: PR({ merged: false }) })
  assert.equal(result.code, 1)
  assert.match(result.output, /not merged/)
  assert.deepEqual(
    result.calls.filter((call) => call[0] !== 'gh'),
    [],
  )
})
test('sets each issue to done and prints the run id', async () => {
  const result = await run(['5', '--issue', '11', '12'])
  assert.equal(result.code, 0)
  assert.deepEqual(
    result.calls.filter((call) => call[0] === 'board'),
    [
      ['board', 'PVTI_1', 'done'],
      ['board', 'PVTI_2', 'done'],
    ],
  )
  assert.match(result.output, /run 777/)
  assert.ok(result.output.split('\n').length <= 10)
})
test('accepts the option --issue more than once', async () => {
  const result = await run(['5', '--issue', '11', '--issue', '12'])
  assert.equal(result.calls.filter((call) => call[0] === 'board').length, 2)
})
test('fails for an issue that has no item on the board', async () => {
  const result = await run(['5', '--issue', '99'])
  assert.equal(result.code, 1)
  assert.match(result.output, /no board item for #99/)
})
test('polls for the run at most 60 seconds', async () => {
  const result = await run(['5', '--issue', '11'], { runs: [[]] })
  assert.match(result.output, /no run of main within 60 s/)
  assert.ok(result.clock() <= 65_000 && result.clock() >= 60_000)
})
test('finds a run that starts late', async () => {
  const result = await run(['5', '--issue', '11'], { runs: [[], [], [{ databaseId: 5, createdAt: 'x' }]] })
  assert.match(result.output, /run 5/)
})
test('drops the row only when --row is given', async () => {
  assert.deepEqual(
    (await run(['5', '--issue', '11', '--row', 'a1'])).calls.filter((call) => call[0] === 'drop'),
    [['drop', 'a1']],
  )
  assert.deepEqual(
    (await run(['5', '--issue', '11'])).calls.filter((call) => call[0] === 'drop'),
    [],
  )
})
test('needs a numeric pull request and at least one issue', async () => {
  assert.equal((await run(['x', '--issue', '11'])).code, 2)
  assert.equal((await run(['5'])).code, 2)
  assert.equal((await run(['5', '--issue', 'y'])).code, 2)
})

test('removes a clean worktree and its branch', async () => {
  const repo = makeRepo()
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 0, result.output)
  assert.equal(existsSync(repo.tree), false)
  assert.equal(git(repo.root, 'branch', '--list', 'feat'), '')
})
test('keeps a worktree with a changed file', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'b.txt'), 'changed')
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /uncommitted/)
  assert.ok(existsSync(repo.tree))
})
test('keeps a worktree with an untracked file', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'new.txt'), 'x')
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /uncommitted/)
  assert.ok(existsSync(repo.tree))
})
test('ignores an ignored file', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'ignored.txt'), 'x')
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 0, result.output)
})
test('keeps a worktree when the branch head differs from the pull request head', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'c.txt'), 'c')
  git(repo.tree, 'add', '.')
  git(repo.tree, 'commit', '-q', '-m', 'later')
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /differs from the head of the pull request/)
  assert.ok(existsSync(repo.tree))
  assert.notEqual(git(repo.root, 'branch', '--list', 'feat'), '')
})
test('refuses a path outside .claude/worktrees', async () => {
  const repo = makeRepo()
  const outside = join(repo.root, '..', `after-merge-outside-${process.pid}`)
  temps.push(outside)
  git(repo.root, 'worktree', 'add', '-q', '-b', 'other', outside)
  const result = await run(['5', '--issue', '11', '--worktree', outside], {
    pull: PR({ head: { sha: git(outside, 'rev-parse', 'HEAD') } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /not under .claude\/worktrees/)
  assert.ok(existsSync(outside))
})
test('refuses a path that is not a worktree', async () => {
  const repo = makeRepo()
  const folder = join(repo.root, '.claude', 'worktrees', 'plain')
  mkdirSync(folder, { recursive: true })
  const result = await run(['5', '--issue', '11', '--worktree', folder], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.ok(existsSync(folder))
})
