// Usage: node --test cleanup.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { isTestFolder, readProcesses, sweepFolders } from './cleanup.mjs'
import { appendEvent } from './work-events.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'cleanup.mjs')
const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const HOUR = 3_600_000
const scratch = (prefix) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  temps.push(dir)
  return dir
}
const age = (path, hours = 24) => {
  const at = new Date(Date.now() - hours * HOUR)
  utimesSync(path, at, at)
}
/** Makes a folder with one file, both `hours` old. */
const oldFolder = (base, name, hours = 24) => {
  const dir = join(base, name)
  mkdirSync(dir)
  writeFileSync(join(dir, 'file'), 'x')
  age(join(dir, 'file'), hours)
  age(dir, hours)
  return dir
}
const verdicts = (result) => Object.fromEntries(result.map(({ name, keep }) => [name, keep ?? 'remove']))

test('knows the folder names of Wishem tests only', () => {
  for (const name of [
    'wishem-archive-guide-Ab12Cd',
    'wishem-concierge-0fLjz5',
    'workbench-image-AAAAAA',
    'compact-log-test-023oiG',
    'check-change-0ERiWY',
    'flow-hook-check-0FBzhf',
  ]) {
    assert.equal(isTestFolder(name), true, name)
  }
  for (const name of [
    'wishem-archive',
    'wishem-archive-12345',
    'wishem-trial-game-Ab12Cd',
    'claude-1000',
    'other-test-Ab12Cd',
    'repo-Ab12Cd',
    'vitest-run-X6Zkx7',
  ]) {
    assert.equal(isTestFolder(name), false, name)
  }
})

test('keeps a young folder, a folder with a young file, and a name that it does not know', () => {
  const base = scratch('cleanup-test-')
  oldFolder(base, 'wishem-old-aaaaaa')
  oldFolder(base, 'wishem-young-bbbbbb', 0.5)
  const deep = oldFolder(base, 'wishem-deep-cccccc')
  mkdirSync(join(deep, 'sub'))
  writeFileSync(join(deep, 'sub', 'new'), 'x')
  age(join(deep, 'sub'))
  age(deep)
  oldFolder(base, 'someone-else-dddddd')
  symlinkSync(join(base, 'someone-else-dddddd'), join(base, 'wishem-link-eeeeee'))

  const got = verdicts(sweepFolders({ tmpRoot: base, processes: [] }))
  assert.deepEqual(Object.keys(got).sort(), ['wishem-deep-cccccc', 'wishem-old-aaaaaa', 'wishem-young-bbbbbb'])
  assert.equal(got['wishem-old-aaaaaa'], 'remove')
  assert.match(got['wishem-young-bbbbbb'], /changed less than 2 hours ago/)
  assert.match(got['wishem-deep-cccccc'], /changed less than 2 hours ago/)
})

test('keeps a folder that a process names in its arguments, environment, directory, or open files', () => {
  const base = scratch('cleanup-test-')
  const names = ['wishem-a-aaaaaa', 'wishem-b-bbbbbb', 'wishem-c-cccccc', 'wishem-d-dddddd', 'wishem-e-eeeeee']
  for (const name of names) oldFolder(base, name)
  const processes = [
    { pid: 11, args: ['node', `--root=${base}/${names[0]}`], env: [], paths: [] },
    { pid: 12, args: [], env: [`X=${base}/${names[1]}/file`], paths: [] },
    { pid: 13, args: [], env: [], paths: [`${base}/${names[2]}`] },
    { pid: 14, args: [], env: [], paths: [`${base}/${names[3]}/file`] },
  ]
  const got = verdicts(sweepFolders({ tmpRoot: base, processes }))
  for (const name of names.slice(0, 4)) assert.equal(got[name], 'in use by a process')
  assert.equal(got[names[4]], 'remove')
})

test('keeps each folder that was made after the start of a test runner that still runs', () => {
  const base = scratch('cleanup-test-')
  oldFolder(base, 'wishem-a-aaaaaa')
  const runner = (args, start) => [{ pid: 7, args, env: [], paths: [], start }]
  const keep = (processes) => verdicts(sweepFolders({ tmpRoot: base, processes }))['wishem-a-aaaaaa']
  for (const args of [
    ['node', '--test', 'a.test.mjs'],
    ['node', '/r/node_modules/vitest/vitest.mjs', 'run'],
    ['node (vitest 1)'],
    ['node', '/r/node_modules/@playwright/test/cli.js', 'test'],
  ]) {
    assert.match(keep(runner(args, Date.now() - HOUR)), /test runner that still runs/, args.join(' '))
  }
  assert.equal(keep(runner(['node', '--test'], Date.now() + HOUR)), 'remove')
  assert.equal(keep(runner(['node', '/tmp/vitest-run-x/sleeper.mjs'], Date.now() - HOUR)), 'remove')
})

// The child holds the folder from the line `ready` until the test kills it.
const holder = async (children, code, options) => {
  const child = spawn(process.execPath, ['-e', `${code};console.log('ready');setInterval(()=>{},1000)`], {
    stdio: ['ignore', 'pipe', 'inherit'],
    ...options,
  })
  children.push(child)
  await once(child.stdout, 'data', { signal: AbortSignal.timeout(10_000) })
}

test('keeps a folder that a running test process uses', { timeout: 30_000 }, async () => {
  const base = scratch('cleanup-test-')
  const inCwd = oldFolder(base, 'wishem-cwd-aaaaaa')
  const inOpen = oldFolder(base, 'wishem-open-bbbbbb')
  oldFolder(base, 'wishem-free-cccccc')
  const started = Date.now()
  const children = []
  try {
    await holder(children, '', { cwd: inCwd })
    // The path reaches this child through a relative argument, so only its open file shows the folder.
    await holder(children, `require('fs').openSync('wishem-open-bbbbbb/file')`, { cwd: base })
    const pids = new Set(children.map((child) => child.pid))
    const processes = readProcesses().filter((entry) => pids.has(entry.pid))
    assert.equal(processes.length, 2)
    for (const { start } of processes) assert.ok(Math.abs(start - started) < 60_000, `start ${start}`)

    const got = verdicts(sweepFolders({ tmpRoot: base, processes }))
    assert.equal(got['wishem-cwd-aaaaaa'], 'in use by a process')
    assert.equal(got['wishem-open-bbbbbb'], 'in use by a process')
    assert.equal(got['wishem-free-cccccc'], 'remove')
    assert.ok(existsSync(inOpen))
  } finally {
    for (const child of children) child.kill('SIGKILL')
  }
})

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim()

/** A repository with worktrees under `.claude/worktrees`, each with one commit that is not on origin/main. */
const makeRepo = (names) => {
  const base = scratch('cleanup-test-')
  const root = join(base, 'repo')
  git(base, 'init', '-q', '--bare', '-b', 'main', join(base, 'origin.git'))
  git(base, 'clone', '-q', join(base, 'origin.git'), root)
  git(root, 'checkout', '-q', '-b', 'main')
  writeFileSync(join(root, '.gitignore'), '.claude/\n.superpowers/\n')
  git(root, 'add', '.')
  git(root, 'commit', '-q', '-m', 'init')
  git(root, 'push', '-q', 'origin', 'main')
  const trees = {}
  for (const name of names) {
    const tree = join(root, '.claude', 'worktrees', name)
    git(root, 'worktree', 'add', '-q', '-b', name, tree, 'origin/main')
    writeFileSync(join(tree, `${name}.txt`), name)
    git(tree, 'add', '.')
    git(tree, 'commit', '-q', '-m', name)
    trees[name] = { path: tree, head: git(tree, 'rev-parse', 'HEAD') }
  }
  return { base, root, trees }
}

/** A fake `gh` that answers from `pulls`: branch name to `{ number, head, merged, base, file }`. */
const fakeGh = (pulls) => {
  const dir = scratch('cleanup-gh-')
  const answers = {}
  for (const [branch, pull] of Object.entries(pulls)) {
    const { number, head, merged = true, base = 'main', file = 'nodejs/wishem/a.ts' } = pull
    const body = {
      number,
      state: merged ? 'closed' : 'open',
      merged_at: merged ? '2026-01-01T00:00:00Z' : null,
      head: { sha: head },
      base: { ref: base },
    }
    answers[`repos/twin-digital/opus/pulls?state=all&head=twin-digital:${branch}`] = [body]
    answers[`repos/twin-digital/opus/pulls/${number}`] = body
    answers[`repos/twin-digital/opus/pulls/${number}/files?per_page=100`] = [{ filename: file }]
    answers[`repos/twin-digital/opus/compare/${head}...${head}`] = { behind_by: 0 }
  }
  const gh = join(dir, 'gh')
  writeFileSync(
    gh,
    `#!${process.execPath}
const answers = ${JSON.stringify(answers)}
const [api, path] = process.argv.slice(2)
if (api !== 'api') process.exit(1)
if (path in answers) console.log(JSON.stringify(answers[path]))
else if (path.includes('/pulls?')) console.log('[]')
else process.exit(1)
`,
  )
  chmodSync(gh, 0o755)
  return dir
}

const cli = ({ base, root }, gh, args = [], env = {}) => {
  const tmp = join(base, 'tmp')
  const proc = join(base, 'proc')
  mkdirSync(tmp, { recursive: true })
  mkdirSync(proc, { recursive: true })
  const state = join(base, 'state')
  mkdirSync(join(state, 'work'), { recursive: true })
  const snapshot = join(state, 'work', 'state.json')
  if (!existsSync(snapshot)) writeFileSync(snapshot, JSON.stringify({ current: [] }))
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 60_000,
    env: {
      ...process.env,
      TMPDIR: tmp,
      WISHEM_CLEANUP_PROC: proc,
      WISHEM_STATE_DIR: state,
      PATH: `${gh}:${process.env.PATH}`,
      ...env,
    },
  })
}

const NAMES = ['11-done', '12-open', '12-reports', '13-dirty', '14-later', '15-other', '17-stack', 'reaper-watcher']

test('lists by default, and with --remove removes only what is safe', { timeout: 180_000 }, () => {
  const repo = makeRepo(NAMES)
  const { trees } = repo
  const pulls = Object.fromEntries(NAMES.map((name, index) => [name, { number: index + 1, head: trees[name].head }]))
  pulls['12-open'].merged = false
  pulls['15-other'].file = 'nodejs/football/a.ts'
  pulls['17-stack'].base = '12-reports'
  const gh = fakeGh(pulls)
  writeFileSync(join(trees['13-dirty'].path, 'new.txt'), 'x')
  git(trees['14-later'].path, 'commit', '-q', '--allow-empty', '-m', 'after the merge')
  mkdirSync(join(trees['12-reports'].path, '.superpowers'))
  writeFileSync(join(trees['12-reports'].path, '.superpowers', 'report.txt'), 'x')
  mkdirSync(join(repo.base, 'tmp'))
  const folder = oldFolder(join(repo.base, 'tmp'), 'wishem-old-aaaaaa')

  const listed = cli(repo, gh)
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /would remove 1 temporary folder/)
  assert.match(listed.stdout, /^would remove 2 worktrees: #1 #3$/m)
  assert.match(listed.stdout, /^keep 1 worktree: its head is not in the pull request$/m)
  assert.match(listed.stdout, /^keep 2 more worktrees for other reasons$/m)
  assert.ok(existsSync(folder))
  for (const name of NAMES) assert.ok(existsSync(trees[name].path), name)
  assert.ok(!existsSync(join(repo.base, 'state', 'reports')), 'the list run copies nothing')

  const removed = cli(repo, gh, ['--remove'])
  assert.equal(removed.status, 0, removed.stdout + removed.stderr)
  assert.match(removed.stdout, /removed 1 temporary folder/)
  assert.ok(!existsSync(folder))
  assert.ok(!existsSync(trees['11-done'].path))
  assert.equal(git(repo.root, 'branch', '--list', '11-done'), '')
  for (const name of NAMES.filter((name) => !['11-done', '12-reports'].includes(name)))
    assert.ok(existsSync(trees[name].path), name)
  assert.ok(!existsSync(trees['12-reports'].path))
})

const withReport = (tree, text = tree.path) => {
  mkdirSync(join(tree.path, '.superpowers', 'sdd'), { recursive: true })
  writeFileSync(join(tree.path, '.superpowers', 'sdd', 'report.txt'), text)
}

test(
  'copies the reports to the state folder before the removal; a failed copy keeps the worktree',
  { timeout: 120_000 },
  () => {
    const repo = makeRepo(['11-copied', 'fix-12-blocked'])
    const { trees } = repo
    const gh = fakeGh({
      '11-copied': { number: 1, head: trees['11-copied'].head },
      'fix-12-blocked': { number: 2, head: trees['fix-12-blocked'].head },
    })
    withReport(trees['11-copied'], 'the report')
    withReport(trees['fix-12-blocked'])
    const reports = join(repo.base, 'state', 'reports')
    mkdirSync(reports, { recursive: true })
    // A file at the folder of issue 12 makes the copy fail.
    writeFileSync(join(reports, '12'), 'x')

    const removed = cli(repo, gh, ['--remove'])
    assert.equal(removed.status, 0, removed.stdout + removed.stderr)
    assert.match(removed.stdout, /^removed 1 worktree: #1$/m)
    assert.match(removed.stdout, /^keep 1 worktree: the copy of its reports failed$/m)
    assert.ok(!existsSync(trees['11-copied'].path))
    assert.equal(readFileSync(join(reports, '11', '11-copied', 'sdd', 'report.txt'), 'utf8'), 'the report')
    assert.ok(existsSync(join(trees['fix-12-blocked'].path, '.superpowers', 'sdd', 'report.txt')))
    assert.notEqual(git(repo.root, 'branch', '--list', 'fix-12-blocked'), '')
  },
)

test('keeps a worktree with reports when the state folder does not exist', { timeout: 120_000 }, () => {
  const repo = makeRepo(['11-nostate'])
  const { trees } = repo
  const gh = fakeGh({ '11-nostate': { number: 1, head: trees['11-nostate'].head } })
  withReport(trees['11-nostate'])
  const state = join(repo.base, 'absent')

  const removed = cli(repo, gh, ['--remove'], { WISHEM_STATE_DIR: state })
  assert.equal(removed.status, 0, removed.stdout + removed.stderr)
  assert.match(removed.stdout, /^keep 1 worktree: work\/state\.json cannot be read$/m)
  assert.ok(existsSync(trees['11-nostate'].path))
  assert.ok(!existsSync(state))
})

const mergedRepo = (names) => {
  const repo = makeRepo(names)
  const pulls = names.map((name, index) => [name, { number: index + 1, head: repo.trees[name].head }])
  return { repo, gh: fakeGh(Object.fromEntries(pulls)) }
}

test(
  'keeps a worktree with a file that the copy leaves out, unless it is in a disposable folder',
  { timeout: 120_000 },
  () => {
    const { repo, gh } = mergedRepo(['11-big', '12-link', '13-disposable'])
    const { trees } = repo
    for (const tree of Object.values(trees)) withReport(tree)
    const big = 'x'.repeat(2 * 1024 * 1024)
    writeFileSync(join(trees['11-big'].path, '.superpowers', 'big.log'), big)
    symlinkSync('report.txt', join(trees['12-link'].path, '.superpowers', 'sdd', 'link'))
    for (const folder of ['triage-test-a', 'ci', 'quiet', 'node_modules']) {
      mkdirSync(join(trees['13-disposable'].path, '.superpowers', folder))
      writeFileSync(join(trees['13-disposable'].path, '.superpowers', folder, 'big.log'), big)
    }

    const removed = cli(repo, gh, ['--remove'])
    assert.equal(removed.status, 0, removed.stdout + removed.stderr)
    assert.match(removed.stdout, /^removed 1 worktree: #3$/m)
    assert.match(removed.stdout, /^keep 2 worktrees: the copy of its reports failed$/m)
    assert.ok(existsSync(join(trees['11-big'].path, '.superpowers', 'big.log')))
    assert.ok(existsSync(trees['12-link'].path))
    assert.ok(!existsSync(trees['13-disposable'].path))
  },
)

test('keeps a worktree whose issue has a running agent in work/state.json', { timeout: 120_000 }, () => {
  const { repo, gh } = mergedRepo(['11-running', 'fix-12-idle'])
  const { trees } = repo
  const work = join(repo.base, 'state', 'work')
  mkdirSync(work, { recursive: true })
  const current = [
    { number: 11, agents: [{ name: 'flow-review' }] },
    { number: 12, agents: [] },
  ]
  writeFileSync(join(work, 'state.json'), JSON.stringify({ current }))

  const listed = cli(repo, gh)
  assert.match(listed.stdout, /^would remove 1 worktree: #2$/m)
  const removed = cli(repo, gh, ['--remove'])
  assert.equal(removed.status, 0, removed.stdout + removed.stderr)
  assert.match(removed.stdout, /^keep 1 worktree: its issue has a running agent$/m)
  assert.ok(existsSync(trees['11-running'].path))
  assert.ok(!existsSync(trees['fix-12-idle'].path))
})

test('keeps a worktree whose issue has an open claim in the event log', { timeout: 120_000 }, () => {
  const { repo, gh } = mergedRepo(['11-claimed', 'fix-12-returned'])
  const { trees } = repo
  const state = join(repo.base, 'state')
  mkdirSync(join(state, 'work'), { recursive: true })
  writeFileSync(join(state, 'work', 'state.json'), JSON.stringify({ current: [] }))
  appendEvent(state, { ev: 'dispatched', issue: 11, agent: 'a1', by: 'flow-hook' })
  appendEvent(state, { ev: 'dispatched', issue: 12, agent: 'a2', by: 'flow-hook' })
  appendEvent(state, { ev: 'returned', agent: 'a2', by: 'subagent-stop-hook' })

  const removed = cli(repo, gh, ['--remove'])
  assert.equal(removed.status, 0, removed.stdout + removed.stderr)
  assert.match(removed.stdout, /^removed 1 worktree: #2$/m)
  assert.match(removed.stdout, /^keep 1 worktree: its issue has a running agent$/m)
  assert.ok(existsSync(trees['11-claimed'].path))
  assert.ok(!existsSync(trees['fix-12-returned'].path))
})

test('a work/state.json that cannot be read keeps each worktree with reports', { timeout: 120_000 }, () => {
  const { repo, gh } = mergedRepo(['11-reports', '12-bare'])
  const { trees } = repo
  withReport(trees['11-reports'])
  const work = join(repo.base, 'state', 'work')
  mkdirSync(work, { recursive: true })
  writeFileSync(join(work, 'state.json'), '{')

  const removed = cli(repo, gh, ['--remove'])
  assert.equal(removed.status, 0, removed.stdout + removed.stderr)
  assert.match(removed.stdout, /^removed 1 worktree: #2$/m)
  assert.match(removed.stdout, /^keep 1 worktree: work\/state\.json cannot be read$/m)
  assert.ok(existsSync(trees['11-reports'].path))
})

test('keeps a worktree that a process or the current directory uses, and a locked one', { timeout: 120_000 }, () => {
  const repo = makeRepo(['11-used', '12-locked'])
  const { trees } = repo
  const gh = fakeGh({
    '11-used': { number: 1, head: trees['11-used'].head },
    '12-locked': { number: 2, head: trees['12-locked'].head },
  })
  git(repo.root, 'worktree', 'lock', trees['12-locked'].path)

  const inside = cli({ base: repo.base, root: trees['11-used'].path }, gh, ['--remove'])
  assert.equal(inside.status, 0, inside.stdout + inside.stderr)
  assert.match(inside.stdout, /^keep 1 worktree: it is the worktree of the current directory$/m)
  assert.match(inside.stdout, /^keep 1 worktree: it is locked$/m)

  mkdirSync(join(repo.base, 'proc', '999'))
  writeFileSync(join(repo.base, 'proc', '999', 'cmdline'), `node\0${trees['11-used'].path}/a.js\0`)
  const used = cli(repo, gh, ['--remove'])
  assert.match(used.stdout, /^keep 1 worktree: in use by a process$/m)
  assert.ok(existsSync(trees['11-used'].path))
})

test('prints the 3 largest prefixes and one line of reasons for the temporary folders', { timeout: 120_000 }, () => {
  const repo = makeRepo([])
  const tmp = join(repo.base, 'tmp')
  mkdirSync(tmp)
  for (const [index, prefix] of ['wishem-a', 'wishem-b', 'wishem-c', 'wishem-d'].entries()) {
    for (let n = 0; n <= index; n++) oldFolder(tmp, `${prefix}-aaaaa${n}`)
  }
  for (const name of ['wishem-young-aaaaaa', 'wishem-young-bbbbbb']) oldFolder(tmp, name, 0.5)
  for (const [pid, name] of [
    [998, 'wishem-used-aaaaaa'],
    [999, 'wishem-used-bbbbbb'],
  ]) {
    mkdirSync(join(repo.base, 'proc', String(pid)), { recursive: true })
    writeFileSync(join(repo.base, 'proc', String(pid), 'cmdline'), `node\0${oldFolder(tmp, name)}\0`)
  }

  const listed = cli(repo, fakeGh({}))
  assert.equal(listed.status, 0, listed.stderr)
  assert.deepEqual(listed.stdout.trimEnd().split('\n'), [
    `would remove 10 temporary folders of ${tmp}`,
    '  most: 4 wishem-d, 3 wishem-c, 2 wishem-b',
    'keep temporary folders: 2 in use by a process; 2 changed less than 2 hours ago',
    'would remove 0 worktrees',
  ])
})

test('refuses an argument that it does not know', () => {
  const result = spawnSync(process.execPath, [script, '--force'], { encoding: 'utf8', timeout: 10_000 })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /usage/)
})
