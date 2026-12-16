// Usage: node --test after-merge.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as afterMergeModule from './after-merge.mjs'

const { afterMerge } = afterMergeModule

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const FLOW = 'nodejs/wishem/docs/flow-scripts'
const here = dirname(fileURLToPath(import.meta.url))
const CURRENT = { state: 'current', dir: 'x', changed: [], missing: [] }

// The files that `script` imports, with the files that those import.
const closureOf = (script) => {
  const seen = new Set()
  const queue = [script]
  while (queue.length > 0) {
    const name = queue.pop()
    if (seen.has(name)) continue
    seen.add(name)
    for (const m of readFileSync(join(here, name), 'utf8').matchAll(/(?:from |import\()\s*'\.\/([^']+)'/g))
      queue.push(m[1])
  }
  return [...seen]
}

// Runs a copy of `script` (one file changed) with the working directory in a repository whose `origin/main` holds the original files.
const spawnOldCopy = (script, args) => {
  const names = closureOf(script)
  const repo = mkdtempSync(join(tmpdir(), 'copy-spawn-repo-'))
  const copy = mkdtempSync(join(tmpdir(), 'copy-spawn-copy-'))
  const state = mkdtempSync(join(tmpdir(), 'copy-spawn-state-'))
  const bin = mkdtempSync(join(tmpdir(), 'copy-spawn-bin-'))
  temps.push(repo, copy, state, bin)
  mkdirSync(join(repo, FLOW), { recursive: true })
  for (const name of names) {
    copyFileSync(join(here, name), join(repo, FLOW, name))
    copyFileSync(join(here, name), join(copy, name))
  }
  appendFileSync(join(copy, names[0]), '\n// changed\n')
  const gitPath = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
  symlinkSync(gitPath, join(bin, 'git'))
  const genv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }
  const g = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], {
      cwd: repo,
      env: genv,
      timeout: 30000,
    })
  g('init', '-q', '-b', 'main')
  g('add', '.')
  g('commit', '-q', '-m', 'one')
  g('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const env = { ...genv, WISHEM_STATE_DIR: state, PATH: bin, HOME: state }
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  const run = spawnSync(process.execPath, [join(copy, script), ...args], {
    cwd: repo,
    env,
    encoding: 'utf8',
    timeout: 30000,
  })
  return { run, state }
}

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
  writeFileSync(join(root, '.gitignore'), '.claude/\nignored.txt\n.superpowers/\n')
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

const make = ({
  pull = PR(),
  runs = [[{ databaseId: 777, createdAt: 'x' }]],
  repoRoot = '/nowhere',
  compare,
  breakTest = { output: 'core: created #50', code: 0 },
  ...extra
} = {}) => {
  const calls = []
  const evs = []
  let polls = 0
  let clock = 0
  const deps = {
    repoRoot,
    copyCheck: () => CURRENT,
    selfRefresh: async () => ({}),
    now: () => clock,
    sleep: (ms) => {
      clock += ms
    },
    gh: (args) => {
      calls.push(['gh', args.join(' ')])
      if (args[0] === 'api' && args[1].includes('/compare/')) {
        if (compare instanceof Error) throw compare
        return JSON.stringify(compare ?? {})
      }
      if (args[1] === 'graphql') throw new Error('the merge makes no GraphQL call')
      if (args[0] === 'api') return JSON.stringify(pull)
      if (args[0] === 'run') return JSON.stringify(runs[Math.min(polls++, runs.length - 1)])
      throw new Error(`unexpected gh ${args.join(' ')}`)
    },
    dropRow: (match) => calls.push(['drop', match]),
    event: (fields) => evs.push(fields),
    breakTest: (pr) => {
      calls.push(['breakTest', pr])
      if (breakTest instanceof Error) throw breakTest
      return breakTest
    },
    ...extra,
  }
  return { deps, calls, evs, clock: () => clock }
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
test('prints the run id and makes no board call', async () => {
  const result = await run(['5', '--issue', '11', '12'])
  assert.equal(result.code, 0)
  assert.match(result.output, /run 777/)
  assert.doesNotMatch(result.output, /board|done/)
  assert.ok(result.output.split('\n').length <= 10)
  const gh = result.calls.filter((call) => call[0] === 'gh').map((call) => call[1])
  assert.equal(
    gh.some((call) => /graphql|project/.test(call)),
    false,
  )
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
test('other ignored files do not block the removal', async () => {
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
  assert.match(result.output, /not a worktree/)
  assert.ok(existsSync(folder))
})

const remove = (repo, extra = [], options = {}) =>
  run(['5', '--issue', '11', '--worktree', repo.tree, ...extra], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
    ...options,
  })
const addReports = (repo, ...names) => {
  for (const name of names) {
    const file = join(repo.tree, '.superpowers', name)
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, 'report')
  }
}

test('keeps a worktree with a file in .superpowers and names it', async () => {
  const repo = makeRepo()
  addReports(repo, 'report.md')
  const result = await remove(repo)
  assert.equal(result.code, 1)
  assert.match(result.output, /\.superpowers.*report\.md/)
  assert.ok(existsSync(repo.tree))
})
test('keeps a worktree with a file in a nested folder of .superpowers', async () => {
  const repo = makeRepo()
  addReports(repo, 'deep/er/note.txt')
  const result = await remove(repo)
  assert.equal(result.code, 1)
  assert.match(result.output, /note\.txt/)
  assert.ok(existsSync(repo.tree))
})
test('names at most 3 files of .superpowers', async () => {
  const repo = makeRepo()
  addReports(repo, 'f1.md', 'f2.md', 'f3.md', 'f4.md', 'f5.md')
  const result = await remove(repo)
  assert.equal((result.output.match(/f\d\.md/g) ?? []).length, 3)
  assert.ok(result.output.split('\n').length <= 10)
})
test('an empty .superpowers folder does not block', async () => {
  const repo = makeRepo()
  mkdirSync(join(repo.tree, '.superpowers', 'empty'), { recursive: true })
  assert.equal((await remove(repo)).code, 0)
})
test('--reports-copied permits the removal with files in .superpowers', async () => {
  const repo = makeRepo()
  addReports(repo, 'report.md')
  const result = await remove(repo, ['--reports-copied'])
  assert.equal(result.code, 0, result.output)
  assert.equal(existsSync(repo.tree), false)
})
test('keeps a worktree with a detached HEAD', async () => {
  const repo = makeRepo()
  git(repo.tree, 'checkout', '-q', '--detach')
  const result = await remove(repo)
  assert.equal(result.code, 1)
  assert.match(result.output, /detached/)
  assert.ok(existsSync(repo.tree))
})
test('keeps the branch when it moved before the delete', async () => {
  const repo = makeRepo()
  const result = await remove(repo, [], {
    beforeBranchDelete: () => git(repo.root, 'update-ref', 'refs/heads/feat', git(repo.root, 'rev-parse', 'main')),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /branch feat kept/)
  assert.notEqual(git(repo.root, 'branch', '--list', 'feat'), '')
})
test('refuses to remove main', async () => {
  const repo = makeRepo()
  const tree = join(repo.root, '.claude', 'worktrees', 'm')
  git(repo.root, 'worktree', 'add', '-q', '-f', tree, 'main')
  const result = await run(['5', '--issue', '11', '--worktree', tree], {
    pull: PR({ head: { sha: git(tree, 'rev-parse', 'HEAD') } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /branch main is the default branch/)
  assert.notEqual(git(repo.root, 'branch', '--list', 'main'), '')
})
test('refuses to remove the default branch of the remote', async () => {
  const repo = makeRepo()
  git(repo.root, 'update-ref', 'refs/remotes/origin/dev', 'HEAD')
  git(repo.root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/dev')
  const tree = join(repo.root, '.claude', 'worktrees', 'd')
  git(repo.root, 'worktree', 'add', '-q', '-b', 'dev', tree)
  const result = await run(['5', '--issue', '11', '--worktree', tree], {
    pull: PR({ head: { sha: git(tree, 'rev-parse', 'HEAD') } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /default branch/)
  assert.ok(existsSync(tree))
})
test('refuses a branch in use by another worktree', async () => {
  const repo = makeRepo()
  git(repo.root, 'worktree', 'add', '-q', '-f', join(repo.root, '.claude', 'worktrees', 'w2'), 'feat')
  const result = await remove(repo)
  assert.equal(result.code, 1)
  assert.match(result.output, /in use by another worktree/)
  assert.ok(existsSync(repo.tree))
})
test('refuses the worktree of the current directory', async () => {
  const repo = makeRepo()
  mkdirSync(join(repo.tree, 'sub'))
  const result = await remove(repo, [], { cwd: () => join(repo.tree, 'sub') })
  assert.equal(result.code, 1)
  assert.match(result.output, /current directory/)
  assert.ok(existsSync(repo.tree))
})
test('refuses a locked worktree', async () => {
  const repo = makeRepo()
  git(repo.root, 'worktree', 'lock', repo.tree)
  const result = await remove(repo)
  assert.equal(result.code, 1)
  assert.match(result.output, /locked/)
  assert.ok(existsSync(repo.tree))
})
test('removes the config section of the branch', async () => {
  const repo = makeRepo()
  git(repo.root, 'config', 'branch.feat.remote', 'origin')
  git(repo.root, 'config', 'branch.feat.merge', 'refs/heads/feat')
  git(repo.root, 'config', 'branch.keep.remote', 'origin')
  assert.equal((await remove(repo)).code, 0)
  assert.throws(() => git(repo.root, 'config', '--get-regexp', '^branch\\.feat\\.'))
  assert.equal(git(repo.root, 'config', 'branch.keep.remote'), 'origin')
})
test('a rerun continues when the row is gone and the worktree is removed', async () => {
  const repo = makeRepo()
  const options = {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
    dropRow: () => {
      throw new Error('sheet: 0 rows contain "a1"; need exactly 1')
    },
  }
  const args = ['5', '--issue', '11', '--worktree', repo.tree, '--row', 'a1']
  const first = await run(args, options)
  assert.equal(first.code, 0, first.output)
  const second = await run(args, options)
  assert.equal(second.code, 0, second.output)
  assert.match(second.output, /row already dropped/)
  assert.match(second.output, /worktree already removed/)
})
test('another sheet error does not stop the worktree step', async () => {
  const repo = makeRepo()
  const result = await remove(repo, ['--row', 'a1'], {
    dropRow: () => {
      throw new Error('sheet: 2 rows contain "a1"; need exactly 1')
    },
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /row not dropped/)
  assert.equal(existsSync(repo.tree), false)
})
test('a missing path outside .claude/worktrees is not "already removed"', async () => {
  const repo = makeRepo()
  const result = await run(['5', '--issue', '11', '--worktree', join(repo.root, 'nope')], { repoRoot: repo.root })
  assert.equal(result.code, 1)
  assert.match(result.output, /does not exist/)
})
test('lists the runs of the merge commit on main with the exact arguments', async () => {
  const result = await run(['5', '--issue', '11'])
  assert.ok(
    result.calls.some(
      (call) =>
        call[1] ===
        `run list -R twin-digital/opus --commit ${'m'.repeat(40)} --branch main --workflow CI/CD --json databaseId,createdAt -L 5`,
    ),
  )
})
test('takes the newest run by createdAt, in any order of the list', async () => {
  const older = { databaseId: 1, createdAt: '2026-12-01T10:00:00Z' }
  const newer = { databaseId: 2, createdAt: '2026-12-01T11:00:00Z' }
  assert.match((await run(['5', '--issue', '11'], { runs: [[older, newer]] })).output, /run 2/)
  assert.match((await run(['5', '--issue', '11'], { runs: [[newer, older]] })).output, /run 2/)
})

const AHEAD = 'a'.repeat(40)
const ancestor = (repo, behindBy, extra = {}) =>
  remove(repo, [], { pull: PR({ head: { sha: AHEAD } }), compare: { behind_by: behindBy, ahead_by: 3 }, ...extra })

test('removes a worktree whose head is an ancestor of the head of the pull request', async () => {
  const repo = makeRepo()
  const result = await ancestor(repo, 0)
  assert.equal(result.code, 0, result.output)
  assert.equal(existsSync(repo.tree), false)
  assert.ok(result.calls.some((call) => call[1] === `api repos/twin-digital/opus/compare/${repo.head}...${AHEAD}`))
})
test('keeps a worktree with a commit that the pull request lacks', async () => {
  const repo = makeRepo()
  const result = await ancestor(repo, 2)
  assert.equal(result.code, 1)
  assert.match(result.output, /differs from the head of the pull request/)
  assert.ok(existsSync(repo.tree))
})
test('keeps a worktree when the compare call fails', async () => {
  const repo = makeRepo()
  const result = await ancestor(repo, 0, { compare: new Error('404') })
  assert.equal(result.code, 1)
  assert.ok(existsSync(repo.tree))
})
test('an equal head needs no compare call', async () => {
  const repo = makeRepo()
  const result = await remove(repo)
  assert.equal(result.code, 0, result.output)
  assert.equal(result.calls.filter((call) => call[1]?.includes('/compare/')).length, 0)
})
test('an ancestor head keeps each other refusal', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'new.txt'), 'x')
  const dirty = await ancestor(repo, 0)
  assert.match(dirty.output, /uncommitted/)
  assert.ok(existsSync(repo.tree))
  rmSync(join(repo.tree, 'new.txt'))
  addReports(repo, 'r.txt')
  const reports = await ancestor(repo, 0)
  assert.match(reports.output, /\.superpowers\/ holds/)
  assert.ok(existsSync(repo.tree))
})
test('an ancestor head keeps the old-value check of the branch delete', async () => {
  const repo = makeRepo()
  const result = await ancestor(repo, 0, {
    beforeBranchDelete: () => git(repo.root, 'update-ref', 'refs/heads/feat', git(repo.root, 'rev-parse', 'main')),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /branch feat kept/)
  assert.notEqual(git(repo.root, 'branch', '--list', 'feat'), '')
})

test('runs the break-test step for the pull request after the other steps', async () => {
  const result = await run(['5', '--issue', '11', '--row', 'a1'])
  assert.deepEqual(
    result.calls.filter((call) => call[0] === 'breakTest'),
    [['breakTest', '5']],
  )
  assert.equal(result.calls.at(-1)[0], 'breakTest')
  assert.equal(result.code, 0)
  assert.match(result.output, /break-test: core: created #50/)
})
test('does not run the break-test step for a pull request that is not merged', async () => {
  const result = await run(['5', '--issue', '11'], { pull: PR({ merged: false }) })
  assert.equal(result.calls.filter((call) => call[0] === 'breakTest').length, 0)
})
test('a break-test step that throws gives exit code 1 and keeps the other steps', async () => {
  const { root, tree, head } = makeRepo()
  const result = await run(['5', '--issue', '11', '--worktree', tree], {
    repoRoot: root,
    pull: PR({ head: { sha: head } }),
    breakTest: new Error('gh failed'),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /break-test step failed: gh failed/)
  assert.match(result.output, /worktree removed with branch feat/)
  assert.equal(existsSync(tree), false)
})
test('a break-test step with exit code 1 gives exit code 1 and shows its output', async () => {
  const result = await run(['5', '--issue', '11'], { breakTest: { output: 'core: error: status', code: 1 } })
  assert.equal(result.code, 1)
  assert.match(result.output, /break-test step failed/)
  assert.match(result.output, /core: error: status/)
})
test('an earlier failure keeps its exit code when the break-test step passes', async () => {
  const result = await run(['5', '--issue', '11', '--row', 'a1'], {
    dropRow: () => {
      throw new Error('sheet broke')
    },
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /row not dropped: sheet broke/)
})

test('the break-test step runs and reports when an earlier step throws', async () => {
  const result = await run(['5', '--issue', '11'], {
    runs: [[]],
    sleep: () => {
      throw new Error('poll failed')
    },
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /poll failed/)
  assert.equal(result.calls.filter((call) => call[0] === 'breakTest').length, 1)
  assert.match(result.output, /break-test: core: created #50/)
})

test('the default break-test step runs the script with --change and the pull request', () => {
  const seen = []
  const spawn = (command, args, options) => {
    seen.push({ command, args, options })
    return { status: 0, stdout: 'ok\n', stderr: '' }
  }
  assert.deepEqual(afterMergeModule.runBreakTest('5', spawn), { output: 'ok', code: 0 })
  assert.match(seen[0].args[0], /break-test-issue\.mjs$/)
  assert.deepEqual(seen[0].args.slice(1), ['--change', '--pr', '5'])
})
test('a break-test child that a signal killed is a failure', () => {
  const spawn = () => ({ status: null, signal: 'SIGKILL', stdout: '', stderr: '' })
  const result = afterMergeModule.runBreakTest('5', spawn)
  assert.equal(result.code, 1)
  assert.match(result.output, /SIGKILL/)
})
test('a break-test child that cannot start throws', () => {
  const spawn = () => ({ error: new Error('spawn failed'), status: null, stdout: '', stderr: '' })
  assert.throws(() => afterMergeModule.runBreakTest('5', spawn), /spawn failed/)
})
test('the exit code of a failed break-test child is kept', () => {
  const spawn = () => ({ status: 3, stdout: 'out', stderr: 'err' })
  const result = afterMergeModule.runBreakTest('5', spawn)
  assert.equal(result.code, 3)
  assert.match(result.output, /out/)
  assert.match(result.output, /err/)
})
test('the default break-test step runs the real script', () => {
  const result = afterMergeModule.defaults().breakTest('x')
  assert.equal(result.code, 2)
  assert.match(result.output, /usage: node break-test-issue\.mjs/)
})
test('the break-test child has a timeout of 90 seconds, and a timeout is reported', async () => {
  const seen = []
  const spawn = (_command, _args, options) => {
    seen.push(options)
    const error = Object.assign(new Error('spawnSync node ETIMEDOUT'), { code: 'ETIMEDOUT' })
    return { error, status: null, stdout: '', stderr: '' }
  }
  let error
  try {
    afterMergeModule.runBreakTest('5', spawn)
  } catch (thrown) {
    error = thrown
  }
  const result = await run(['5', '--issue', '11'], { breakTest: error })
  assert.equal(seen[0].timeout, 90_000)
  assert.equal(result.code, 1)
  assert.match(result.output, /break-test step failed: spawnSync node ETIMEDOUT/)
})

test('writes one worktree-removed event for each issue when it removes the worktree', async () => {
  const repo = makeRepo()
  const result = await run(['5', '--issue', '11', '12', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.equal(result.code, 0, result.output)
  assert.deepEqual(result.evs, [
    { ev: 'worktree-removed', issue: 11, pr: 5, by: 'after-merge' },
    { ev: 'worktree-removed', issue: 12, pr: 5, by: 'after-merge' },
  ])
})
test('writes no event when it keeps the worktree, or when none was named', async () => {
  const repo = makeRepo()
  writeFileSync(join(repo.tree, 'a.txt'), 'changed')
  const kept = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
  })
  assert.match(kept.output, /worktree kept/)
  assert.deepEqual(kept.evs, [])
  assert.deepEqual((await run(['5', '--issue', '11'])).evs, [])
})
test('a fault of the event write does not change the output or the code', async () => {
  const repo = makeRepo()
  const result = await run(['5', '--issue', '11', '--worktree', repo.tree], {
    pull: PR({ head: { sha: repo.head } }),
    repoRoot: repo.root,
    event: () => {
      throw new Error('disk full')
    },
  })
  assert.equal(result.code, 0, result.output)
  assert.match(result.output, /worktree removed with branch feat/)
})

test('refuses an old copy: one line, exit 1, no gh call, no row, no break-test step', async () => {
  const result = await run(['5', '--issue', '11', '--row', 'a1'], {
    copyCheck: () => ({ state: 'old', dir: '/c', changed: ['a.mjs'], missing: ['b.mjs'] }),
  })
  assert.equal(result.code, 1)
  assert.match(
    result.output,
    /^after-merge: NOT run: copy of the flow scripts at \/c differs from origin\/main: 2 files differ \(a\.mjs, b\.mjs missing\)/,
  )
  assert.equal(result.output.includes('\n'), false)
  assert.deepEqual(result.calls, [])
})
test('refuses a copy that is not checked', async () => {
  const result = await run(['5', '--issue', '11'], {
    copyCheck: () => ({ state: 'unknown', dir: '/c', changed: [], missing: [], error: 'no repo' }),
  })
  assert.equal(result.code, 1)
  assert.match(result.output, /^after-merge: NOT run: copy of the flow scripts at \/c not checked: no repo/)
  assert.deepEqual(result.calls, [])
})
test('keeps exit 2 for a usage fault, without the copy check', async () => {
  const result = await run(['x'], {
    copyCheck: () => {
      throw new Error('the check must not run')
    },
  })
  assert.equal(result.code, 2)
})
test('the default copyCheck refuses a copy that differs from origin/main', { timeout: 60000 }, () => {
  const { run: spawned } = spawnOldCopy('after-merge.mjs', ['5', '--issue', '11'])
  assert.equal(spawned.status, 1, `${spawned.stdout}${spawned.stderr}`)
  assert.match(spawned.stdout, /^after-merge: NOT run: copy of the flow scripts/)
})
