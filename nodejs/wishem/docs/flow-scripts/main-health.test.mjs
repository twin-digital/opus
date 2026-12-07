// Usage: node --test main-health.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLEAN_SLATE, failedTests, healthLine, mainHealth, readMainHealth, slotRule } from './main-health.mjs'

const run = (id, conclusion, created_at = '2026-12-08T10:00:00Z') => ({ id, conclusion, created_at })
const job = (name, conclusion = 'success', id = 1) => ({ id, name, conclusion, status: 'completed' })
const CHECK_FAIL = [job('lint-build-test', 'failure', 71), job('ui-tests')]
const PUBLISH_FAIL = [job('lint-build-test'), job('ui-tests'), job('publish / publish', 'failure'), job('deploy / cdk')]
// `fails` holds the ids of the runs whose check job failed. Each other failed run fails only in publish.
const health = (runs, fails = [], logs = {}) =>
  mainHealth(
    runs,
    (id) => (fails.includes(id) ? CHECK_FAIL : PUBLISH_FAIL),
    (id) => logs[id] ?? '',
  )
const list = (failed, total = 10) =>
  Array.from({ length: total }, (_, i) => run(i + 1, i % 3 === 0 && i / 3 < failed ? 'failure' : 'success'))
const ids = (failed) => Array.from({ length: failed }, (_, i) => i * 3 + 1)

test('the clean slate is the time of the owner decision', () => assert.equal(CLEAN_SLATE, '2026-12-07T15:21:25Z'))

test('0 to 2 failed runs of the last 10 are stable', () => {
  assert.deepEqual(health(list(0)), { state: 'stable', failed: 0, total: 10, sameTest: undefined })
  assert.equal(health(list(2), ids(2)).state, 'stable')
  assert.equal(health(list(2), ids(2)).failed, 2)
})
test('3 to 5 failed runs are unstable, and 6 or more are broken', () => {
  const spread = (failed) =>
    Array.from({ length: 10 }, (_, i) =>
      run(i + 1, [0, 2, 4, 6, 8, 9, 7].slice(0, failed).includes(i) ? 'failure' : 'success'),
    )
  const all = [1, 3, 5, 7, 9, 10, 8]
  assert.equal(health(spread(3), all).state, 'unstable')
  assert.equal(health(spread(5), all).state, 'unstable')
  assert.equal(health(spread(6), all).state, 'broken')
  assert.equal(health(spread(6), all).failed, 6)
})
test('a failure of only publish or deploy does not count', () => {
  const result = health(list(3), [1])
  assert.deepEqual([result.state, result.failed, result.total], ['stable', 1, 10])
})
test('a cancelled run and a run before the clean slate do not count, and only the newest 10 count', () => {
  const runs = [
    run(1, 'cancelled'),
    run(2, 'failure'),
    ...Array.from({ length: 9 }, (_, i) => run(10 + i, 'success')),
    run(30, 'failure'),
    run(31, 'failure', '2026-12-07T15:21:24Z'),
  ]
  const result = health(runs, [2, 30, 31])
  assert.deepEqual([result.failed, result.total], [1, 10])
  const early = health([run(1, 'failure', '2026-12-07T15:21:24Z'), run(2, 'failure', '2026-12-07T15:21:25Z')], [1, 2])
  assert.deepEqual([early.failed, early.total], [1, 1])
})
test('fewer than 10 runs: stable until 3 failed', () => {
  assert.equal(health([run(1, 'failure'), run(2, 'failure')], [1, 2]).state, 'stable')
  assert.equal(health([]).state, 'stable')
  assert.equal(
    health([run(1, 'failure'), run(2, 'success'), run(3, 'failure'), run(4, 'failure')], [1, 3, 4]).state,
    'unstable',
  )
})

const VITEST = '2026-12-08T10:00:00.1Z  FAIL  src/pnpm.test.ts > viewPackage > reads the view\n'
const PLAYWRIGHT = '2026-12-08T10:00:00.1Z   1) [chromium] › tests/secrets.guide.spec.ts:73:5 › shows the settings \n'
test('failedTests reads the failed tests of vitest and of Playwright', () => {
  assert.deepEqual(
    [...failedTests(`${VITEST}${PLAYWRIGHT}ok\n FAIL  src/pnpm.test.ts > viewPackage > reads the view\n`)],
    ['src/pnpm.test.ts > viewPackage > reads the view', 'tests/secrets.guide.spec.ts › shows the settings'],
  )
  assert.equal(failedTests('Tests 3 passed\n').size, 0)
})
test('the same test that fails in the newest 3 runs is broken', () => {
  const runs = [
    run(1, 'failure'),
    run(2, 'failure'),
    run(3, 'failure'),
    ...Array.from({ length: 7 }, (_, i) => run(10 + i, 'success')),
  ]
  const same = health(runs, [1, 2, 3], { 1: VITEST, 2: `${PLAYWRIGHT}${VITEST}`, 3: VITEST })
  assert.deepEqual(same, {
    state: 'broken',
    failed: 3,
    total: 10,
    sameTest: 'src/pnpm.test.ts > viewPackage > reads the view',
  })
  assert.equal(health(runs, [1, 2, 3], { 1: VITEST, 2: PLAYWRIGHT, 3: VITEST }).state, 'unstable')
  const gap = [run(1, 'failure'), run(2, 'success'), run(3, 'failure'), run(4, 'failure')]
  assert.equal(health(gap, [1, 3, 4], { 1: VITEST, 3: VITEST, 4: VITEST }).state, 'unstable')
})
test('a cancelled run between the failed runs does not break the row of 3', () => {
  const runs = [run(1, 'failure'), run(2, 'cancelled'), run(3, 'failure'), run(4, 'failure')]
  assert.equal(health(runs, [1, 3, 4], { 1: VITEST, 3: VITEST, 4: VITEST }).state, 'broken')
})

test('slotRule gives the reserved slots of each state', () => {
  assert.deepEqual(slotRule('stable', 4), { reserved: 1, stability: 'at least 1', features: 'the rest' })
  assert.deepEqual(slotRule('unstable', 4), { reserved: 2, stability: 'at least 2', features: 'at most 2' })
  assert.deepEqual(slotRule('broken', 4), { reserved: 4, stability: 'all', features: 'none new' })
})
test('healthLine prints the state and the slot split', () => {
  assert.equal(
    healthLine({ state: 'unstable', failed: 4, total: 10 }, 4),
    'MAIN unstable: 4 of the last 10 runs failed; CI Stability slots: at least 2; feature slots: at most 2',
  )
  assert.match(
    healthLine({ state: 'broken', failed: 3, total: 9, sameTest: 'a.test.ts > x' }, 4),
    /; the same test failed in 3 runs in a row: a\.test\.ts > x; CI Stability slots: all; feature slots: none new$/,
  )
})

test('readMainHealth reads the runs of ci.yaml, the jobs of each failed run, and the logs only for a row of 3', () => {
  const calls = []
  const gh = (path) => {
    calls.push(path)
    if (path.includes('/workflows/ci.yaml/runs'))
      return JSON.stringify({ workflow_runs: [run(1, 'failure'), run(2, 'success'), run(3, 'failure')] })
    if (path.endsWith('/jobs?per_page=100')) return JSON.stringify({ jobs: CHECK_FAIL })
    throw new Error(`not expected: ${path}`)
  }
  assert.deepEqual(readMainHealth(gh), { state: 'stable', failed: 2, total: 3, sameTest: undefined })
  assert.match(
    calls[0],
    /actions\/workflows\/ci\.yaml\/runs\?branch=main&event=push&status=completed&per_page=100&created=%3E%3D2026-12-07T15%3A21%3A25Z$/,
  )
  assert.equal(calls.length, 3)
  const three = (path) => {
    if (path.includes('/workflows/ci.yaml/runs'))
      return JSON.stringify({ workflow_runs: [run(1, 'failure'), run(2, 'failure'), run(3, 'failure')] })
    if (path.endsWith('/jobs?per_page=100')) return JSON.stringify({ jobs: CHECK_FAIL })
    if (path.endsWith('/actions/jobs/71/logs')) return VITEST
    throw new Error(`not expected: ${path}`)
  }
  assert.equal(readMainHealth(three).state, 'broken')
})

// Review findings C1 and I1.
const LIST = [
  '2026-12-08T10:00:00.1Z   ✓  14 [chromium] › tests/b.spec.ts:5:3 › passes (5ms)',
  '2026-12-08T10:00:00.1Z   -  15 [chromium] › tests/a.spec.ts:9:3 › skipped test',
  '2026-12-08T10:00:00.1Z   ✘  16 [chromium] › tests/c.spec.ts:7:3 › fails (1.2s)',
  '2026-12-08T10:00:00.1Z   ✘  17 [chromium] › tests/c.spec.ts:7:3 › fails (retry #1) (1.1s)',
  '2026-12-08T10:00:00.1Z   1) [chromium] › tests/c.spec.ts:7:3 › fails ──────────────────',
  '2026-12-08T10:00:00.1Z     Retry #1 ───────────',
].join('\n')
test('failedTests takes only the numbered failure headers of the Playwright list reporter', () => {
  assert.deepEqual([...failedTests(LIST)], ['tests/c.spec.ts › fails'])
})
test('a passed or skipped Playwright test in 3 failed runs is not the same failed test', () => {
  const passedOnly = LIST.split('\n').slice(0, 2).join('\n')
  const runs = [run(1, 'failure'), run(2, 'failure'), run(3, 'failure')]
  assert.equal(health(runs, [1, 2, 3], { 1: passedOnly, 2: passedOnly, 3: passedOnly }).state, 'unstable')
  assert.equal(health(runs, [1, 2, 3], { 1: LIST, 2: LIST, 3: LIST }).sameTest, 'tests/c.spec.ts › fails')
})
test('a run whose first attempt failed a check job counts as failed, also when the rerun passed', () => {
  const rerun = { ...run(1, 'success'), run_attempt: 2 }
  const calls = []
  const jobsOf = (id, attempt) => {
    calls.push([id, attempt])
    return attempt === 1 ? CHECK_FAIL : PUBLISH_FAIL
  }
  const result = mainHealth([rerun, run(2, 'success')], jobsOf, () => '')
  assert.deepEqual([result.failed, result.total], [1, 2])
  assert.deepEqual(calls, [[1, 1]])
  const clean = mainHealth(
    [{ ...run(1, 'success'), run_attempt: 2 }],
    () => PUBLISH_FAIL,
    () => '',
  )
  assert.equal(clean.failed, 0)
})
test('readMainHealth reads the jobs of attempt 1 of a run that has a rerun', () => {
  const calls = []
  const gh = (path) => {
    calls.push(path)
    if (path.includes('/workflows/ci.yaml/runs'))
      return JSON.stringify({ workflow_runs: [{ ...run(5, 'success'), run_attempt: 3 }, run(6, 'failure')] })
    return JSON.stringify({ jobs: CHECK_FAIL })
  }
  assert.equal(readMainHealth(gh).failed, 2)
  assert.ok(calls.includes('repos/twin-digital/opus/actions/runs/5/attempts/1/jobs?per_page=100'))
  assert.ok(calls.includes('repos/twin-digital/opus/actions/runs/6/jobs?per_page=100'))
})
