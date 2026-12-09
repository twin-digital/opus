// Usage: node --test merge-when-green.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REQUIRED_CHECKS, rerunTargets } from './check-runs.mjs'
import { mergeWhenGreen } from './merge-when-green.mjs'

const SHA = 'abc123'
const check = (name, conclusion, runId = 900) => ({
  name,
  status: conclusion === null ? 'in_progress' : 'completed',
  conclusion,
  head_sha: SHA,
  details_url: `https://github.com/twin-digital/opus/actions/runs/${runId}/job/1`,
})
const green = REQUIRED_CHECKS.map((name) => check(name, 'success'))
const withFailed = (name, runId = 900) => green.map((run) => (run.name === name ? check(name, 'failure', runId) : run))
const pending = green.map((run, index) => (index === 0 ? check(run.name, null) : run))

// A fake GitHub. `checks` is a list of check run lists: each read takes the next one, and the last one stays.
const fake = (over = {}) => {
  const state = {
    merged: false,
    autoMerge: null,
    mergeableState: 'clean',
    checks: [green],
    graphql: true,
    mergeWorks: true,
    rerunWorks: true,
    autoMergesAtGreen: false,
    notListed: 0,
    mergeCalls: [],
    calls: [],
    logs: [],
    flakes: [],
    ...over,
  }
  const gh = (args) => {
    const path = args.find((arg) => arg.startsWith('repos/')) ?? args[1]
    const method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET'
    state.calls.push(`${method} ${path}`)
    if (path === 'graphql') {
      if (!state.graphql) return { ok: false, out: 'API rate limit exceeded' }
      state.autoMerge = args.some((arg) => arg.includes('enablePullRequestAutoMerge')) ? {} : null
      return { ok: true, out: '{}' }
    }
    if (path.endsWith('/check-runs?per_page=100')) {
      const runs = state.checks.length > 1 ? state.checks.shift() : state.checks[0]
      if (state.autoMergesAtGreen && state.autoMerge && runs === green) state.merged = true
      return { ok: true, out: JSON.stringify({ total_count: runs.length + state.notListed, check_runs: runs }) }
    }
    if (path.endsWith('/merge')) {
      state.mergeCalls.push(args)
      if (!state.mergeWorks) return { ok: false, out: 'Base branch was modified' }
      state.merged = true
      return { ok: true, out: '{}' }
    }
    if (path.endsWith('/rerun-failed-jobs')) return { ok: state.rerunWorks, out: state.rerunWorks ? '{}' : 'HTTP 403' }
    if (path.endsWith('/update-branch')) {
      state.mergeableState = 'clean'
      state.mergeWorks = true
      return { ok: true, out: '{}' }
    }
    return {
      ok: true,
      out: JSON.stringify({
        merged: state.merged,
        state: state.closed ? 'closed' : 'open',
        node_id: 'PR_1',
        draft: state.draft === true,
        auto_merge: state.autoMerge,
        mergeable_state: state.mergeableState,
        head: { sha: SHA },
      }),
    }
  }
  const deps = {
    gh,
    sleep: async () => {},
    log: (line) => state.logs.push(line),
    flake: (entry) => state.flakes.push(entry),
    withLock: async (run) => {
      state.calls.push('lock')
      return run()
    },
  }
  return { state, deps }
}
const count = (state, text) => state.calls.filter((call) => call.includes(text)).length

test('rerunTargets gives the run id of each failed check of GitHub Actions, one time', () => {
  const runs = [
    check('lint-build-test', 'failure', 11),
    check('ui-tests', 'timed_out', 11),
    check('merge-checks', 'success', 12),
    check('other', 'failure', 13),
    { name: 'Socket Security', status: 'completed', conclusion: 'failure', details_url: 'https://socket.dev/x' },
  ]
  assert.deepEqual(rerunTargets(runs), ['11', '13'])
  assert.deepEqual(rerunTargets(green), [])
})

test('turns the auto-merge on with the squash method, and returns when GitHub merged', async () => {
  const { state, deps } = fake({ checks: [pending, green], autoMergesAtGreen: true })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'graphql'), 1)
  assert.equal(count(state, '/merge'), 0)
})

test('merges through REST when GraphQL refuses the auto-merge', async () => {
  const { state, deps } = fake({ graphql: false, checks: [pending, green] })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'PUT repos/twin-digital/opus/pulls/7/merge'), 1)
  assert.match(state.logs.join('\n'), /auto-merge not set/)
})

test('does not turn the auto-merge on again', async () => {
  const { state, deps } = fake({ autoMerge: { merge_method: 'squash' } })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'graphql'), 0)
})

test('a pull request that is merged at the start needs no other call', async () => {
  const { state, deps } = fake({ merged: true })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.deepEqual(state.calls, ['GET repos/twin-digital/opus/pulls/7'])
})

test('a failed check gets a rerun of the failed jobs, then the merge', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests', 55), pending, green] })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'POST repos/twin-digital/opus/actions/runs/55/rerun-failed-jobs'), 1)
  assert.deepEqual(state.flakes, [{ pr: '7', run: '55', checks: 'ui-tests', result: 'merged' }])
})

test('stops after 1 rerun, prints the failed checks, records it, and turns the auto-merge off', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests', 55)] })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, 'rerun-failed-jobs'), 1)
  assert.deepEqual(state.flakes, [{ pr: '7', run: '55', checks: 'ui-tests', result: 'failed again' }])
  assert.match(state.logs.join('\n'), /ui-tests\tfailure/)
  assert.equal(state.autoMerge, null)
  assert.equal(count(state, 'graphql'), 2)
})

test('stops when the rerun is refused', async () => {
  const { state, deps } = fake({ checks: [withFailed('ui-tests', 55)], rerunWorks: false })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, 'rerun-failed-jobs'), 1)
  assert.match(state.logs.join('\n'), /rerun of run 55 refused: HTTP 403/)
})

test('a failed check that is not of GitHub Actions gets no rerun', async () => {
  const socket = green.map((run) =>
    run.name.startsWith('Socket') ? { ...run, conclusion: 'failure', details_url: 'https://socket.dev/x' } : run,
  )
  const { state, deps } = fake({ checks: [socket] })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, 'rerun-failed-jobs'), 0)
})

test('updates a branch that is behind in the merge lock, and merges after the checks', async () => {
  const { state, deps } = fake({ graphql: false, mergeWorks: false, mergeableState: 'behind' })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'update-branch'), 1)
  assert.ok(state.calls.indexOf('lock') < state.calls.findIndex((call) => call.includes('update-branch')))
})

test('a closed pull request is not merged', async () => {
  const { state, deps } = fake({ closed: true })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, '/merge'), 0)
})

test('stops at the limit of polls while the checks are pending', async () => {
  const { state, deps } = fake({ checks: [pending] })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 5 }), false)
  assert.equal(count(state, 'check-runs'), 5)
  assert.match(state.logs.join('\n'), /checks still pending after 5 polls/)
})

test('a pull request with no rerun records no flake', async () => {
  const { state, deps } = fake()
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.deepEqual(state.flakes, [])
})

test('does not merge while total_count is more than the number of listed runs', async () => {
  const { state, deps } = fake({ graphql: false, notListed: 1 })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 3 }), false)
  assert.deepEqual(state.mergeCalls, [])
})

test('the merge call carries the head SHA of the check runs', async () => {
  const { state, deps } = fake({ graphql: false })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(state.mergeCalls.length, 1)
  assert.ok(state.mergeCalls[0].includes(`sha=${SHA}`))
})

const RESET = '2026-12-08T01:00:00Z'
const REFUSED = { ok: false, out: 'gh: API rate limit exceeded for installation ID 1 (HTTP 403)' }
// Refuses the first `times` calls that `match` selects.
const limited = (match, times = 1, over = {}) => {
  const { state, deps } = fake(over)
  const sleeps = []
  let left = times
  const gh = (args) => {
    if (args[1] === 'rate_limit') {
      return { ok: true, out: JSON.stringify({ limit: 5000, remaining: 0, reset: Date.parse(RESET) / 1000 }) }
    }
    if (args.some((arg) => arg.includes('rateLimit'))) {
      return { ok: true, out: JSON.stringify({ data: { rateLimit: { limit: 5000, remaining: 0, resetAt: RESET } } }) }
    }
    if (left > 0 && match(args)) {
      left -= 1
      return REFUSED
    }
    return deps.gh(args)
  }
  const now = () => Date.parse(RESET) - 600_000
  return { state, sleeps, deps: { ...deps, gh, now, sleep: async (ms) => sleeps.push(ms) } }
}
const isChecks = (args) => args.some((arg) => arg.includes('check-runs'))

test('a refused call waits until the reset, says so, and counts no poll', async () => {
  const { state, sleeps, deps } = limited(isChecks)
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 1 }), true)
  assert.equal(sleeps[0], 605_000)
  const line = state.logs.find((entry) => entry.startsWith('waits until the reset'))
  assert.match(line, /REST rate limit: 0 of 5000 left, reset at 2026-12-08T01:00:00.000Z/)
})

test('a refused first read of the pull request waits and does not end the run', async () => {
  const { deps } = limited((args) => args.some((arg) => arg.endsWith('/pulls/7')))
  assert.equal(await mergeWhenGreen('7', deps), true)
})

test('a refused auto-merge call names the limit and does not wait', async () => {
  const { state, sleeps, deps } = limited((args) => args[1] === 'graphql')
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.ok(state.logs.some((line) => /^auto-merge not set \(GitHub GraphQL rate limit: .*reset at/.test(line)))
  assert.equal(sleeps.includes(605_000), false)
})

test('a refused call to turn the auto-merge off waits and tries again', async () => {
  const disable = (args) => args.some((arg) => arg.includes('disablePullRequestAutoMerge'))
  const { state, sleeps, deps } = limited(disable, 1, { checks: [withFailed(REQUIRED_CHECKS[0])] })
  assert.equal(await mergeWhenGreen('7', { ...deps, reruns: 0 }), false)
  assert.ok(sleeps.includes(605_000))
  assert.ok(state.logs.includes('auto-merge off'))
})

test('a call that stays refused ends after the maximum number of waits', async () => {
  const { sleeps, deps } = limited(() => true, 100)
  assert.equal(await mergeWhenGreen('7', { ...deps, maxWaits: 2 }), false)
  assert.equal(sleeps.length, 2)
})

test('a draft pull request ends at once with a clear line and no poll', async () => {
  const { state, deps } = fake({ draft: true, checks: [pending] })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.match(state.logs.at(-1), /pull request 7 is a draft: no merge/)
  assert.deepEqual(state.calls, ['GET repos/twin-digital/opus/pulls/7'])
})
