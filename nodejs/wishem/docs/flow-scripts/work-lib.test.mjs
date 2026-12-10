// Usage: node --test work-lib.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_LIMITS } from './limits.mjs'

test('work: tasks.md gives the state of each task and the current task', async () => {
  const { parseTasks, taskSummary } = await import('./work-lib.mjs')
  const tasks = parseTasks(
    '# Tasks\n\n## Task 1: First\n\n- [x] 1.1 a\n- [x] 1.2 b\n\n## Task 2: Second\n\n- [x] 2.1 a\n- [ ] 2.2 b\n\n## Task 3: Third\n\n- [ ] 3.1 a\n\n## Workflow follow-up\n\n- [ ] not a task\n',
  )
  assert.deepEqual(
    tasks.map((task) => [task.n, task.title, task.done, task.total, task.state]),
    [
      ['1', 'First', 2, 2, 'done'],
      ['2', 'Second', 1, 2, 'progress'],
      ['3', 'Third', 0, 1, 'todo'],
    ],
  )
  const summary = taskSummary(tasks)
  assert.deepEqual([summary.done, summary.progress, summary.todo, summary.current.n], [1, 1, 1, '2'])
  assert.equal(taskSummary(tasks.slice(0, 1)).current, null)
})

test('work: issue numbers come from branch names and from the closing words of a pull request', async () => {
  const { issueNumbers, pullIssues } = await import('./work-lib.mjs')
  assert.deepEqual(issueNumbers('1636-problems-panel'), [1636])
  assert.deepEqual(issueNumbers('flow/1771-land-watches-main-run'), [1771])
  assert.deepEqual(issueNumbers('tmp-1199-s2'), [1199])
  assert.deepEqual(issueNumbers('agent-a0ad7353aaf6c0cb5'), [])
  assert.deepEqual(issueNumbers('flow/c089-ack-refusal'), [])
  assert.deepEqual(
    pullIssues({ head: 'docs/x', body: 'Closes #713\nPart of #521\nFixes #12345' }).sort((a, b) => a - b),
    [713, 12345],
  )
})

test('work: an issue with a worktree is in work, and its milestone counts it', async () => {
  const { buildWork } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const tasks = [
    { n: '1', title: 'A', done: 1, total: 1, state: 'done' },
    { n: '2', title: 'B', done: 0, total: 2, state: 'todo' },
  ]
  const work = buildWork({
    now,
    milestones: [
      { number: 43, title: 'Released', description: 'Marker issue: #1634', open_issues: 4, closed_issues: 2 },
      { number: 39, title: 'Held', description: 'Marker issue: #1451', open_issues: 1, closed_issues: 0 },
      { number: 32, title: 'Paused', description: 'Marker issue: #1072', open_issues: 1, closed_issues: 4 },
    ],
    openIssues: [
      { number: 1636, title: 'Panel', milestone: { number: 43, title: 'Released' } },
      { number: 1638, title: 'Plan only', milestone: { number: 43, title: 'Released' } },
      { number: 1634, title: 'Marker', milestone: { number: 43, title: 'Released' } },
      { number: 1072, title: 'Marker only', milestone: { number: 32, title: 'Paused' } },
      { number: 149, title: 'Other work', milestone: null },
    ],
    closedIssues: [
      { number: 1, title: 'Old', closed_at: '2026-12-01T00:00:00Z' },
      { number: 2, title: 'New', closed_at: '2026-12-08T00:00:00Z', state_reason: 'completed' },
    ],
    pulls: [
      { number: 1648, title: 'plan', draft: true, head: '1638-view-problems', body: '' },
      { number: 216, title: 'x', head: '149-preview', body: '' },
    ],
    worktrees: [
      {
        name: '1636-problems-panel',
        branch: '1636-problems-panel',
        commitMs: now - 3_600_000,
        changes: [{ name: '1636-problems-panel', tasks }],
      },
      { name: 'agent-a1', branch: null, commitMs: now - 60_000, changes: [{ name: '1636-problems-panel', tasks: [] }] },
      { name: '975-old', branch: '975-old', commitMs: now, changes: [] },
    ],
  })
  assert.deepEqual(
    work.current.map((issue) => issue.number),
    [1636, 1638],
  )
  const panel = work.current[0]
  assert.equal(panel.active, true)
  assert.equal(panel.worktrees, 2)
  assert.equal(panel.summary.current.n, '2')
  assert.equal(work.current[1].summary, null)
  assert.deepEqual(
    work.current[1].pulls.map((pull) => pull.number),
    [1648],
  )
  assert.deepEqual(
    work.milestones.map((m) => [m.number, m.done, m.progress, m.todo]),
    [
      [43, 2, 2, 1],
      [39, 0, 0, 1],
      [32, 4, 0, 0],
    ],
  )
  assert.deepEqual(
    work.closed.map((issue) => issue.number),
    [2, 1],
  )
  assert.deepEqual(
    work.milestones[0].issues.map((issue) => [issue.number, issue.state]),
    [
      [1636, 'progress'],
      [1638, 'progress'],
    ],
  )
  assert.deepEqual(work.milestones[2].issues, [])
})

test('work: the open issues of a milestone are in build order', async () => {
  const { buildWork } = await import('./work-lib.mjs')
  const m = { number: 9, title: 'M', description: 'Marker issue: #100', open_issues: 5, closed_issues: 0 }
  const issue = (number, extra) => ({ number, title: `i${number}`, milestone: { number: 9, title: 'M' }, ...extra })
  const work = buildWork({
    milestones: [m],
    openIssues: [issue(100), issue(5, { blockedBy: 1 }), issue(7), issue(8, { blocking: 2 }), issue(6)],
    worktrees: [{ name: '0006-x', branch: '0006-x', commitMs: 1, changes: [] }],
  })
  assert.deepEqual(
    work.milestones[0].issues.map((item) => item.number),
    [6, 8, 7, 5],
  )
  assert.equal(work.milestones[0].issues[0].state, 'progress')
})

test('work: an issue with an open blocker is blocked, not in progress, and started issues sort first', async () => {
  const { buildWork } = await import('./work-lib.mjs')
  const m = { number: 9, title: 'M', description: 'Marker issue: #100', open_issues: 4, closed_issues: 0 }
  const issue = (number, extra) => ({ number, title: `i${number}`, milestone: { number: 9, title: 'M' }, ...extra })
  const work = buildWork({
    milestones: [m],
    openIssues: [issue(100), issue(5, { blockedBy: 1 }), issue(7), issue(8), issue(6, { blockedBy: 1 })],
    worktrees: [
      { name: '0006-x', branch: '0006-x', commitMs: 1, changes: [] },
      { name: '0008-x', branch: '0008-x', commitMs: 1, changes: [] },
    ],
  })
  const [milestone] = work.milestones
  assert.deepEqual(
    milestone.issues.map((item) => [item.number, item.state, item.started]),
    [
      [8, 'progress', true],
      [7, 'todo', false],
      [6, 'blocked', true],
      [5, 'blocked', false],
    ],
  )
  assert.equal(milestone.progress, 1)
})

test('work: the flags of an issue, and the snapshot lines', async () => {
  const { flagsFor, snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const hours = (n) => now - n * 3_600_000
  const done = [{ n: '1', title: 'A', done: 1, total: 1, state: 'done' }]
  const open = [{ n: '1', title: 'A', done: 0, total: 1, state: 'todo' }]
  const issue = (tasks, lastMs, current) => ({
    number: 975,
    title: 'Cache',
    tasks,
    lastMs,
    summary: tasks.length ? { done: 1, current } : null,
    pulls: [],
  })
  assert.deepEqual(flagsFor(issue(done, hours(7), null), now), ['DONE-NOT-LANDED'])
  assert.deepEqual(flagsFor(issue(done, hours(5), null), now), [])
  assert.deepEqual(flagsFor(issue(open, hours(25), open[0]), now), ['STALE'])
  assert.deepEqual(flagsFor(issue(open, hours(23), open[0]), now), [])
  assert.deepEqual(flagsFor(issue([], null, null), now), [])
  assert.deepEqual(flagsFor({ ...issue(done, hours(7), null), mergedPulls: [{ number: 1566 }] }, now), [
    'MERGED-STILL-QUEUED',
  ])
  assert.deepEqual(flagsFor({ ...issue(done, hours(1), null), mergedPulls: [{ number: 1566 }] }, now), [])
  assert.deepEqual(flagsFor({ ...issue(open, hours(7), open[0]), mergedPulls: [{ number: 1566 }] }, now), [])
  const flagged = { ...issue(done, hours(7), null), flags: ['DONE-NOT-LANDED'], active: false }
  const milestones = [{ number: 45, title: 'Work', open: 1 }]
  const lines = snapshotLines(
    { at: now, current: [flagged, { ...flagged, number: 976, flags: [] }], leftovers: ['old'], milestones },
    { now, max: 5, control: { released: [45], order: [], paused: { 45: {} } } },
  )
  assert.match(lines[0], /2 issues in work, 0 active, 1 flagged, 1 worktrees with no open issue/)
  assert.equal(lines[2], 'Milestone order: M45 Work (paused: M45)')
  assert.equal(lines[3], '- DONE-NOT-LANDED #975 Cache (tasks 1/1, last commit 7 h, no PR)')
  assert.equal(snapshotLines(null)[0].startsWith('WORK: no snapshot'), true)
  const faulted = snapshotLines(
    { at: now, current: [], leftovers: [], milestones },
    { now, controlError: 'milestones.json: not JSON: x' },
  )
  assert.match(faulted[2], /^ALERT milestone order unknown: milestones\.json: not JSON: x\. Start no new work/)
})

test('work: a build writes the snapshot, uses the GitHub cache, and lists leftover worktrees', async (t) => {
  const { buildSnapshot, readSnapshot } = await import('./work-lib.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  const repoDir = mkdtempSync(join(tmpdir(), 'repo-'))
  t.after(() => {
    rmSync(dir, { recursive: true, force: true })
    rmSync(repoDir, { recursive: true, force: true })
  })
  spawnSync('git', ['init', '-q', repoDir])
  spawnSync('git', [
    '-C',
    repoDir,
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
  for (const name of ['1636-panel', '1200-old'])
    spawnSync('git', ['-C', repoDir, 'worktree', 'add', '-q', '-b', name, join(repoDir, '.claude', 'worktrees', name)])
  let calls = 0
  const fetchGithub = async () => {
    calls++
    return {
      milestones: [],
      openIssues: [{ number: 1636, title: 'Panel', milestone: null }],
      closedIssues: [],
      pulls: [],
    }
  }
  const first = await buildSnapshot({ dir, repoDir, fetchGithub })
  await buildSnapshot({ dir, repoDir, fetchGithub })
  assert.equal(calls, 1)
  assert.deepEqual(
    first.current.map((issue) => issue.number),
    [1636],
  )
  assert.deepEqual(first.leftovers, ['1200-old'])
  assert.deepEqual(
    readSnapshot(dir).current.map((issue) => issue.number),
    [1636],
  )
  await buildSnapshot({ dir, repoDir, fetchGithub, githubMaxAgeMs: 0, now: Date.now() + 1 })
  assert.equal(calls, 2)
})

test('work: DONE-NOT-LANDED does not depend on a pull request', async () => {
  const { flagsFor } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const done = [{ n: '1', title: 'A', done: 1, total: 1, state: 'done' }]
  const issue = { number: 9, tasks: done, summary: { done: 1, current: null }, lastMs: now - 7 * 3_600_000 }
  assert.deepEqual(flagsFor({ ...issue, pulls: [] }, now), ['DONE-NOT-LANDED'])
  assert.deepEqual(flagsFor({ ...issue, pulls: [{ number: 9 }] }, now), ['DONE-NOT-LANDED'])
})

test('work: the lines show at most `max` flagged issues and count the rest', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const flagged = (number) => ({
    number,
    title: 'T',
    flags: ['STALE'],
    tasks: [],
    summary: null,
    lastMs: now,
    pulls: [{ number: 5 }, { number: 6 }],
  })
  const snapshot = { at: now, current: [1, 2, 3, 4].map(flagged), leftovers: [] }
  const lines = snapshotLines(snapshot, { now, max: 2 })
  assert.equal(lines.length, 6)
  assert.match(lines[3], /^- STALE #1 T \(no tasks\.md, last commit 0 h, PR #5 #6\)$/)
  assert.equal(lines[5], '- 2 more flagged: node work-state.mjs lines --max 100')
  assert.equal(snapshotLines(snapshot, { now, max: 4 }).length, 7)
  assert.equal(
    snapshotLines(snapshot, { now, max: 4 }).some((line) => /more flagged/.test(line)),
    false,
  )
})

test('work: the GitHub data is cached for 10 minutes', async () => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  const repoDir = mkdtempSync(join(tmpdir(), 'repo-'))
  try {
    let calls = 0
    const fetchGithub = async () => {
      calls++
      return {}
    }
    const start = Date.parse('2026-12-09T00:00:00Z')
    const minutes = (count) => start + count * 60_000
    await buildSnapshot({ dir, repoDir, fetchGithub, now: start })
    await buildSnapshot({ dir, repoDir, fetchGithub, now: minutes(9) })
    assert.equal(calls, 1)
    await buildSnapshot({ dir, repoDir, fetchGithub, now: minutes(11) })
    assert.equal(calls, 2)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(repoDir, { recursive: true, force: true })
  }
})

test('work: the counts of a milestone leave out a closed marker issue', async () => {
  const { buildWork } = await import('./work-lib.mjs')
  const milestone = { number: 43, title: 'M', description: 'Marker issue: #1634', open_issues: 1, closed_issues: 3 }
  const base = { now: Date.now(), milestones: [milestone], pulls: [], worktrees: [] }
  const issue = (number) => ({ number, title: 'T', milestone: { number: 43, title: 'M' } })
  const closed = buildWork({ ...base, openIssues: [issue(1700)], closedIssues: [issue(1634)] })
  assert.equal(closed.milestones[0].done, 2)
  const other = buildWork({ ...base, openIssues: [issue(1700)], closedIssues: [issue(1701)] })
  assert.equal(other.milestones[0].done, 3)
})

test('work: the call for merged pull requests keeps only the merged ones', async () => {
  const { githubWork } = await import('./work-lib.mjs')
  mkdirSync('.superpowers', { recursive: true })
  const dir = resolve(mkdtempSync(join('.superpowers', 'fake-gh-')))
  const log = join(dir, 'calls.log')
  writeFileSync(
    join(dir, 'gh'),
    `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n')\n`,
  )
  chmodSync(join(dir, 'gh'), 0o755)
  const saved = { PATH: process.env.PATH, WISHEM_NO_GITHUB: process.env.WISHEM_NO_GITHUB }
  delete process.env.WISHEM_NO_GITHUB
  process.env.PATH = `${dir}:${saved.PATH}`
  try {
    await githubWork()
  } finally {
    process.env.PATH = saved.PATH
    if (saved.WISHEM_NO_GITHUB !== undefined) process.env.WISHEM_NO_GITHUB = saved.WISHEM_NO_GITHUB
  }
  const calls = readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  rmSync(dir, { recursive: true, force: true })
  const closedPulls = calls.filter((args) => /pulls\?state=closed/.test(args.join(' ')))
  assert.equal(closedPulls.length, 1)
  assert.match(closedPulls[0][closedPulls[0].indexOf('--jq') + 1], /select\(\.merged_at\)/)
})

test('work: GitHub is read with REST only', async () => {
  const { githubWork } = await import('./work-lib.mjs')
  mkdirSync('.superpowers', { recursive: true })
  const dir = resolve(mkdtempSync(join('.superpowers', 'fake-gh-')))
  const log = join(dir, 'calls.log')
  writeFileSync(
    join(dir, 'gh'),
    `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n')\n`,
  )
  chmodSync(join(dir, 'gh'), 0o755)
  const saved = { PATH: process.env.PATH, WISHEM_NO_GITHUB: process.env.WISHEM_NO_GITHUB }
  delete process.env.WISHEM_NO_GITHUB
  process.env.PATH = `${dir}:${saved.PATH}`
  try {
    await githubWork()
  } finally {
    process.env.PATH = saved.PATH
    if (saved.WISHEM_NO_GITHUB !== undefined) process.env.WISHEM_NO_GITHUB = saved.WISHEM_NO_GITHUB
  }
  const calls = readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  rmSync(dir, { recursive: true, force: true })
  assert.equal(calls.length, 5)
  assert.equal(
    calls.some((args) => args.join(' ').includes('autonomous:ready')),
    false,
  )
  for (const args of calls) {
    assert.equal(args[0], 'api')
    assert.ok(args.includes('-X') && args[args.indexOf('-X') + 1] === 'GET', args.join(' '))
    assert.match(args[args.indexOf('GET') + 1], /^repos\/twin-digital\/opus\//)
    assert.equal(
      args.some((arg) => /graphql/i.test(arg)),
      false,
    )
  }
})

test('work: a milestone has no release of its own; the counts do not depend on a marker issue', async () => {
  const { buildWork } = await import('./work-lib.mjs')
  const milestone = { number: 44, title: 'M', description: '', open_issues: 2, closed_issues: 1 }
  const issue = (number) => ({ number, title: 'T', milestone: { number: 44, title: 'M' } })
  const work = buildWork({
    now: Date.now(),
    milestones: [milestone],
    openIssues: [issue(1), issue(2)],
    pulls: [],
    worktrees: [],
  })
  assert.deepEqual([work.milestones[0].open, work.milestones[0].done, work.milestones[0].marker], [2, 1, null])
  assert.equal('released' in work.milestones[0], false)
})

const gitRepo = (t) => {
  const repoDir = mkdtempSync(join(tmpdir(), 'repo-'))
  t.after(() => rmSync(repoDir, { recursive: true, force: true }))
  spawnSync('git', ['init', '-q', repoDir])
  const commit = [
    '-C',
    repoDir,
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'base',
  ]
  spawnSync('git', commit)
  spawnSync('git', [
    '-C',
    repoDir,
    'worktree',
    'add',
    '-q',
    '-b',
    '1636-panel',
    join(repoDir, '.claude', 'worktrees', '1636-panel'),
  ])
  return repoDir
}
const liveLog = { found: true, session: 'S1', mtimeMs: 0, ended: false, unread: false }
const github = async () => ({
  milestones: [],
  openIssues: [
    { number: 1636, title: 'Panel', milestone: null },
    { number: 1700, title: 'Waits', milestone: null },
  ],
  closedIssues: [],
  pulls: [],
  merged: [],
})

test('work: a build adds the events to the issues, folds earlier days, and keeps an issue with only a wait event', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const now = Date.parse('2026-12-09T12:00:00Z')
  const line = (t, fields) => JSON.stringify({ t, by: 'test', ...fields })
  writeFileSync(
    join(dir, 'events-2026-12-08.jsonl'),
    `${line('2026-12-08T10:00:00Z', { ev: 'dispatched', issue: 1636, agent: 'aa', role: 'implementer', next: 'gate' })}\n`,
  )
  writeFileSync(
    join(dir, 'events-2026-12-09.jsonl'),
    `${line('2026-12-09T11:00:00Z', { ev: 'waiting', issue: 1700, on: '#1636', why: 'slot' })}\n`,
  )
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now, facts: () => liveLog })
  const panel = snapshot.current.find((issue) => issue.number === 1636)
  assert.equal(panel.stage, 'build')
  assert.deepEqual(
    panel.agents.map((agent) => agent.id),
    ['aa'],
  )
  assert.equal(panel.next, 'gate')
  const waits = snapshot.current.find((issue) => issue.number === 1700)
  assert.equal(waits.waiting_on.on, '#1636')
  assert.equal(JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8')).through, '2026-12-08')
})

test('work: a bad event file gives eventsError and still builds the snapshot', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'events-2026-12-09.jsonl'))
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github })
  assert.ok(snapshot.eventsError)
  assert.ok(snapshot.current.length > 0)
})

const rowIssue = (number, flags, now) => ({
  number,
  title: 'A long title of an issue that goes on and on, and on, and on, and on',
  flags,
  stage: 'build',
  agents: [{ role: 'implementer' }],
  next: 'opus final review, then land the pull request',
  tasks: [{}, {}],
  summary: { done: 1, current: {} },
  lastMs: now - 7 * 3_600_000,
  pulls: [{ number: 5 }],
})

test('work: lines with `all` give a full row to at most 8 flagged issues, a token to each other issue, and warn about an old snapshot', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const current = Array.from({ length: 40 }, (_, i) => rowIssue(i + 1, i >= 28 ? ['STALE'] : [], now))
  const control = { order: [], paused: {} }
  const lines = snapshotLines({ at: now - 20 * 60_000, current, leftovers: [] }, { all: true, max: 25, now, control })
  assert.match(lines[0], /^WARNING: the snapshot is 20 min old/)
  assert.ok(lines.length <= 25, `${lines.length} lines`)
  const rows = lines.filter((line) => line.startsWith('- STALE #'))
  assert.equal(rows.length, 8)
  assert.ok(rows.every((row) => row.length <= 80))
  const tokens = lines.filter((line) => line.startsWith('- #'))
  assert.ok(
    tokens.every((line) => line.length <= 100),
    'packed lines have at most 100 characters',
  )
  assert.match(tokens.join(' '), /#1 build #2 build/)
  assert.doesNotMatch(tokens.join(' '), /A long title/)
  assert.equal(lines.at(-1), '- 15 more: node work-state.mjs lines --all --max 100')
  const fresh = snapshotLines({ at: now, current, leftovers: [] }, { all: true, max: 25, now, control })
  assert.doesNotMatch(fresh[0], /WARNING/)
})

test('work: the lines of the resume hook add at most 900 bytes to the old lines', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const control = { order: [], paused: {} }
  const size = (lines) => Buffer.byteLength(lines.join('\n'))
  for (const [count, flagged] of [
    [25, 0],
    [25, 2],
    [25, 8],
    [40, 40],
  ]) {
    const current = Array.from({ length: count }, (_, i) =>
      rowIssue(i + 1, i < flagged ? ['DONE-NOT-LANDED'] : [], now),
    )
    const snapshot = { at: now, current, leftovers: [] }
    const before = size(snapshotLines(snapshot, { max: 8, now, control }))
    const after = size(snapshotLines(snapshot, { all: true, max: 25, now, control }))
    assert.ok(after - before <= 900, `${count} issues, ${flagged} flagged: grows by ${after - before} bytes`)
  }
})

const slotsOf = (over = {}) => {
  const kind = (held, cap, freeMin) => ({
    held,
    cap,
    free: Math.max(0, cap - held),
    freeMin: held < cap ? freeMin : null,
  })
  const unreadClaim = { id: 'u', verdict: 'unread' }
  return {
    kinds: {
      implementation: { ...kind(3, 3, 5), milestones: { none: [unreadClaim] } },
      fable: { ...kind(1, 2, 14), milestones: {} },
      milestone: { ...kind(0, 1, 40), milestones: {} },
      total: { ...kind(6, 9, 22), milestones: {} },
    },
    reconcile: { released: 2, total: 14, rate: 2 / 14, alarm: true, reopened: 1 },
    error: null,
    ...over,
  }
}

test('work: the SLOTS line follows the WORK line in both modes, and says "not built" with no section', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const control = { order: [], paused: {} }
  const base = { at: now, current: [rowIssue(1, [], now)], leftovers: [] }
  for (const all of [false, true]) {
    const lines = snapshotLines({ ...base, slots: slotsOf() }, { all, now, control })
    assert.match(lines[0], /^WORK /)
    assert.equal(
      lines[1],
      'SLOTS impl 3/3, fable 1/2 free 14m, ms 0/1 free 40m, total 6/9 free 22m; unread 1; reconcile 2/14 14% ALARM',
    )
    assert.equal(snapshotLines(base, { all, now, control })[1], 'SLOTS: not built')
  }
})

test('work: the SLOTS line has no alarm below the rate, and no unread or reconcile text when both are 0', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const slots = slotsOf({ reconcile: { released: 1, total: 10, rate: 0.1, alarm: false, reopened: 0 } })
  slots.kinds.implementation.milestones = {}
  const base = { at: now, current: [], leftovers: [] }
  const line = snapshotLines({ ...base, slots }, { now, control: { order: [], paused: {} } })[1]
  assert.equal(line, 'SLOTS impl 3/3, fable 1/2 free 14m, ms 0/1 free 40m, total 6/9 free 22m; reconcile 1/10 10%')
  slots.reconcile = { released: 0, total: 0, rate: 0, alarm: false, reopened: 0 }
  assert.doesNotMatch(snapshotLines({ ...base, slots }, { now, control: { order: [], paused: {} } })[1], /reconcile/)
})

test('work: the SLOTS line has at most 120 bytes in the worst case, and the lines add at most 1 KB with 9 claims, 1 unread, and the alarm', async () => {
  const { snapshotLines } = await import('./work-lib.mjs')
  const now = Date.parse('2026-12-09T12:00:00Z')
  const control = { order: [], paused: {} }
  const kind = (held, cap) => ({ held, cap, free: cap - held, freeMin: 100_000, milestones: {} })
  const worst = slotsOf({
    kinds: {
      implementation: kind(0, 9),
      fable: kind(0, 9),
      milestone: kind(0, 9),
      total: { ...kind(0, 9), milestones: { none: [{ id: 'u', verdict: 'unread' }] } },
    },
    reconcile: { released: 999, total: 999, rate: 1, alarm: true, reopened: 99 },
  })
  const line = snapshotLines({ at: now, current: [], leftovers: [], slots: worst }, { now, control })[1]
  assert.ok(Buffer.byteLength(line) <= 120, `${Buffer.byteLength(line)} bytes: ${line}`)
  const size = (lines) => Buffer.byteLength(lines.join('\n'))
  const claims = Array.from({ length: 9 }, (_, at) => ({ id: `c${at}`, verdict: at === 0 ? 'unread' : 'live' }))
  const slots = slotsOf()
  slots.kinds.total.milestones = { none: claims }
  for (const [count, flagged] of [
    [25, 8],
    [40, 40],
  ]) {
    const current = Array.from({ length: count }, (_, i) =>
      rowIssue(i + 1, i < flagged ? ['DONE-NOT-LANDED'] : [], now),
    )
    const snapshot = { at: now, current, leftovers: [] }
    const before = snapshotLines(snapshot, { max: 8, now, control }).filter((text) => !text.startsWith('SLOTS'))
    const after = snapshotLines({ ...snapshot, slots }, { all: true, max: 25, now, control })
    assert.ok(size(after) - size(before) <= 1024, `${count} issues: grows by ${size(after) - size(before)} bytes`)
  }
})

test(
  'work: watchBuild runs the build at each interval until it stops, and a failing build does not stop it',
  { timeout: 10_000 },
  async () => {
    const { watchBuild } = await import('./work-lib.mjs')
    let runs = 0
    const stop = new AbortController()
    await watchBuild(
      async () => {
        runs++
        if (runs === 1) throw new Error('boom')
        if (runs === 3) stop.abort()
      },
      5,
      stop.signal,
    )
    assert.equal(runs, 3)
  },
)

const claimDir = (t, claims) => {
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const lines = claims.map((fields) => JSON.stringify({ by: 'test', ev: 'dispatched', issue: 1636, ...fields }))
  writeFileSync(join(dir, 'events-2026-12-10.jsonl'), `${lines.join('\n')}\n`)
  return dir
}
const NOW10 = Date.parse('2026-12-10T12:00:00Z')

test('work: a claim with a missed returned event and an ended log is released at the next build', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [{ t: '2026-12-10T11:30:00Z', agent: 'A1', role: 'implementer' }])
  const facts = () => ({ ...liveLog, ended: true })
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10, facts })
  const panel = snapshot.current.find((issue) => issue.number === 1636)
  assert.equal(panel?.agents?.length ?? 0, 0)
  assert.equal(panel?.flags?.includes('AGENT-LOST') ?? false, false)
  const text = readFileSync(join(dir, 'events-2026-12-10.jsonl'), 'utf8')
  assert.match(text, /"ev":"returned","agent":"A1","why":"log ended","by":"reconcile"/)
  await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10 + 60_000, facts })
  assert.equal(readFileSync(join(dir, 'events-2026-12-10.jsonl'), 'utf8'), text)
})

test('work: an unreadable log keeps the claim, sets AGENT-LOST, and writes no event', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [{ t: '2026-12-10T11:30:00Z', agent: 'A1', role: 'implementer' }])
  const before = readFileSync(join(dir, 'events-2026-12-10.jsonl'), 'utf8')
  const facts = () => ({ ...liveLog, unread: true })
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10, facts })
  const panel = snapshot.current.find((issue) => issue.number === 1636)
  assert.equal(panel.agents.length, 1)
  assert.ok(panel.flags.includes('AGENT-LOST'))
  assert.equal(readFileSync(join(dir, 'events-2026-12-10.jsonl'), 'utf8'), before)
})

test('work: a fault of the reconcile sets eventsError and the build goes on', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [{ t: '2026-12-10T11:30:00Z', agent: 'A1', role: 'implementer' }])
  const facts = () => {
    throw new Error('boom')
  }
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10, facts })
  assert.equal(snapshot.eventsError, 'boom')
  assert.equal(snapshot.current.find((issue) => issue.number === 1636).agents.length, 1)
})

test('work: a build writes the section slots and one line in slot-fill.csv for each build', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [
    { t: '2026-12-10T11:55:00Z', agent: 'A1', role: 'implementer', slot: 'implementation', milestone: 30 },
  ])
  const options = {
    dir,
    repoDir: gitRepo(t),
    fetchGithub: github,
    facts: () => liveLog,
    limits: () => ({ limits: DEFAULT_LIMITS, faults: [] }),
  }
  const first = await buildSnapshot({ ...options, now: NOW10 })
  assert.deepEqual(
    [first.slots.kinds.implementation.held, first.slots.kinds.implementation.cap, first.slots.kinds.total.held],
    [1, 3, 1],
  )
  assert.equal(first.slots.kinds.implementation.milestones['30'][0].id, 'A1')
  const second = await buildSnapshot({ ...options, now: NOW10 + 120_000 })
  assert.equal(second.slots.kinds.fable.freeMin, 2)
  const lines = readFileSync(join(dir, 'slot-fill.csv'), 'utf8').trimEnd().split('\n')
  assert.equal(lines.length, 3)
  assert.match(lines[0], /^time,implementation_held/)
  assert.match(lines[1], /^2026-12-10T12:00:00.000Z,1,3,0,2,0,1,1,9$/)
})

test('work: a fault of limits.json gives the defaults and the fault text in slots.error', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [])
  const limits = () => ({
    limits: { caps: { implementers: 3, total: 9, fableSlots: 2, milestoneSlot: 1 } },
    faults: ['caps.total is bad'],
  })
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10, limits })
  assert.equal(snapshot.slots.error, 'caps.total is bad')
})

test('work: a fault of the slot fill file sets eventsError and the build goes on', async (t) => {
  const { buildSnapshot } = await import('./work-lib.mjs')
  const dir = claimDir(t, [])
  mkdirSync(join(dir, 'slot-fill.csv'))
  const snapshot = await buildSnapshot({ dir, repoDir: gitRepo(t), fetchGithub: github, now: NOW10 })
  assert.ok(snapshot.eventsError)
  assert.ok(snapshot.slots)
})
