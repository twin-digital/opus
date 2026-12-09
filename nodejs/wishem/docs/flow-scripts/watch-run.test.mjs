// Usage: node --test watch-run.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { watchRun } from './watch-run.mjs'

const RUN = 'api repos/twin-digital/opus/actions/runs/555'
const JOBS = `${RUN}/jobs?per_page=100`
const LOG = 'run view 555 --job 2 --log-failed -R twin-digital/opus'

const make = (answers, over = {}) => {
  const calls = []
  const files = []
  const sleeps = []
  const deps = {
    gh: (args) => {
      const key = args.join(' ')
      calls.push(key)
      const answer = answers[key]
      const value =
        Array.isArray(answer) ?
          answer.length > 1 ?
            answer.shift()
          : answer[0]
        : answer
      if (value === undefined) throw new Error(`no answer for: ${key}`)
      if (value instanceof Error) throw value
      return typeof value === 'string' ? value : JSON.stringify(value)
    },
    sleep: async (ms) => sleeps.push(ms),
    write: (dir, name, text) => files.push([dir, name, text]),
    dir: (run) => `/state/land/ci/${run}`,
    ...over,
  }
  return { deps, calls, files, sleeps }
}
const done = (conclusion) => ({ status: 'completed', conclusion })

test('waits until the run ends and reads no job of a green run', async () => {
  const { deps, calls, files, sleeps } = make({
    [RUN]: [{ status: 'queued' }, { status: 'in_progress' }, done('success')],
  })
  assert.deepEqual(await watchRun('555', deps), { state: 'green', jobs: [], lines: [] })
  assert.deepEqual(calls, [RUN, RUN, RUN])
  assert.deepEqual(sleeps, [60_000, 60_000])
  assert.deepEqual(files, [])
})

test('saves the log of each failed job and gives its failure lines', async () => {
  const { deps, files } = make({
    [RUN]: done('failure'),
    [JOBS]: {
      jobs: [
        { id: 1, name: 'lint-build-test', status: 'completed', conclusion: 'success' },
        { id: 2, name: 'ui tests (2/4)', status: 'completed', conclusion: 'failure' },
        { id: 3, name: 'deploy', status: 'completed', conclusion: 'skipped' },
      ],
    },
    [LOG]: 'ui\tstep\t2026-12-09T00:00:00.0Z ok line\nui\tstep\t2026-12-09T00:00:01.0Z  FAIL  a.test.ts > one\n',
  })
  const result = await watchRun('555', deps)
  assert.deepEqual(result, {
    state: 'failed',
    jobs: ['ui tests (2/4)'],
    dir: '/state/land/ci/555',
    lines: ['--- ui tests (2/4) (/state/land/ci/555/ui_tests_2_4_.log)', 'FAIL  a.test.ts > one'],
  })
  assert.deepEqual(
    files.map(([dir, name]) => [dir, name]),
    [['/state/land/ci/555', 'ui_tests_2_4_.log']],
  )
  assert.match(files[0][2], /ok line/)
})

test('gives at most 30 failure lines for each job', async () => {
  const log = Array.from({ length: 35 }, (_, index) => `FAIL case ${index}`).join('\n')
  const { deps } = make({
    [RUN]: done('failure'),
    [JOBS]: { jobs: [{ id: 2, name: 'ui', status: 'completed', conclusion: 'failure' }] },
    [LOG]: log,
  })
  const { lines } = await watchRun('555', deps)
  assert.equal(lines.length, 31)
  assert.equal(lines.at(-1), 'FAIL case 29')
})

test('keeps the output of a log read that fails', async () => {
  const error = Object.assign(new Error('exit 1'), { stdout: 'part of the log', stderr: 'log not found' })
  const { deps, files } = make({
    [RUN]: done('failure'),
    [JOBS]: { jobs: [{ id: 2, name: 'ui', status: 'completed', conclusion: 'failure' }] },
    [LOG]: error,
  })
  const result = await watchRun('555', deps)
  assert.equal(files[0][2], 'part of the loglog not found')
  assert.deepEqual(result.lines, ['--- ui (/state/land/ci/555/ui.log)', 'no failure lines'])
})

test('a run that ends with no failed job gives its conclusion', async () => {
  const { deps } = make({ [RUN]: done('startup_failure'), [JOBS]: { jobs: [] } })
  assert.deepEqual(await watchRun('555', deps), { state: 'failed', jobs: ['startup_failure'], lines: [] })
})

test('a cancelled run is not a failure and reads no job', async () => {
  const { deps, calls } = make({ [RUN]: done('cancelled') })
  assert.deepEqual(await watchRun('555', deps), { state: 'cancelled', jobs: [], lines: [] })
  assert.deepEqual(calls, [RUN])
})

test('a read that fails counts as one poll', async () => {
  const { deps, sleeps } = make({ [RUN]: [new Error('HTTP 502'), done('success')] })
  assert.equal((await watchRun('555', deps)).state, 'green')
  assert.equal(sleeps.length, 1)
})

test('stops after the poll limit', async () => {
  const { deps, calls } = make({ [RUN]: { status: 'in_progress' } }, { polls: 3 })
  assert.deepEqual(await watchRun('555', deps), { state: 'not finished', jobs: [], lines: [] })
  assert.equal(calls.length, 3)
})
