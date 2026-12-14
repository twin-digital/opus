// Usage: node --test limit-stops.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'

const SCRIPT = join(import.meta.dirname, 'limit-stops.mjs')
const AFTER = '2026-12-13T00:00:00Z'
const LIMIT = "You've hit your weekly limit · resets 5pm (UTC)"

const root = realpathSync(mkdtempSync(join(tmpdir(), 'limit-stops-')))
after(() => rmSync(root, { recursive: true, force: true }))

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 20_000,
  })
const put = (path, text) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

// A repository with a remote and one worktree for each name.
const repo = join(root, 'repo')
const remote = join(root, 'remote.git')
mkdirSync(repo)
git(root, 'init', '--bare', '-q', remote)
git(repo, 'init', '-q', '-b', 'main')
put(join(repo, 'a.txt'), 'a\n')
git(repo, 'add', 'a.txt')
git(repo, 'commit', '-qm', 'base')
git(repo, 'remote', 'add', 'origin', remote)
git(repo, 'push', '-q', 'origin', 'main')
const worktree = (name) => {
  const path = join(repo, '.claude', 'worktrees', name)
  git(repo, 'worktree', 'add', '-q', '-b', name, path, 'main')
  return path
}
const dirty = worktree('11-dirty')
put(join(dirty, 'b.txt'), 'b\n')
git(dirty, 'add', 'b.txt')
git(dirty, 'commit', '-qm', 'not pushed work')
put(join(dirty, 'a.txt'), 'changed\n')
put(join(dirty, 'new.test.mjs'), 'x\n')
const clean = worktree('12-clean')

const limitLine = (time, cwd, text = LIMIT, model = '<synthetic>') => ({
  type: 'assistant',
  timestamp: time,
  cwd,
  isApiErrorMessage: true,
  message: { model, content: [{ type: 'text', text }] },
})
const workLine = (time, cwd, input) => ({
  type: 'assistant',
  timestamp: time,
  cwd,
  message: { model: 'claude-sonnet', content: [{ type: 'tool_use', name: 'Bash', input }] },
})

const projects = join(root, 'projects')
const project = join(projects, '-workspace-opus')
const transcript = (path, lines, meta) => {
  put(path, lines.map((line) => (typeof line === 'string' ? line : JSON.stringify(line))).join('\n') + '\n')
  if (meta) put(path.replace(/\.jsonl$/, '.meta.json'), JSON.stringify(meta))
}
const sub = (id, lines, description) =>
  transcript(join(project, 's1', 'subagents', `agent-${id}.jsonl`), lines, { description })

// A lead session with the message, and subagents with and without it.
transcript(join(project, 's1.jsonl'), [
  'not JSON',
  workLine('2026-12-13T00:50:00Z', repo, { command: `git -C ${clean} status` }),
  limitLine('2026-12-13T00:51:00Z', repo),
  workLine('2026-12-13T01:00:00Z', clean, {}),
])
sub('dirty', [workLine('2026-12-13T00:50:00Z', dirty, {}), limitLine('2026-12-13T00:52:00Z', dirty)], 'Fix #11')
sub(
  'bypath',
  [
    workLine('2026-12-13T00:50:00Z', repo, { command: `git -C ${clean} status` }),
    limitLine('2026-12-13T00:53:00Z', repo),
  ],
  'Plan #12',
)
sub('early', [limitLine('2026-12-12T23:00:00Z', dirty)], 'Before the time')
sub('none', [workLine('2026-12-13T00:50:00Z', dirty, {})], 'No message')
sub('quote', [limitLine('2026-12-13T00:54:00Z', dirty, LIMIT, 'claude-sonnet')], 'Quotes the message')
sub('other', [limitLine('2026-12-13T00:54:00Z', dirty, "You've hit your session limit · resets 5pm")], 'Other limit')
sub('gone', [limitLine('2026-12-13T00:55:00Z', join(repo, '.claude', 'worktrees', '13-gone'))], 'Gate #13')

// A subagent that goes on in a different worktree after its limit message.
sub(
  'resumed',
  [
    limitLine('2026-12-13T00:56:00Z', clean),
    workLine('2026-12-13T01:00:00Z', dirty, { command: `git -C ${dirty} status` }),
    limitLine('2026-12-13T01:01:00Z', dirty),
  ],
  'Fix #14',
)

// Projects with a given number of stopped subagents.
const crowd = (count) => {
  const folder = join(root, `crowd-${count}`)
  transcript(join(folder, 's2.jsonl'), [])
  for (let i = 0; i < count; i++) {
    const id = String(i).padStart(2, '0')
    transcript(join(folder, 's2', 'subagents', `agent-${id}.jsonl`), [limitLine('2026-12-13T00:52:00Z', repo)])
  }
  return folder
}

const state = join(root, 'state')
const run = (...args) =>
  spawnSync(process.execPath, [SCRIPT, ...args], {
    env: { ...env, WISHEM_PROJECTS_DIR: projects, WISHEM_STATE_DIR: state },
    encoding: 'utf8',
    timeout: 30_000,
  })
const lineOf = (lines, id) => lines.find((line) => line.startsWith(`${id} |`))

test('lists each session with the weekly-limit message after the time, then the count', () => {
  const { status, stdout, stderr } = run('--after', AFTER)
  assert.equal(status, 0, stderr)
  const lines = stdout.trimEnd().split('\n')
  assert.deepEqual(
    lines.slice(0, -1).map((line) => line.split(' |')[0]),
    ['s1', 'bypath', 'dirty', 'gone', 'resumed'],
  )
  assert.equal(lines.at(-1), '5 agent(s) stopped at the weekly limit after 2026-12-13T00:00:00.000Z')
  assert.equal(lineOf(lines, 's1'), 's1 | main session | worktree -')
  assert.match(
    lineOf(lines, 'dirty'),
    new RegExp(
      `^dirty \\| Fix #11 \\| worktree ${dirty} \\| branch 11-dirty \\| uncommitted 2: a\\.txt, new\\.test\\.mjs \\| unpushed 1: [0-9a-f]+ not pushed work$`,
    ),
  )
  assert.equal(
    lineOf(lines, 'bypath'),
    `bypath | Plan #12 | worktree ${clean} | branch 12-clean | uncommitted 0 | unpushed 0`,
  )
  assert.equal(
    lineOf(lines, 'gone'),
    `gone | Gate #13 | worktree ${join(repo, '.claude', 'worktrees', '13-gone')} (gone)`,
  )
})

test('changes nothing in a worktree', () => {
  const index = join(repo, '.git', 'worktrees', '11-dirty', 'index')
  // A new mtime makes a plain `git status` write the index again.
  utimesSync(join(dirty, 'b.txt'), new Date(0), new Date(0))
  const before = [readFileSync(index), statSync(index).mtimeMs, git(dirty, 'rev-parse', 'HEAD')]
  assert.equal(run('--after', AFTER).status, 0)
  assert.deepEqual([readFileSync(index), statSync(index).mtimeMs, git(dirty, 'rev-parse', 'HEAD')], before)
})

test('writes only the count when no session has the message', () => {
  const { status, stdout } = run('--after', '2026-12-14T00:00:00Z')
  assert.equal(status, 0)
  assert.equal(stdout, '0 agent(s) stopped at the weekly limit after 2026-12-14T00:00:00.000Z\n')
})

test('refuses wrong arguments and a project folder that does not exist', () => {
  for (const args of [[], ['--after'], ['--after', 'yesterday'], ['--since', AFTER]]) {
    const { status, stderr } = run(...args)
    assert.equal(status, 2, args.join(' '))
    assert.match(stderr, /^usage: /)
  }
  const { status, stderr } = run('--after', AFTER, '--project', join(root, 'absent'))
  assert.equal(status, 1)
  assert.match(stderr, /^limit-stops: no project folder /)
})

test('keeps the worktree that a subagent had at the limit message', () => {
  const lines = run('--after', AFTER).stdout.split('\n')
  assert.equal(
    lineOf(lines, 'resumed'),
    `resumed | Fix #14 | worktree ${clean} | branch 12-clean | uncommitted 0 | unpushed 0`,
  )
})

test('gives a main session no worktree from a tool input', () => {
  const lines = run('--after', AFTER).stdout.split('\n')
  assert.equal(lineOf(lines, 's1'), 's1 | main session | worktree -')
})

test('prints at most 10 lines and writes each line to a report file', () => {
  const { status, stdout, stderr } = run('--after', AFTER, '--project', crowd(12))
  assert.equal(status, 0, stderr)
  const lines = stdout.trimEnd().split('\n')
  assert.equal(lines.length, 10)
  const file = /^\(\+4 more in (.+)\)$/.exec(lines[8])?.[1]
  assert.ok(file, lines[8])
  assert.equal(dirname(file), join(state, 'reports'))
  assert.match(file, /\/limit-stops-[\w.-]+\.txt$/)
  assert.match(lines[9], /^12 agent\(s\) stopped/)
  const written = readFileSync(file, 'utf8').trimEnd().split('\n')
  assert.equal(written.length, 13)
  assert.deepEqual(written.slice(0, 8), lines.slice(0, 8))
  assert.equal(written.at(-1), lines[9])
})

test('prints 9 agent lines with no line for more', () => {
  rmSync(state, { recursive: true, force: true })
  const lines = run('--after', AFTER, '--project', crowd(9)).stdout.trimEnd().split('\n')
  assert.equal(lines.length, 10)
  assert.ok(!lines.some((line) => line.startsWith('(+')))
  assert.equal(readdirSync(join(state, 'reports')).length, 1)
})
