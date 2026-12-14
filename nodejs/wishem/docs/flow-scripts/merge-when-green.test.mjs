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
    ref: 'feature',
    body: '',
    mainHead: 'f'.repeat(40),
    // The runs of `main`: each read takes the next list, and the last one stays.
    runs: [[{ head_sha: 'f'.repeat(40), status: 'completed' }]],
    releaseShas: [],
    broken: {},
    disableWorks: true,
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
      if (!state.disableWorks) return { ok: false, out: 'HTTP 502' }
      state.autoMerge = args.some((arg) => arg.includes('enablePullRequestAutoMerge')) ? {} : null
      return { ok: true, out: '{}' }
    }
    if (path.includes('/actions/workflows/ci.yaml/runs?')) {
      if (state.broken.runs !== undefined) return state.broken.runs
      const runs = state.runs.length > 1 ? state.runs.shift() : state.runs[0]
      return { ok: true, out: JSON.stringify({ workflow_runs: runs }) }
    }
    if (path.endsWith('/commits/main')) {
      return state.broken.head ?? { ok: true, out: JSON.stringify({ sha: state.mainHead }) }
    }
    if (path.endsWith('/pulls') && path.includes('/commits/')) {
      const sha = path.split('/').at(-2)
      const ref = state.releaseShas.includes(sha) ? 'changeset-release/main' : 'feature'
      return state.broken.pulls ?? { ok: true, out: JSON.stringify([{ merge_commit_sha: sha, head: { ref } }]) }
    }
    if (path.endsWith('/check-runs?per_page=100')) {
      const runs = state.checks.length > 1 ? state.checks.shift() : state.checks[0]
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
        body: state.body,
        head: { sha: SHA, ref: state.ref },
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

test('turns no auto-merge on, and merges through REST when the checks pass', async () => {
  const { state, deps } = fake({ checks: [pending, green] })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(count(state, 'graphql'), 0)
  assert.equal(count(state, 'PUT repos/twin-digital/opus/pulls/7/merge'), 1)
})

test('turns off an auto-merge that is on', async () => {
  const { state, deps } = fake({ autoMerge: { merge_method: 'squash' }, checks: [pending, green] })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(state.autoMerge, null)
  assert.ok(state.calls.indexOf('GET graphql') < state.calls.findIndex((call) => call.includes('check-runs')))
})

test('does not merge when an auto-merge stays on', async () => {
  const { state, deps } = fake({ autoMerge: {}, disableWorks: false })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, '/merge'), 0)
  assert.match(state.logs.join('\n'), /auto-merge is STILL ON \(HTTP 502\)/)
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
  const { state, deps } = fake({ checks: [withFailed('ui-tests', 55)], autoMerge: {} })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(count(state, 'rerun-failed-jobs'), 1)
  assert.deepEqual(state.flakes, [{ pr: '7', run: '55', checks: 'ui-tests', result: 'failed again' }])
  assert.match(state.logs.join('\n'), /ui-tests\tfailure/)
  assert.equal(state.autoMerge, null)
  assert.equal(count(state, 'graphql'), 1)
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
  const { state, deps } = fake({ mergeWorks: false, mergeableState: 'behind' })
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
  const { state, deps } = fake({ notListed: 1 })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 3 }), false)
  assert.deepEqual(state.mergeCalls, [])
})

test('the merge call carries the head SHA of the check runs', async () => {
  const { state, deps } = fake()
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

test('a refused call to turn the auto-merge off waits and tries again', async () => {
  const disable = (args) => args.some((arg) => arg.includes('disablePullRequestAutoMerge'))
  const { state, sleeps, deps } = limited(disable, 1, { autoMerge: {} })
  assert.equal(await mergeWhenGreen('7', deps), true)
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

const RELEASE = 'a'.repeat(40)
const OTHER = 'b'.repeat(40)
const releaseRun = (status) => [{ head_sha: RELEASE, status }]
const merges = (state) => count(state, 'pulls/7/merge')

for (const status of ['queued', 'pending', 'in_progress', 'waiting']) {
  test(`does not merge while the run of main of a release merge is ${status}`, async () => {
    const { state, deps } = fake({ mainHead: RELEASE, releaseShas: [RELEASE], runs: [releaseRun(status)] })
    assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 3 }), false)
    assert.equal(merges(state), 0)
    assert.match(
      state.logs.at(-1),
      new RegExp(`no merge after 3 polls: the run of main of the release merge aaaaaaaa is ${status}`),
    )
  })
}

test('a release merge that is behind the head of main also holds the merge', async () => {
  const runs = [[{ head_sha: OTHER, status: 'pending' }, ...releaseRun('in_progress')]]
  const { state, deps } = fake({ mainHead: OTHER, releaseShas: [RELEASE], runs })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 2 }), false)
  assert.equal(merges(state), 0)
})

test('merges when the run of the release merge ends, and logs the wait one time', async () => {
  const runs = [releaseRun('in_progress'), releaseRun('in_progress'), releaseRun('completed')]
  const { state, deps } = fake({ mainHead: RELEASE, releaseShas: [RELEASE], runs })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(merges(state), 1)
  assert.equal(state.logs.filter((line) => line.startsWith('waits: ')).length, 1)
})

test('merges while the run of main of another merge is in progress', async () => {
  const { state, deps } = fake({ mainHead: OTHER, runs: [[{ head_sha: OTHER, status: 'in_progress' }]] })
  assert.equal(await mergeWhenGreen('7', deps), true)
  assert.equal(merges(state), 1)
})

test('does not merge while the release merge at the head of main has no run', async () => {
  const runs = [[{ head_sha: OTHER, status: 'completed' }]]
  const { state, deps } = fake({ mainHead: RELEASE, releaseShas: [RELEASE], runs })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 2 }), false)
  assert.equal(merges(state), 0)
  assert.match(state.logs.at(-1), /release merge aaaaaaaa has no run yet/)
})

const failed = { ok: false, out: 'HTTP 502' }
const answer = (value) => ({ ok: true, out: JSON.stringify(value) })
for (const [name, broken] of [
  ['the list of runs fails', { runs: failed }],
  ['the list of runs is not JSON', { runs: { ok: true, out: '<html>' } }],
  ['the list of runs has no list', { runs: answer({}) }],
  ['the list of runs is empty', { runs: answer({ workflow_runs: [] }) }],
  ['the head of main fails', { head: failed }],
  ['the head of main has no sha', { head: answer({}) }],
  ['the pull request of a commit fails', { pulls: failed }],
  ['the commit of an open run has no pull request', { pulls: answer([]) }],
]) {
  test(`does not merge when ${name}`, async () => {
    const { state, deps } = fake({ broken, runs: [[{ head_sha: OTHER, status: 'in_progress' }]] })
    assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 2 }), false)
    assert.equal(merges(state), 0)
    assert.match(state.logs.at(-1), /no merge after 2 polls: the run of main is not clear/)
  })
}

test('reads the run of main and merges in the merge lock', async () => {
  const { state, deps } = fake()
  assert.equal(await mergeWhenGreen('7', deps), true)
  const lock = state.calls.indexOf('lock')
  assert.ok(lock !== -1 && lock < state.calls.findIndex((call) => call.includes('ci.yaml/runs')))
})

const BODY = '# Releases\n## @thrashplay/wishem-ui@0.3.1\n\n### Patch Changes\n\n## @thrashplay/wishem@0.6.1\r\n'

test('refuses a release pull request with no --release, and prints its packages', async () => {
  const { state, deps } = fake({ ref: 'changeset-release/main', body: BODY, autoMerge: {} })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(merges(state), 0)
  assert.equal(state.autoMerge, null)
  assert.equal(
    state.logs.at(-1),
    'pull request 7 is a release: no merge without --release; packages: @thrashplay/wishem-ui@0.3.1, @thrashplay/wishem@0.6.1',
  )
})

test('says that it cannot list the packages of a release pull request with no headings', async () => {
  const { state, deps } = fake({ ref: 'changeset-release/main', body: null })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.match(state.logs.at(-1), /packages: not listed in the pull request body/)
})

test('merges a release pull request with --release', async () => {
  const { state, deps } = fake({ ref: 'changeset-release/main', body: BODY })
  assert.equal(await mergeWhenGreen('7', { ...deps, release: true }), true)
  assert.equal(merges(state), 1)
})

test('does not merge when the branch of the pull request is not readable', async () => {
  const { state, deps } = fake({ ref: undefined })
  assert.equal(await mergeWhenGreen('7', deps), false)
  assert.equal(merges(state), 0)
})

test('merges when an open commit is only associated with a release pull request', async () => {
  const pulls = answer([{ merge_commit_sha: RELEASE, head: { ref: 'changeset-release/main' } }])
  const { state, deps } = fake({ mainHead: OTHER, broken: { pulls }, runs: [[{ head_sha: OTHER, status: 'queued' }]] })
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 2 }), true)
  assert.equal(merges(state), 1)
})

test('a refused read of the run of main holds the poll with no wait for the reset', async () => {
  const isRuns = (args) => args.some((arg) => arg.includes('ci.yaml/runs'))
  const { state, sleeps, deps } = limited(isRuns)
  assert.equal(await mergeWhenGreen('7', { ...deps, maxPolls: 1 }), false)
  assert.equal(merges(state), 0)
  assert.ok(!sleeps.includes(605_000))
  assert.match(state.logs.at(-1), /the run of main is not clear/)
})

test('a refused merge frees the lock with no wait for the reset, and the next poll reads the runs again', async () => {
  const events = []
  const isMerge = (args) => {
    const match = args.some((arg) => arg.endsWith('/pulls/7/merge'))
    if (match) events.push('refused merge')
    return match
  }
  const { state, sleeps, deps } = limited(isMerge)
  const gh = (args) => {
    if (args.some((arg) => arg.includes('ci.yaml/runs'))) events.push('read runs')
    if (args.some((arg) => arg.endsWith('/pulls/7/merge'))) {
      const answer = deps.gh(args)
      if (answer.ok) events.push('merge')
      return answer
    }
    return deps.gh(args)
  }
  const withLock = async (run) => {
    events.push('lock')
    const result = await run()
    events.push('unlock')
    return result
  }
  assert.equal(await mergeWhenGreen('7', { ...deps, gh, withLock, maxPolls: 2 }), true)
  assert.ok(!sleeps.includes(605_000))
  assert.deepEqual(events, ['lock', 'read runs', 'refused merge', 'unlock', 'lock', 'read runs', 'merge', 'unlock'])
  assert.equal(merges(state), 1)
})
