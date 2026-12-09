// Usage: node --test work-lib.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
      { number: 43, title: 'Released', description: 'Marker issue: #1634', open_issues: 3, closed_issues: 2 },
      { number: 39, title: 'Held', description: 'Marker issue: #1451', open_issues: 1, closed_issues: 0 },
      { number: 32, title: 'Paused', description: 'Marker issue: #1072', open_issues: 1, closed_issues: 4 },
    ],
    openIssues: [
      { number: 1636, title: 'Panel', milestone: { number: 43, title: 'Released' } },
      { number: 1638, title: 'Plan only', milestone: { number: 43, title: 'Released' } },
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
    ready: [1634, 1072],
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
    work.milestones.map((m) => [m.number, m.state, m.done, m.progress, m.todo]),
    [
      [43, 'progress', 2, 2, 1],
      [39, 'held', 0, 0, 1],
      [32, 'paused', 4, 0, 1],
    ],
  )
  assert.deepEqual(
    work.closed.map((issue) => issue.number),
    [2, 1],
  )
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
  const flagged = { ...issue(done, hours(7), null), flags: ['DONE-NOT-LANDED'], active: false }
  const lines = snapshotLines(
    { at: now, current: [flagged, { ...flagged, number: 976, flags: [] }], leftovers: ['old'] },
    { now, max: 5 },
  )
  assert.match(lines[0], /2 issues in work, 0 active, 1 flagged, 1 worktrees with no open issue/)
  assert.equal(lines[1], '- DONE-NOT-LANDED #975 Cache (tasks 1/1, last commit 7 h, no PR)')
  assert.equal(snapshotLines(null)[0].startsWith('WORK: no snapshot'), true)
})

test('work: a build writes the snapshot, uses the GitHub cache, and lists leftover worktrees', async () => {
  const { buildSnapshot, readSnapshot } = await import('./work-lib.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'work-'))
  const repoDir = mkdtempSync(join(tmpdir(), 'repo-'))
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
      ready: [],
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
