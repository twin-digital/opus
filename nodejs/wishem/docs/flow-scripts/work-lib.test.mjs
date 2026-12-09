// Usage: node --test work-lib.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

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
  assert.deepEqual(flagsFor({ ...issue(done, hours(7), null), mergedPulls: [{ number: 1566 }] }, now), ['MERGED-OPEN'])
  assert.deepEqual(flagsFor({ ...issue(done, hours(1), null), mergedPulls: [{ number: 1566 }] }, now), [])
  assert.deepEqual(flagsFor({ ...issue(open, hours(7), open[0]), mergedPulls: [{ number: 1566 }] }, now), [])
  const flagged = { ...issue(done, hours(7), null), flags: ['DONE-NOT-LANDED'], active: false }
  const milestones = [{ number: 45, title: 'Work', open: 1 }]
  const lines = snapshotLines(
    { at: now, current: [flagged, { ...flagged, number: 976, flags: [] }], leftovers: ['old'], milestones },
    { now, max: 5, control: { released: [45], order: [], paused: { 45: {} } } },
  )
  assert.match(lines[0], /2 issues in work, 0 active, 1 flagged, 1 worktrees with no open issue/)
  assert.equal(lines[1], 'Milestone order: M45 Work (paused: M45)')
  assert.equal(lines[2], '- DONE-NOT-LANDED #975 Cache (tasks 1/1, last commit 7 h, no PR)')
  assert.equal(snapshotLines(null)[0].startsWith('WORK: no snapshot'), true)
  const faulted = snapshotLines(
    { at: now, current: [], leftovers: [], milestones },
    { now, controlError: 'milestones.json: not JSON: x' },
  )
  assert.match(faulted[1], /^ALERT milestone order unknown: milestones\.json: not JSON: x\. Start no new work/)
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
  assert.equal(lines.length, 5)
  assert.match(lines[2], /^- STALE #1 T \(no tasks\.md, last commit 0 h, PR #5 #6\)$/)
  assert.equal(lines[4], '- 2 more flagged: node work-state.mjs lines --max 100')
  assert.equal(snapshotLines(snapshot, { now, max: 4 }).length, 6)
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
