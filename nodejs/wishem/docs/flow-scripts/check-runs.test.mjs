// Usage: node --test check-runs.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkState } from './check-runs.mjs'

const run = (name, status, conclusion = null) => ({ name, status, conclusion })

test('no check runs is pending', () => {
  assert.deepEqual(checkState([]), { state: 'pending', failed: [] })
})

test('the required check missing is pending, also when each other run passed', () => {
  assert.equal(
    checkState([run('gate', 'completed', 'skipped'), run('ui-tests', 'completed', 'success')]).state,
    'pending',
  )
})

test('a run in progress is pending', () => {
  const runs = [run('lint-build-test', 'completed', 'success'), run('ui-tests', 'in_progress')]
  assert.equal(checkState(runs).state, 'pending')
})

test('each run complete with success or skipped passes', () => {
  const runs = [
    run('lint-build-test', 'completed', 'success'),
    run('ui-tests', 'completed', 'success'),
    run('preview', 'completed', 'skipped'),
    run('Socket Security: Project Report', 'completed', 'neutral'),
  ]
  assert.deepEqual(checkState(runs), { state: 'pass', failed: [] })
})

test('a failed, cancelled, or timed out run fails and is listed', () => {
  for (const conclusion of ['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']) {
    const runs = [run('lint-build-test', 'completed', 'success'), run('ui-tests', 'completed', conclusion)]
    assert.deepEqual(checkState(runs), { state: 'fail', failed: [`ui-tests\t${conclusion}`] })
  }
})

test('a failed run while another run is in progress stays pending', () => {
  const runs = [run('lint-build-test', 'completed', 'failure'), run('ui-tests', 'queued')]
  assert.deepEqual(checkState(runs), { state: 'pending', failed: ['lint-build-test\tfailure'] })
})
