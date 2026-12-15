// Usage: node --test ui-run-metrics.test.mjs
// No test reads the real state folder, the transcripts, or GitHub.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import {
  agentsOf,
  bugNumbers,
  createCollector,
  dailyRates,
  fixCosts,
  fixOf,
  mainTile,
  partsOf,
  redWindows,
  reworkDaily,
  reworkOf,
  runSeries,
} from './ui-run-metrics.mjs'
import { makeState } from './ui-run-metrics-fixture.mjs'
import { HEADER, parseRows } from './ui-sweep.mjs'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const SHA = 'abc1234def5678abc1234def5678abc1234def56'

/** Makes the rows with `parseRows`. Each item is `[time, result, bug, specs]`. */
const rowsOf = (items) =>
  parseRows(
    [
      HEADER,
      ...items.map(([time, result, bug = '', specs = '']) => `${time},${SHA},${result},${bug},${specs},,5,`),
    ].join('\n'),
  )

test('a failed run with three spec files', () => {
  const runs = runSeries(rowsOf([['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts;b.spec.ts;c.spec.ts']]), NOW)
  assert.deepEqual(runs, [
    {
      time: '2026-12-12T03:00:00Z',
      sha: SHA,
      result: 'fail',
      bug: '2140',
      specs: 3,
      source: 'local',
      failing: ['a.spec.ts', 'b.spec.ts', 'c.spec.ts'],
      parts: [],
    },
  ])
})

test('the spec count has distinct non-empty files', () => {
  const [run] = runSeries(rowsOf([['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts;;a.spec.ts']]), NOW)
  assert.equal(run.specs, 1)
})

test('no rows give an empty series and no days', () => {
  assert.deepEqual(runSeries([], NOW), [])
  assert.deepEqual(dailyRates([]), [])
})

test('a row 15 days old is left out, a row at exactly 14 days and a row 13 days old stay', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-11-27T12:00:00Z', 'pass'],
      ['2026-11-28T12:00:00Z', 'pass'],
      ['2026-11-29T12:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(
    runs.map((run) => run.time),
    ['2026-11-28T12:00:00Z', '2026-11-29T12:00:00Z'],
  )
})

test('a row with no valid time is left out and the series is oldest first', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-11T05:00:00Z', 'pass'],
      ['', 'pass'],
      ['2026-12-10T05:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(
    runs.map((run) => run.time),
    ['2026-12-10T05:00:00Z', '2026-12-11T05:00:00Z'],
  )
})

test('the days option sets the window', () => {
  const rows = rowsOf([
    ['2026-12-05T12:00:00Z', 'pass'],
    ['2026-12-11T12:00:00Z', 'pass'],
  ])
  assert.equal(runSeries(rows, NOW, 3).length, 1)
})

test('one fail and three pass runs on one day give the rate 0.25', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-12T01:00:00Z', 'fail', '2140', 'a.spec.ts'],
      ['2026-12-12T02:00:00Z', 'pass'],
      ['2026-12-12T03:00:00Z', 'pass'],
      ['2026-12-12T04:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(dailyRates(runs), [{ day: '2026-12-12', runs: 4, failed: 1, errors: 0, rate: 0.25 }])
})

test('only error runs give the rate null', () => {
  const runs = runSeries(rowsOf([['2026-12-12T01:00:00Z', 'error']]), NOW)
  assert.deepEqual(dailyRates(runs), [{ day: '2026-12-12', runs: 1, failed: 0, errors: 1, rate: null }])
})

test('1 fail of 3 runs gives 0.333, and error runs stay out of the rate', () => {
  const runs = runSeries(
    rowsOf([
      ['2026-12-11T01:00:00Z', 'fail', '1', 'a.spec.ts'],
      ['2026-12-11T02:00:00Z', 'pass'],
      ['2026-12-11T03:00:00Z', 'pass'],
      ['2026-12-11T04:00:00Z', 'error'],
      ['2026-12-12T01:00:00Z', 'pass'],
    ]),
    NOW,
  )
  assert.deepEqual(dailyRates(runs), [
    { day: '2026-12-11', runs: 4, failed: 1, errors: 1, rate: 0.333 },
    { day: '2026-12-12', runs: 1, failed: 0, errors: 0, rate: 0 },
  ])
})

/** REST shape of `GET issues/<n>`. */
const issueOf = (number, created_at, extra = {}) => ({ number, created_at, state: 'open', closed_at: null, ...extra })
/** REST shape of `GET issues/<n>` for a bug closed as completed after the merges of the tests. */
const doneOf = (number, created_at, extra = {}) =>
  issueOf(number, created_at, {
    state: 'closed',
    state_reason: 'completed',
    closed_at: '2026-12-13T00:00:00Z',
    ...extra,
  })
/** REST shape of a `cross-referenced` timeline event. */
const refOf = (number, merged_at) => ({
  event: 'cross-referenced',
  source: { issue: { number, pull_request: merged_at === undefined ? {} : { merged_at } } },
})

test('fixOf takes the pull request that merged after the bug', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [{ event: 'labeled' }, refOf(2210, '2026-12-12T13:30:00Z')])
  assert.deepEqual(bug, {
    bug: 2200,
    createdAt: '2026-12-12T10:00:00Z',
    state: 'closed',
    closedAt: '2026-12-13T00:00:00Z',
    pr: 2210,
    mergedAt: '2026-12-12T13:30:00Z',
  })
})

test('fixOf with no cross-reference gives no pull request', () => {
  const bug = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [{ event: 'labeled' }])
  assert.equal(bug.pr, null)
  assert.equal(bug.mergedAt, null)
})

test('fixOf leaves out a pull request that is not merged and a cross-reference of an issue', () => {
  const bug = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [
    refOf(2211, null),
    refOf(2212),
    { event: 'cross-referenced', source: { issue: { number: 5 } } },
    { event: 'cross-referenced' },
  ])
  assert.equal(bug.pr, null)
})

test('fixOf with two merged pull requests takes the latest', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [
    refOf(2213, '2026-12-12T15:00:00Z'),
    refOf(2212, '2026-12-12T13:00:00Z'),
  ])
  assert.equal(bug.pr, 2213)
  assert.equal(bug.mergedAt, '2026-12-12T15:00:00Z')
})

test('fixOf leaves out a merge before created_at', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [
    refOf(2209, '2026-12-12T09:00:00Z'),
    refOf(2212, '2026-12-12T13:00:00Z'),
  ])
  assert.equal(bug.pr, 2212)
  assert.equal(fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [refOf(2209, '2026-12-12T09:00:00Z')]).pr, null)
})

test('fixOf of a closed bug with no merge keeps the close time and no pull request', () => {
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z', { state: 'closed', closed_at: '2026-12-12T11:00:00Z' }), [
    { event: 'closed' },
  ])
  assert.deepEqual(bug, {
    bug: 2200,
    createdAt: '2026-12-12T10:00:00Z',
    state: 'closed',
    closedAt: '2026-12-12T11:00:00Z',
    pr: null,
    mergedAt: null,
  })
})

test('fixOf takes the merged pull request that closes the bug, not the earlier plan pull request', () => {
  const plan = { ...refOf(2301, '2026-12-12T11:00:00Z') }
  plan.source.issue.body = 'Plan for #2200. Refs #2200.'
  const fix = refOf(2302, '2026-12-12T15:00:00Z')
  fix.source.issue.body = 'Fixes twin-digital/opus#2200'
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [plan, fix])
  assert.equal(bug.pr, 2302)
  assert.equal(bug.mergedAt, '2026-12-12T15:00:00Z')
  assert.equal(fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [fix, plan]).pr, 2302)
})

test('fixOf closes with a keyword for this bug only, and takes the latest closing pull request', () => {
  const other = refOf(2303, '2026-12-12T16:00:00Z')
  other.source.issue.body = 'Closes #22001'
  const first = refOf(2304, '2026-12-12T12:00:00Z')
  first.source.issue.body = 'Closes #2200'
  const second = refOf(2305, '2026-12-12T14:00:00Z')
  second.source.issue.body = 'resolved: #2200'
  assert.equal(fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [first, second, other]).pr, 2305)
})

test('fixOf with no closing keyword takes the latest merged pull request that names the bug', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [
    refOf(2306, '2026-12-12T11:00:00Z'),
    refOf(2307, '2026-12-12T15:00:00Z'),
    refOf(2308, '2026-12-12T13:00:00Z'),
  ])
  assert.equal(bug.pr, 2307)
})

test('fixOf gives an open bug with no closing pull request no fix', () => {
  const plan = refOf(2320, '2026-12-12T11:00:00Z')
  plan.source.issue.body = 'Plan for #2200. Refs #2200.'
  const bug = fixOf(issueOf(2200, '2026-12-12T10:00:00Z'), [plan])
  assert.equal(bug.pr, null)
  assert.equal(bug.mergedAt, null)
})

test('fixOf gives a bug closed as not planned no fix from a naming pull request', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z', { state_reason: 'not_planned' }), [
    refOf(2321, '2026-12-12T11:00:00Z'),
  ])
  assert.equal(bug.pr, null)
})

test('fixOf leaves out a naming pull request merged after closed_at', () => {
  const bug = fixOf(doneOf(2200, '2026-12-12T10:00:00Z', { closed_at: '2026-12-12T14:00:00Z' }), [
    refOf(2322, '2026-12-12T13:00:00Z'),
    refOf(2323, '2026-12-12T16:00:00Z'),
  ])
  assert.equal(bug.pr, 2322)
})

test('fixOf accepts the closing keyword with the URL form and not with another repository', () => {
  const url = refOf(2324, '2026-12-12T12:00:00Z')
  url.source.issue.body = 'Closes https://github.com/twin-digital/opus/issues/2200'
  const own = refOf(2325, '2026-12-12T13:00:00Z')
  own.source.issue.body = 'Fixes twin-digital/opus#2200'
  const foreign = refOf(2326, '2026-12-12T14:00:00Z')
  foreign.source.issue.body = 'Closes other/repo#2200'
  const issue = issueOf(2200, '2026-12-12T10:00:00Z')
  assert.equal(fixOf(issue, [url]).pr, 2324)
  assert.equal(fixOf(issue, [own]).pr, 2325)
  assert.equal(fixOf(issue, [foreign]).pr, null)
})

const fixed = fixOf(doneOf(2200, '2026-12-12T10:00:00Z'), [refOf(2210, '2026-12-12T13:30:00Z')])
const open = fixOf(issueOf(2201, '2026-12-12T12:00:00Z'), [])
const unknown = {
  bug: 2202,
  createdAt: null,
  state: 'unknown',
  closedAt: null,
  pr: null,
  mergedAt: null,
}

test('a fixed bug has 3.5 hours and its units', () => {
  const [fix] = fixCosts([fixed], [{ key: '2200', weighted: 4.1234 }], NOW)
  assert.deepEqual(fix, { ...fixed, hours: 3.5, openHours: null, units: 4.12 })
})

test('an open bug has no fix hours and the hours up to now', () => {
  const [fix] = fixCosts([open], [{ key: '2200', weighted: 9 }], NOW)
  assert.equal(fix.pr, null)
  assert.equal(fix.hours, null)
  assert.equal(fix.openHours, 0)
  assert.equal(fix.units, 0)
  const [later] = fixCosts([open], [], Date.parse('2026-12-12T15:30:00Z'))
  assert.equal(later.openHours, 3.5)
})

test('hours have one decimal', () => {
  const bug = fixOf(doneOf(1, '2026-12-12T10:00:00Z'), [refOf(2, '2026-12-12T10:20:00Z')])
  assert.equal(fixCosts([bug], [], NOW)[0].hours, 0.3)
})

test('a closed bug with no merge and a bug with no GitHub data have no hours', () => {
  const closed = fixOf(
    issueOf(2203, '2026-12-12T10:00:00Z', { state: 'closed', closed_at: '2026-12-12T11:00:00Z' }),
    [],
  )
  const fixes = fixCosts([closed, unknown], [], NOW)
  assert.deepEqual(
    fixes.map((fix) => [fix.hours, fix.openHours]),
    [
      [null, null],
      [null, null],
    ],
  )
})

test('the units come from the row of the bug number, other rows are left out', () => {
  const fixes = fixCosts(
    [fixed, open],
    [
      { key: 'other', weighted: 7 },
      { key: '2201', weighted: 1.5 },
    ],
    NOW,
  )
  assert.deepEqual(
    fixes.map((fix) => fix.units),
    [0, 1.5],
  )
})

test('the bug numbers come from fail rows with a digits-only bug cell', () => {
  const rows = rowsOf([
    ['2026-12-12T01:00:00Z', 'fail', '2201', 'a.spec.ts'],
    ['2026-12-12T02:00:00Z', 'fail', 'not-filed', 'a.spec.ts'],
    ['2026-12-12T03:00:00Z', 'fail', '', 'a.spec.ts'],
    ['2026-12-12T04:00:00Z', 'pass', '2300'],
    ['2026-12-12T05:00:00Z', 'error', '2301'],
    ['2026-12-12T06:00:00Z', 'fail', '2200', 'a.spec.ts'],
    ['2026-12-12T07:00:00Z', 'fail', '2201', 'a.spec.ts'],
  ])
  assert.deepEqual(bugNumbers(rows), [2201, 2200])
})

const bugOf = (bug, extra = {}) => ({
  bug,
  createdAt: null,
  state: 'open',
  closedAt: null,
  pr: null,
  mergedAt: null,
  ...extra,
})

test('a window ends at the merge of the fix', () => {
  const rows = rowsOf([
    ['2026-12-12T10:00:00Z', 'fail', '2200', 'a.spec.ts'],
    ['2026-12-12T11:00:00Z', 'fail', '2200', 'b.spec.ts;a.spec.ts'],
  ])
  const windows = redWindows(rows, [bugOf(2200, { mergedAt: '2026-12-12T13:30:00Z' })], NOW)
  assert.deepEqual(windows, [
    {
      bug: 2200,
      start: '2026-12-12T10:00:00Z',
      end: '2026-12-12T13:30:00Z',
      open: false,
      specs: ['a.spec.ts', 'b.spec.ts'],
    },
  ])
})

test('a closed bug with no fix ends at its close', () => {
  const rows = rowsOf([['2026-12-12T10:00:00Z', 'fail', '2200', 'a.spec.ts']])
  const [window] = redWindows(rows, [bugOf(2200, { state: 'closed', closedAt: '2026-12-12T12:00:00Z' })], NOW)
  assert.equal(window.end, '2026-12-12T12:00:00Z')
  assert.equal(window.open, false)
})

test('an open bug and a bug with no GitHub data end now', () => {
  const rows = rowsOf([
    ['2026-12-12T10:00:00Z', 'fail', '2200', 'a.spec.ts'],
    ['2026-12-12T10:30:00Z', 'fail', '2201', 'a.spec.ts'],
  ])
  const windows = redWindows(rows, [bugOf(2200)], NOW)
  assert.deepEqual(
    windows.map((w) => [w.bug, w.end, w.open]),
    [
      [2200, new Date(NOW).toISOString(), true],
      [2201, new Date(NOW).toISOString(), true],
    ],
  )
})

test('a fail row and a part with only the part id give no rework', () => {
  const rows = rowsOf([['2026-12-12T10:00:00Z', 'fail', '2200', 'ui']])
  const [window] = redWindows(rows, [bugOf(2200)], NOW)
  assert.deepEqual(window.specs, [])
  const parts = partsOf([receipt([part('1850-x', 'failed')])], () => ['ui'])
  assert.deepEqual(parts[0].specs, [])
  assert.deepEqual(reworkOf([window], parts, []), [])
})

const receipt = (parts) => ({ parts })
const part = (worktree, result, extra = {}) => ({
  kind: 'ui',
  result,
  worktree: `/workspace/opus/.claude/worktrees/${worktree}`,
  start: '2026-12-12T11:00:00Z',
  durationMs: 600_000,
  log: '/x.log',
  ...extra,
})

test('partsOf keeps the failed UI parts with a change number', () => {
  const parts = partsOf(
    [
      receipt([
        part('2150-x', 'failed'),
        part('ui-sweep', 'failed'),
        part('2151-y', 'passed'),
        part('2152-z', 'failed', { kind: 'unit' }),
      ]),
    ],
    () => ['a.spec.ts'],
  )
  assert.deepEqual(parts, [{ change: 2150, start: '2026-12-12T11:00:00Z', minutes: 10, specs: ['a.spec.ts'] }])
})

test('partsOf gives 0 minutes and an errors line for a durationMs that is not a number', () => {
  const errors = []
  const parts = partsOf(
    [receipt([part('2150-x', 'failed', { durationMs: 'abc' }), part('2151-y', 'failed', { durationMs: null })])],
    () => [],
    errors,
  )
  assert.deepEqual(
    parts.map((entry) => entry.minutes),
    [0, 0],
  )
  assert.equal(errors.length, 2)
  assert.match(errors[0], /2150-x.*durationMs is not a number/)
})

test('partsOf with no durationMs gives 0 minutes and no errors line', () => {
  const errors = []
  const parts = partsOf([receipt([part('2150-x', 'failed', { durationMs: undefined })])], () => [], errors)
  assert.equal(parts[0].minutes, 0)
  assert.deepEqual(errors, [])
})

test('partsOf keeps a part of the bug change (reworkOf leaves it out)', () => {
  const parts = partsOf([receipt([part('2200-fix', 'failed')])], () => [])
  assert.equal(parts[0].change, 2200)
})

const events = [
  { ev: 'dispatched', agent: 'g1', role: 'gate-runner', issue: 2058 },
  { ev: 'dispatched', agent: 'f1', role: 'fixer', issue: 1583 },
  { ev: 'dispatched', agent: 'r1', role: 'reviewer', issue: 2150 },
  { ev: 'dispatched', agent: 'i1', role: 'implementer', issue: 2150 },
  { ev: 'returned', agent: 'g1' },
]
const agentRow = (id, description, first, last, weighted = 2.345) => ({
  key: `s1234567 ${id} ${description}`,
  weighted,
  first,
  last,
})

test('agentsOf keeps gate-runner and fixer agents by their events', () => {
  const agents = agentsOf(
    [
      agentRow('g1', '#2058 gate re-run', '2026-12-12T10:00:00Z', '2026-12-12T10:30:00Z'),
      agentRow('f1', '#1583 fixer: findings of the final review', '2026-12-12T11:00:00Z', '2026-12-12T12:00:00Z'),
      agentRow('r1', '#2150 re-review of the fix', '2026-12-12T11:00:00Z', '2026-12-12T12:00:00Z'),
      agentRow('i1', '#2150 implementer', '2026-12-12T11:00:00Z', '2026-12-12T12:00:00Z'),
      agentRow('x1', '#2150 gate no event', '2026-12-12T11:00:00Z', '2026-12-12T12:00:00Z'),
    ],
    events,
  )
  assert.deepEqual(
    agents.map((a) => [a.change, a.role, a.key.split(' ')[1], a.units]),
    [
      [2058, 'gate-runner', 'g1', 2.345],
      [1583, 'fixer', 'f1', 2.345],
    ],
  )
})

const win = (bug, start, end, specs = ['a.spec.ts'], open = false) => ({ bug, start, end, open, specs })
const rpart = (change, start, specs = ['a.spec.ts'], minutes = 10) => ({ change, start, minutes, specs })
const ragent = (change, first, last, units = 1.234, id = 'g1') => ({
  change,
  role: 'gate-runner',
  key: `s1234567 ${id} #${change} gate`,
  first,
  last,
  units,
})

test('reworkOf holds a part and an agent of another change in the window', () => {
  const [entry, ...rest] = reworkOf(
    [win(2200, '2026-12-12T10:00:00Z', '2026-12-12T13:30:00Z')],
    [rpart(2150, '2026-12-12T11:00:00Z')],
    [ragent(2150, '2026-12-12T11:00:00Z', '2026-12-12T11:30:00Z')],
  )
  assert.equal(rest.length, 0)
  assert.equal(entry.bug, 2200)
  assert.equal(entry.change, 2150)
  assert.equal(entry.uiParts, 1)
  assert.equal(entry.uiMinutes, 10)
  assert.equal(entry.minutes, 30)
  assert.equal(entry.units, 1.23)
  assert.equal(entry.agents.length, 1)
  assert.equal(entry.agents[0].minutes, 30)
})

test('reworkOf leaves out another spec, a time outside the window, and the bug change', () => {
  const windows = [win(2200, '2026-12-12T10:00:00Z', '2026-12-12T13:30:00Z')]
  assert.deepEqual(reworkOf(windows, [rpart(2150, '2026-12-12T11:00:00Z', ['z.spec.ts'])], []), [])
  assert.deepEqual(reworkOf(windows, [rpart(2150, '2026-12-12T14:00:00Z')], []), [])
  assert.deepEqual(reworkOf(windows, [rpart(2150, '2026-12-12T13:30:00Z')], []), [])
  assert.deepEqual(reworkOf(windows, [rpart(2200, '2026-12-12T11:00:00Z')], []), [])
})

test('reworkOf cuts the minutes of an agent that starts before the window', () => {
  const [entry] = reworkOf(
    [win(2200, '2026-12-12T10:00:00Z', '2026-12-12T13:30:00Z')],
    [rpart(2150, '2026-12-12T11:00:00Z')],
    [ragent(2150, '2026-12-12T09:00:00Z', '2026-12-12T10:20:00Z')],
  )
  assert.equal(entry.agents[0].minutes, 20)
})

test('reworkOf counts a part and an agent in the open window with the earliest start only', () => {
  const rework = reworkOf(
    [
      win(2201, '2026-12-12T12:00:00Z', '2026-12-12T13:00:00Z', ['a.spec.ts'], true),
      win(2200, '2026-12-12T10:00:00Z', '2026-12-12T13:00:00Z', ['a.spec.ts'], true),
    ],
    [rpart(2150, '2026-12-12T12:30:00Z')],
    [ragent(2150, '2026-12-12T12:10:00Z', '2026-12-12T12:40:00Z')],
  )
  assert.deepEqual(
    rework.map((r) => [r.bug, r.change, r.uiParts, r.agents.length]),
    [[2200, 2150, 1, 1]],
  )
})

test('reworkOf counts a part and an agent in one window once, with two open windows', () => {
  const end = '2026-12-12T13:00:00Z'
  const rework = reworkOf(
    [
      win(2200, '2026-12-12T10:00:00Z', end, ['a.spec.ts'], true),
      win(2201, '2026-12-12T12:00:00Z', end, ['a.spec.ts'], true),
    ],
    [rpart(2150, '2026-12-12T12:30:00Z')],
    [ragent(2150, '2026-12-12T12:10:00Z', '2026-12-12T12:40:00Z')],
  )
  assert.deepEqual(
    rework.map((r) => [r.bug, r.uiParts, r.agents.length]),
    [[2200, 1, 1]],
  )
})

test('reworkDaily sums minutes and units by the UTC day of the first part', () => {
  const entry = (start, minutes, units) => ({
    bug: 1,
    change: 2,
    uiParts: 1,
    uiMinutes: 1,
    agents: [],
    minutes,
    units,
    start,
  })
  assert.deepEqual(
    reworkDaily([
      entry('2026-12-12T01:00:00Z', 20, 3),
      entry('2026-12-12T23:00:00Z', 10, 2),
      entry('2026-12-11T23:59:00Z', 5, 1),
    ]),
    [
      { day: '2026-12-11', minutes: 5, units: 1 },
      { day: '2026-12-12', minutes: 30, units: 5 },
    ],
  )
})

const tileBug = (bug, mergedAt = null) => ({
  bug,
  createdAt: '2026-12-12T09:00:00Z',
  state: 'open',
  closedAt: null,
  pr: mergedAt ? 9 : null,
  mergedAt,
})

test('mainTile is red since the first fail after the last pass, with the bug of the newest fail', () => {
  const rows = rowsOf([
    ['2026-12-12T08:00:00Z', 'pass'],
    ['2026-12-12T10:00:00Z', 'fail', '2200'],
    ['2026-12-12T12:00:00Z', 'fail', '2201'],
  ])
  assert.deepEqual(mainTile(rows, [tileBug(2200), tileBug(2201)]), {
    state: 'red',
    since: '2026-12-12T10:00:00Z',
    bug: '2201',
    sha: SHA,
  })
})

test('mainTile ignores an error row at the end', () => {
  const rows = rowsOf([
    ['2026-12-12T08:00:00Z', 'pass'],
    ['2026-12-12T10:00:00Z', 'error'],
  ])
  assert.deepEqual(mainTile(rows, []), { state: 'green', since: '2026-12-12T08:00:00Z', bug: null, sha: SHA })
})

test('mainTile is unknown with no pass or fail row', () => {
  const none = { state: 'unknown', since: null, bug: null, sha: null }
  assert.deepEqual(mainTile([], []), none)
  assert.deepEqual(mainTile(rowsOf([['2026-12-12T10:00:00Z', 'error']]), []), none)
})

test('mainTile is fix-merged when the bug of the newest fail has a merged fix', () => {
  const rows = rowsOf([
    ['2026-12-12T08:00:00Z', 'pass'],
    ['2026-12-12T10:00:00Z', 'fail', '2200'],
  ])
  const tile = mainTile(rows, [tileBug(2200, '2026-12-12T11:00:00Z')])
  assert.deepEqual(tile, { state: 'fix-merged', since: '2026-12-12T10:00:00Z', bug: '2200', sha: SHA })
})

test('mainTile is red for a not-filed bug', () => {
  const rows = rowsOf([['2026-12-12T10:00:00Z', 'fail', 'not-filed']])
  assert.deepEqual(mainTile(rows, []), { state: 'red', since: '2026-12-12T10:00:00Z', bug: 'not-filed', sha: SHA })
})

test('mainTile is green when a pass row follows a fail row', () => {
  const rows = rowsOf([
    ['2026-12-12T08:00:00Z', 'fail', '2200'],
    ['2026-12-12T10:00:00Z', 'pass'],
  ])
  assert.deepEqual(mainTile(rows, [tileBug(2200)]), {
    state: 'green',
    since: '2026-12-12T10:00:00Z',
    bug: null,
    sha: SHA,
  })
})

// --- The collector and the command line ---

const FIXED_NOW = Date.parse('2026-12-12T09:00:00Z')
const GH_ROW = [['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts']]

const noCiRuns = async () => ({ workflow_runs: [] })

/** Makes an io with the sweep rows `rows` and counters of the calls. `over` replaces members; `over.ci` answers the Actions paths. */
const fakeIo = (rows, { ci = noCiRuns, gh, ...over } = {}) => {
  const calls = { gh: [], tokenLog: [] }
  const io = {
    readSweep: async () =>
      [
        HEADER,
        ...rows.map(([time, result, bug = '', specs = '']) => `${time},${SHA},${result},${bug},${specs},,5,`),
      ].join('\n'),
    readReceipts: async () => [],
    readEvents: async () => [],
    tokenLog: async (args) => {
      calls.tokenLog.push(args)
      return { rows: [] }
    },
    gh: async (path) => {
      if (path.includes('/actions/')) return ci(path)
      if (gh) return gh(path)
      calls.gh.push(path)
      if (path.endsWith('/timeline?per_page=100')) return []
      const number = Number(/issues\/(\d+)/.exec(path)?.[1])
      return { number, state: 'open', created_at: '2026-12-12T03:00:00Z', closed_at: null }
    },
    ghText: async () => '',
    ...over,
  }
  return { io, calls }
}
const issuesOf = (calls) => calls.gh.filter((path) => !path.includes('/timeline'))

test('collector: an open bug is read one time in 10 minutes and again after 11 minutes', async () => {
  const { io, calls } = fakeIo(GH_ROW)
  const collector = createCollector(io)
  await collector.collect(FIXED_NOW)
  await collector.collect(FIXED_NOW + 9 * 60_000)
  assert.equal(issuesOf(calls).length, 1)
  await collector.collect(FIXED_NOW + 11 * 60_000)
  assert.equal(issuesOf(calls).length, 2)
})

test('collector: a closed bug is read one time', async () => {
  const { io, calls } = fakeIo(GH_ROW, {
    gh: async (path) => {
      calls.gh.push(path)
      if (path.includes('/timeline')) return []
      return { number: 2140, state: 'closed', created_at: '2026-12-12T03:00:00Z', closed_at: '2026-12-12T04:00:00Z' }
    },
  })
  const collector = createCollector(io)
  await collector.collect(FIXED_NOW)
  await collector.collect(FIXED_NOW + 3_600_000)
  assert.equal(issuesOf(calls).length, 1)
})

test('collector: the newest fail bug is read when its row is older than days', async () => {
  const { io } = fakeIo([['2026-11-20T03:00:00Z', 'fail', '2140', 'a.spec.ts']], {
    gh: async (path) =>
      path.includes('/timeline') ?
        [
          {
            ...refOf(2310, '2026-12-12T05:00:00Z'),
            source: {
              issue: { number: 2310, body: 'Closes #2140', pull_request: { merged_at: '2026-12-12T05:00:00Z' } },
            },
          },
        ]
      : { number: 2140, state: 'open', created_at: '2026-11-20T03:00:00Z', closed_at: null },
  })
  const result = await createCollector(io).collect(FIXED_NOW, 14)
  assert.equal(result.tile.state, 'fix-merged')
  assert.deepEqual(result.windows, [])
  assert.deepEqual(result.fixes, [])
})

test('collector: windows and fixes hold only the bugs of the last days', async () => {
  const { io } = fakeIo([
    ['2026-11-20T03:00:00Z', 'fail', '2139', 'a.spec.ts'],
    ['2026-12-12T03:00:00Z', 'fail', '2140', 'a.spec.ts'],
  ])
  const result = await createCollector(io).collect(FIXED_NOW, 14)
  assert.deepEqual(
    result.windows.map((window) => window.bug),
    [2140],
  )
  assert.deepEqual(
    result.fixes.map((fix) => fix.bug),
    [2140],
  )
})

test('collector: a receipt part with a durationMs that is not a number gives an errors line', async () => {
  const { io } = fakeIo(GH_ROW, {
    readReceipts: async () => [receipt([part('2150-x', 'failed', { durationMs: 'abc' })])],
  })
  const result = await createCollector(io).collect(FIXED_NOW)
  assert.equal(result.errors.length, 1)
  assert.match(result.errors[0], /durationMs is not a number/)
})

test('collector: a gh that throws gives one errors line, no cache entry, and the other series', async () => {
  let fail = true
  const { io, calls } = fakeIo(GH_ROW, {
    gh: async (path) => {
      calls.gh.push(path)
      if (fail) throw new Error('Command failed: gh api\nsecond line')
      return path.includes('/timeline') ? [] : { number: 2140, state: 'open', created_at: '2026-12-12T03:00:00Z' }
    },
  })
  const collector = createCollector(io)
  const first = await collector.collect(FIXED_NOW)
  assert.deepEqual(first.errors, ['github #2140: Command failed: gh api'])
  assert.equal(first.runs.length, 1)
  assert.equal(first.fixes[0].state, 'unknown')
  assert.equal(first.fixes[0].units, 0)
  fail = false
  const second = await collector.collect(FIXED_NOW + 1000)
  assert.deepEqual(second.errors, [])
  assert.equal(second.fixes[0].state, 'open')
})

test('collector: a gh with a timeout error gives one errors line and the next collect reads again', async () => {
  let fail = true
  const { io, calls } = fakeIo(GH_ROW, {
    gh: async (path) => {
      calls.gh.push(path)
      if (fail) throw Object.assign(new Error('spawn gh ETIMEDOUT'), { killed: true, signal: 'SIGKILL' })
      return path.includes('/timeline') ? [] : { number: 2140, state: 'open', created_at: '2026-12-12T03:00:00Z' }
    },
  })
  const collector = createCollector(io)
  assert.deepEqual((await collector.collect(FIXED_NOW)).errors, ['github #2140: spawn gh ETIMEDOUT'])
  fail = false
  assert.deepEqual((await collector.collect(FIXED_NOW + 1000)).errors, [])
  assert.equal(issuesOf(calls).length, 2)
})

test('collector: a token-log that throws gives one errors line and 0 units', async () => {
  const { io } = fakeIo(GH_ROW, {
    tokenLog: async () => {
      throw new Error('boom\nmore')
    },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['token-log: boom'])
  assert.equal(out.fixes[0].units, 0)
  assert.deepEqual(out.rework, [])
})

test('collector: a receipt that is not JSON gives one errors line and is left out', async () => {
  const { io } = fakeIo(GH_ROW, {
    readReceipts: async () => [Object.assign(new Error('Unexpected token'), { file: 'bad.json' })],
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['receipt bad.json: Unexpected token'])
  assert.equal(out.runs.length, 1)
})

test('collector: a receipt that is valid JSON but not an object gives one errors line and is left out', async () => {
  const { io } = fakeIo(GH_ROW, {
    readReceipts: async () => [null, 5, 'text', [], { parts: null }, { parts: [null, 3] }],
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, Array(4).fill('receipt: not a JSON object'))
  assert.equal(out.runs.length, 1)
})

test('collector: a readReceipts that throws gives one errors line and the other series', async () => {
  const { io } = fakeIo(GH_ROW, {
    readReceipts: async () => {
      throw new Error('EACCES\nmore')
    },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['receipts: EACCES'])
  assert.equal(out.runs.length, 1)
  assert.equal(out.windows.length, 1)
})

test('collector: a readEvents that throws gives one errors line and the other series', async () => {
  const { io } = fakeIo(GH_ROW, {
    readEvents: async () => {
      throw new Error('EIO')
    },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['events: EIO'])
  assert.equal(out.windows.length, 1)
})

test('collector: events that are not objects are skipped and never throw', async () => {
  const { io } = fakeIo(GH_ROW, {
    readEvents: async () => [null, 5, 'text', [], { ev: 'dispatched', role: 'fixer', agent: 'a1', issue: 1 }],
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  assert.equal(out.windows.length, 1)
})

test('collector: readEvents that gives no array gives one errors line', async () => {
  const { io } = fakeIo(GH_ROW, { readEvents: async () => ({}) })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['events: not an array'])
  assert.equal(out.windows.length, 1)
})

test('collector: token-log rows that are not an array give one errors line and 0 units', async () => {
  for (const bad of [{}, null, { rows: 5 }]) {
    const { io } = fakeIo(GH_ROW, { tokenLog: async () => bad })
    const out = await createCollector(io).collect(FIXED_NOW)
    assert.deepEqual(out.errors, ['token-log: no rows array'])
    assert.equal(out.fixes[0].units, 0)
  }
})

test('collector: a null or malformed token-log row is skipped and never throws', async () => {
  const { io } = fakeIo(GH_ROW, {
    tokenLog: async () => ({ rows: [null, 5, {}, { key: 7 }, { key: '2140', weighted: 1.5 }] }),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  assert.equal(out.fixes[0].units, 1.5)
})

test('collector: a receipt part that is malformed never throws', async () => {
  const { io } = fakeIo(GH_ROW, {
    readReceipts: async () => [{ parts: [{ kind: 'ui', result: 'failed', worktree: '/w/1-x', log: 5, id: null }] }],
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.equal(out.windows.length, 1)
})

test('collector: a readSweep that gives no string gives one errors line', async () => {
  const { io } = fakeIo(GH_ROW, { readSweep: async () => null })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['sweep: not a string'])
  assert.deepEqual(out.runs, [])
})

test('collector: a gh timeline with null entries never throws', async () => {
  const { io } = fakeIo(GH_ROW, {
    gh: async (path) =>
      path.includes('/timeline') ?
        [null, 3, { event: 'cross-referenced' }]
      : { number: 2140, state: 'open', created_at: '2026-12-12T03:00:00Z', closed_at: null },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
})

test('collector: a readSweep that throws gives one errors line and the empty series', async () => {
  const { io } = fakeIo(GH_ROW, {
    readSweep: async () => {
      throw new Error('EISDIR')
    },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['sweep: EISDIR'])
  assert.deepEqual(out.runs, [])
  assert.equal(out.tile.state, 'unknown')
})

test('collector: no window gives no token-log call', async () => {
  const { io, calls } = fakeIo([['2026-12-12T03:00:00Z', 'pass']])
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.equal(calls.tokenLog.length, 0)
  assert.equal(out.tile.state, 'green')
  assert.deepEqual(out.errors, [])
})

test('collector: a window gives the token-log calls --by change and --by agent from the earliest start', async () => {
  const { io, calls } = fakeIo(GH_ROW)
  await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(
    calls.tokenLog.map((args) => args.join(' ')).sort(),
    ['--json --since 2026-12-12T03:00:00Z --by agent', '--json --since 2026-12-12T03:00:00Z --by change'].sort(),
  )
})

test('collector: no sweep file gives empty lists, the unknown tile, and no error', async () => {
  const { io } = fakeIo([], { readSweep: async () => '' })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.equal(out.generatedAt, '2026-12-12T09:00:00.000Z')
  assert.equal(out.days, 14)
  assert.deepEqual(out.runs, [])
  assert.deepEqual(out.tile, { state: 'unknown', since: null, bug: null, sha: null })
  assert.deepEqual(out.errors, [])
})

// --- The CI runs of ui-sweep.yaml ---

const ciRun = (id, time, extra = {}) => ({
  id,
  run_attempt: 1,
  event: 'schedule',
  status: 'completed',
  conclusion: 'success',
  head_sha: `${id}`.padStart(40, '0'),
  run_started_at: time,
  ...extra,
})
const job = (id, name, conclusion = 'success', test = conclusion, { before = 'success', after = 'success' } = {}) => ({
  id,
  name,
  conclusion,
  steps: [
    { name: 'Set up job', conclusion: 'success' },
    { name: 'Pull the Playwright image', conclusion: before },
    { name: 'Test', conclusion: test },
    { name: 'Upload the UI output', conclusion: after },
  ],
})
const passedJobs = () => [job(1, 'check'), job(2, 'ui-part (workbench-a)'), job(3, 'report', 'skipped')]
const skippedJobs = () => [
  job(1, 'check'),
  job(2, 'ui-part (${{ matrix.part }})', 'skipped'),
  job(3, 'report', 'skipped'),
]
const failedJobs = (id, part = 'failure') => [
  job(id * 10 + 1, 'check'),
  job(id * 10 + 2, 'ui-part (workbench-a)', part),
  job(id * 10 + 3, 'ui-part (other)'),
  job(id * 10 + 4, 'report'),
]
const stamped = (...lines) => lines.map((line) => `2026-12-12T01:02:03.1234567Z ${line}`).join('\n')
const PART_LOG = stamped(
  'pkg:test:ui:   1) [a] › tests/a.spec.ts:3:1 › a title',
  'pkg:test:ui:   2) [a] › tests/b.spec.ts:9:1 › b title',
)
const REPORT_LOG = stamped('UI-SWEEP bug #2500')

/** Fakes the Actions API. `jobs` gives the jobs of each run id; `calls` gets each path. */
const ciApi = (runs, jobs, calls = []) => {
  return async (path) => {
    calls.push(path)
    if (path.includes('/workflows/ui-sweep.yaml/runs?')) {
      const page = Number(/[?&]page=(\d+)/.exec(path)?.[1] ?? 1)
      return { workflow_runs: runs.slice((page - 1) * 100, page * 100) }
    }
    const found = /actions\/runs\/(\d+)\/jobs/.exec(path)
    const list = jobs[found?.[1]]
    if (!list) throw new Error('HTTP 502')
    return { jobs: list }
  }
}
const logsOf = (logs) => async (path) => {
  const id = /actions\/jobs\/(\d+)\/logs$/.exec(path)?.[1]
  if (logs[id] === undefined) throw new Error('HTTP 410')
  return logs[id]
}

test('collector: a passed CI run has its time, commit, result, and source', async () => {
  const calls = []
  const { io } = fakeIo([], {
    ci: ciApi([ciRun(7, '2026-12-12T02:17:00Z', { event: 'workflow_dispatch' })], { 7: passedJobs() }, calls),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  assert.deepEqual(out.runs, [
    {
      time: '2026-12-12T02:17:00Z',
      sha: '7'.padStart(40, '0'),
      result: 'pass',
      bug: '',
      specs: 0,
      source: 'ci',
      failing: [],
      parts: [],
    },
  ])
  assert.match(calls[0], /branch=main/)
  assert.match(calls[0], /created=%3E%3D2026-11-28/)
  assert.deepEqual([out.tile.state, out.tile.source], ['green', 'ci'])
})

test('collector: a failed CI run has the failed parts, the specs of the logs, and the bug of the report job', async () => {
  const { io } = fakeIo([], {
    ci: ciApi([ciRun(7, '2026-12-12T02:17:00Z', { conclusion: 'failure' })], { 7: failedJobs(7) }),
    ghText: logsOf({ 72: PART_LOG, 74: REPORT_LOG }),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  const [run] = out.runs
  assert.deepEqual(
    [run.result, run.bug, run.specs, run.failing, run.parts],
    ['fail', '2500', 2, ['tests/a.spec.ts', 'tests/b.spec.ts'], ['workbench-a']],
  )
  assert.deepEqual([out.tile.state, out.tile.bug, out.tile.source], ['red', '2500', 'ci'])
  assert.deepEqual(
    out.fixes.map((fix) => [fix.bug, fix.source]),
    [[2500, 'ci']],
  )
  assert.deepEqual(out.windows[0].specs, ['tests/a.spec.ts', 'tests/b.spec.ts'])
})

test('collector: a CI run that skips a passed commit, a push run, and a run in progress are not runs', async () => {
  const { io } = fakeIo([], {
    ci: ciApi(
      [
        ciRun(1, '2026-12-12T02:00:00Z'),
        ciRun(2, '2026-12-12T03:00:00Z', { event: 'push' }),
        ciRun(3, '2026-12-12T04:00:00Z', { status: 'in_progress', conclusion: null }),
      ],
      { 1: skippedJobs(), 2: passedJobs(), 3: passedJobs() },
    ),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual([out.runs, out.errors, out.tile.state], [[], [], 'unknown'])
})

test('collector: a CI run with no UI result is an error, and a part past its time limit is a fail', async () => {
  const { io } = fakeIo([], {
    ci: ciApi(
      [
        ciRun(1, '2026-12-12T02:00:00Z', { conclusion: 'failure' }),
        ciRun(2, '2026-12-12T03:00:00Z', { conclusion: 'cancelled' }),
        ciRun(3, '2026-12-12T04:00:00Z', { conclusion: 'cancelled' }),
      ],
      {
        1: [job(11, 'check', 'failure'), job(12, 'ui-part (${{ matrix.part }})', 'skipped'), job(14, 'report')],
        2: [job(21, 'check'), job(22, 'ui-part (other)', 'cancelled'), job(24, 'report', 'skipped')],
        3: failedJobs(3, 'cancelled'),
      },
    ),
    ghText: logsOf({ 14: REPORT_LOG, 32: stamped('no test line'), 34: stamped('UI-SWEEP: the issue is not filed: x') }),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  assert.deepEqual(
    out.runs.map((run) => [run.result, run.bug, run.failing, run.parts]),
    [
      ['error', '2500', [], []],
      ['error', '', [], []],
      ['fail', 'not-filed', ['workbench-a'], ['workbench-a']],
    ],
  )
})

test('collector: a part that fails or is cancelled before or after its Test step gives an error, not a fail', async () => {
  const failed = { conclusion: 'failure' }
  const { io } = fakeIo([], {
    ci: ciApi(
      [
        ciRun(1, '2026-12-12T01:00:00Z', failed),
        ciRun(2, '2026-12-12T02:00:00Z', { conclusion: 'cancelled' }),
        ciRun(3, '2026-12-12T03:00:00Z', failed),
        ciRun(4, '2026-12-12T04:00:00Z', failed),
        ciRun(5, '2026-12-12T05:00:00Z', failed),
      ],
      {
        1: [job(11, 'ui-part (other)', 'failure', 'skipped', { before: 'failure' }), job(14, 'report')],
        2: [job(21, 'ui-part (other)', 'cancelled', 'skipped', { before: 'cancelled' }), job(24, 'report')],
        3: [job(31, 'ui-part (other)', 'failure', 'success', { after: 'failure' }), job(34, 'report')],
        4: [{ id: 41, name: 'ui-part (other)', conclusion: 'failure' }, job(44, 'report')],
        5: [
          job(51, 'ui-part (other)', 'failure', 'skipped', { before: 'failure' }),
          job(52, 'ui-part (workbench-a)', 'failure'),
          job(54, 'report'),
        ],
      },
    ),
    ghText: logsOf({ 14: REPORT_LOG, 24: REPORT_LOG, 34: REPORT_LOG, 44: REPORT_LOG, 52: PART_LOG, 54: REPORT_LOG }),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, [])
  assert.deepEqual(
    out.runs.map((run) => [run.result, run.failing, run.parts]),
    [
      ['error', [], []],
      ['error', [], []],
      ['error', [], []],
      ['error', [], []],
      ['fail', ['tests/a.spec.ts', 'tests/b.spec.ts'], ['workbench-a']],
    ],
  )
})

test('collector: local and CI runs are one series in time order, and each run has its source', async () => {
  const { io } = fakeIo(
    [
      ['2026-12-12T01:00:00Z', 'pass'],
      ['2026-12-12T05:00:00Z', 'fail', '2140', 'a.spec.ts'],
    ],
    {
      ci: ciApi([ciRun(7, '2026-12-12T03:00:00Z', { conclusion: 'failure' })], { 7: failedJobs(7) }),
      ghText: logsOf({ 72: PART_LOG, 74: REPORT_LOG }),
    },
  )
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(
    out.runs.map((run) => [run.source, run.result]),
    [
      ['local', 'pass'],
      ['ci', 'fail'],
      ['local', 'fail'],
    ],
  )
  assert.deepEqual([out.tile.since, out.tile.source], ['2026-12-12T03:00:00Z', 'local'])
  assert.deepEqual(
    out.fixes.map((fix) => [fix.bug, fix.source]),
    [
      [2500, 'ci'],
      [2140, 'local'],
    ],
  )
})

test('collector: an API that does not answer keeps the local runs and says that the CI runs are missing', async () => {
  const { io } = fakeIo([['2026-12-12T01:00:00Z', 'pass']], {
    ci: async () => {
      throw new Error('Command failed: gh api\nmore')
    },
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['CI runs are missing: Command failed: gh api'])
  assert.deepEqual(
    out.runs.map((run) => run.source),
    ['local'],
  )
  assert.equal(out.tile.state, 'green')
})

test('collector: jobs that do not answer leave that run out, and a log that does not answer leaves its specs out', async () => {
  const { io } = fakeIo([], {
    ci: ciApi([ciRun(1, '2026-12-12T02:00:00Z'), ciRun(7, '2026-12-12T03:00:00Z', { conclusion: 'failure' })], {
      7: failedJobs(7),
    }),
    ghText: logsOf({ 74: REPORT_LOG }),
  })
  const out = await createCollector(io).collect(FIXED_NOW)
  assert.deepEqual(out.errors, ['CI run 1 is missing: HTTP 502', 'CI run 7 has no specs of workbench-a: HTTP 410'])
  assert.deepEqual(
    out.runs.map((run) => [run.result, run.bug, run.failing]),
    [['fail', '2500', ['workbench-a']]],
  )
})

test('collector: the jobs of a completed run are read one time, and the list is read in pages', async () => {
  const calls = []
  const runs = Array.from({ length: 101 }, (_, n) => ciRun(n + 1, '2026-12-12T02:00:00Z'))
  const jobs = Object.fromEntries(runs.map((run) => [run.id, passedJobs()]))
  const { io } = fakeIo([], { ci: ciApi(runs, jobs, calls) })
  const collector = createCollector(io)
  assert.equal((await collector.collect(FIXED_NOW)).runs.length, 101)
  assert.equal((await collector.collect(FIXED_NOW + 1000)).runs.length, 101)
  assert.equal(calls.filter((path) => path.includes('/jobs')).length, 101)
  assert.equal(calls.filter((path) => path.includes('/workflows/')).length, 4)
})

// The command line runs real processes (about 1 s each). Each limit is 30 s; the test limit is 90 s.
const here = import.meta.dirname
const runCli = (args, env) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(here, 'ui-run-metrics.mjs'), ...args], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk) => (out += chunk))
    child.stderr.on('data', (chunk) => (err += chunk))
    const timer = setTimeout(() => child.kill('SIGKILL'), 30_000)
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, out, err, child })
    })
    runCli.children.push(child)
  })
runCli.children = []

test(
  'command line: the fixture state gives the data of the test guide, and a usage error gives exit code 2',
  { timeout: 90_000 },
  async (t) => {
    t.after(() => {
      for (const child of runCli.children) child.kill('SIGKILL')
    })
    mkdirSync('.superpowers', { recursive: true })
    const dir = mkdtempSync(join('.superpowers', 'ui-run-metrics-test-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    makeState(dir, Date.now())
    const env = {
      WISHEM_STATE_DIR: resolve(dir),
      WISHEM_NO_GITHUB: '1',
      WISHEM_TOKEN_LOG: resolve(dir, 'token-log-stub.mjs'),
    }
    const ok = await runCli([], env)
    assert.equal(ok.code, 0, ok.err)
    const data = JSON.parse(ok.out)
    assert.equal(data.runs.length, 4)
    assert.equal(data.daily.length, 2)
    assert.equal(data.tile.state, 'red')
    assert.equal(data.tile.bug, '2201')
    assert.equal(data.tile.since, data.runs[1].time)
    assert.equal(data.rework.length, 1)
    assert.deepEqual(
      {
        change: data.rework[0].change,
        bug: data.rework[0].bug,
        parts: data.rework[0].uiParts,
        ui: data.rework[0].uiMinutes,
        minutes: data.rework[0].minutes,
        units: data.rework[0].units,
        agents: data.rework[0].agents.length,
      },
      { change: 2150, bug: 2200, parts: 1, ui: 6, minutes: 30, units: 5, agents: 2 },
    )
    assert.deepEqual(data.errors, [
      'CI runs are missing: WISHEM_NO_GITHUB is set',
      'github #2200: WISHEM_NO_GITHUB is set',
      'github #2201: WISHEM_NO_GITHUB is set',
    ])
    assert.deepEqual([...new Set(data.runs.map((run) => run.source))], ['local'])
    const bad = await runCli(['--days', 'x'], env)
    assert.equal(bad.code, 2)
    assert.match(bad.err, /^usage: node ui-run-metrics\.mjs \[--days <n>\]/)
  },
)
