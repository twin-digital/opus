// Usage: node --test ci-watch.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REQUIRED_CHECKS } from './check-runs.mjs'
import { ciWatch, failureSpots, parseFlakes } from './ci-watch.mjs'

const SHA = 'abcdef1234567890'
const check = (name, conclusion, id = 1, runId = 900) => ({
  id,
  name,
  status: conclusion === null ? 'in_progress' : 'completed',
  conclusion,
  head_sha: SHA,
  details_url: `https://github.com/twin-digital/opus/actions/runs/${runId}/job/${id}`,
})
const green = REQUIRED_CHECKS.map((name, index) => check(name, 'success', index + 10))
const pending = green.map((run, index) => (index === 0 ? check(run.name, null, 10) : run))
const withFailed = (name, id = 55) => green.map((run) => (run.name === name ? check(name, 'failure', id) : run))

const FLAKES = [
  '# Known flakes',
  '',
  '- `structure.guide.spec.ts:143` (ui-tests): focus race; Bug #2174',
  '- `motion.page.ui.test.ts:104` and `motion.page.ui.test.ts:133` (ui-tests): Bug #2175',
  'A line that is no list item mentions `other.spec.ts:1`.',
].join('\n')
const logOf = (...spots) =>
  spots
    .map((spot, index) => `2026-12-12T14:01:00.0000000Z   ${index + 1}) [chromium] › tests/${spot} › title ──`)
    .join('\n')

// A fake GitHub. `checks` is a list of check run lists: each read takes the next one, and the last one stays.
const fake = (over = {}) => {
  const state = {
    checks: [green],
    logs: { 55: logOf('structure.guide.spec.ts:143:5') },
    calls: [],
    out: [],
    recorded: [],
    ...over,
  }
  const gh = (args) => {
    const path = args.find((arg) => arg.startsWith('repos/')) ?? ''
    const method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET'
    state.calls.push(`${method} ${path}`)
    if (path.endsWith('/check-runs?per_page=100')) {
      const runs = state.checks.length > 1 ? state.checks.shift() : state.checks[0]
      return { ok: true, out: JSON.stringify({ total_count: runs.length, check_runs: runs }) }
    }
    const job = /\/actions\/jobs\/(\d+)\/logs$/.exec(path)
    if (job) return { ok: true, out: state.logs[job[1]] ?? '' }
    if (path.endsWith('/rerun-failed-jobs')) return { ok: true, out: '{}' }
    return {
      ok: true,
      out: JSON.stringify({ state: state.closed ? 'closed' : 'open', merged: false, head: { sha: SHA } }),
    }
  }
  const deps = {
    gh,
    sleep: async () => {},
    log: (line) => state.out.push(line),
    flakeList: () => FLAKES,
    record: (entry) => state.recorded.push(entry),
    maxPolls: 10,
    maxStale: 2,
  }
  return { state, deps }
}
const reruns = (state) => state.calls.filter((call) => call.includes('rerun-failed-jobs')).length

test('parseFlakes reads the spec file and line of each list item', () => {
  assert.deepEqual(parseFlakes(FLAKES), [
    { file: 'structure.guide.spec.ts', line: 143 },
    { file: 'motion.page.ui.test.ts', line: 104 },
    { file: 'motion.page.ui.test.ts', line: 133 },
  ])
})

test('failureSpots reads the spec file and line of each failed test of a log', () => {
  assert.deepEqual(
    failureSpots(`\u001B[31m${logOf('a.spec.ts:7:3', 'b.spec.ts:9:1')}\u001B[0m\nnoise a.spec.ts:99:1`),
    [
      { file: 'a.spec.ts', line: 7 },
      { file: 'b.spec.ts', line: 9 },
    ],
  )
  assert.deepEqual(failureSpots('no test here'), [])
})

test('green: waits while pending, prints one line, and reruns nothing', async () => {
  const { state, deps } = fake({ checks: [pending, pending, green] })
  assert.equal(await ciWatch('7', deps), 0)
  assert.equal(state.out.length, 1)
  assert.match(state.out[0], /^CI 7 green; head abcdef1$/)
  assert.equal(reruns(state), 0)
})

test('a known flake gets one rerun of its run, then green', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests'), pending, green] })
  assert.equal(await ciWatch('7', deps), 0)
  assert.equal(reruns(state), 1)
  assert.ok(state.calls.includes('POST repos/twin-digital/opus/actions/runs/900/rerun-failed-jobs'))
  assert.equal(state.out.length, 1)
  assert.match(state.out[0], /^CI 7 green; head abcdef1; rerun 1: ui-tests \(structure\.guide\.spec\.ts:143\)$/)
  assert.deepEqual(state.recorded, [{ pr: '7', run: '900', checks: 'ui-tests', result: 'green' }])
})

test('a stale failed read after the rerun is not a second failure', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests'), withFailed('ui-tests'), green] })
  assert.equal(await ciWatch('7', deps), 0)
  assert.equal(reruns(state), 1)
})

test('a known flake that fails again after the rerun prints the failed jobs and exits 1', async () => {
  const { state, deps } = fake({
    checks: [withFailed('ui-tests'), pending, withFailed('ui-tests', 56)],
    logs: { 55: logOf('structure.guide.spec.ts:143:5'), 56: logOf('structure.guide.spec.ts:143:5') },
  })
  assert.equal(await ciWatch('7', deps), 1)
  assert.equal(reruns(state), 1)
  assert.match(state.out.at(-1), /^CI 7 FAILED: ui-tests; rerun 1 spent$/)
  assert.deepEqual(state.recorded, [{ pr: '7', run: '900', checks: 'ui-tests', result: 'failed again' }])
})

test('a real failure gets no rerun: it prints the failed job names', async () => {
  const { state, deps } = fake({ checks: [withFailed('lint-build-test')], logs: { 55: logOf('other.spec.ts:5:1') } })
  assert.equal(await ciWatch('7', deps), 1)
  assert.equal(reruns(state), 0)
  assert.equal(state.out.length, 1)
  assert.match(state.out[0], /^CI 7 FAILED: lint-build-test$/)
})

test('one unknown failed test among known ones is a real failure', async () => {
  const { state, deps } = fake({
    checks: [withFailed('ui-tests')],
    logs: { 55: logOf('structure.guide.spec.ts:143:5', 'structure.guide.spec.ts:200:5') },
  })
  assert.equal(await ciWatch('7', deps), 1)
  assert.equal(reruns(state), 0)
})

test('a failed job with no test location in its log is a real failure', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests')], logs: { 55: 'Error: out of memory' } })
  assert.equal(await ciWatch('7', deps), 1)
  assert.equal(reruns(state), 0)
})

test('a pull request that is closed ends the watch', async () => {
  const { state, deps } = fake({ closed: true })
  assert.equal(await ciWatch('7', deps), 1)
  assert.match(state.out[0], /^CI 7 closed/)
})

test('checks that stay pending end the watch after the polls', async () => {
  const { state, deps } = fake({ checks: [pending] })
  assert.equal(await ciWatch('7', { ...deps, maxPolls: 3 }), 1)
  assert.match(state.out[0], /^CI 7 not finished after 3 polls/)
})

test('a failed read that stays the same after the rerun ends the watch after the stale limit', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests')], maxPolls: 50 })
  assert.equal(await ciWatch('7', { ...deps, maxPolls: 50 }), 1)
  assert.equal(reruns(state), 1)
  assert.equal(state.calls.filter((call) => call.endsWith('/check-runs?per_page=100')).length, 4)
  assert.match(state.out.at(-1), /^CI 7 FAILED: ui-tests; rerun 1 spent$/)
})
