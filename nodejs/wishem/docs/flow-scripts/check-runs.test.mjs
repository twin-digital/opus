// Usage: node --test check-runs.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkState, mergeArguments, REQUIRED_CHECKS } from './check-runs.mjs'

const run = (name, status, conclusion = null, head_sha = 'abc123') => ({ name, status, conclusion, head_sha })
const required = REQUIRED_CHECKS.map((name) => run(name, 'completed', 'success'))

test('the required checks are the checks of the ruleset of main', () => {
  assert.deepEqual(REQUIRED_CHECKS, [
    'lint-build-test',
    'ui-tests',
    'merge-checks',
    'renovate-changeset-present',
    'Socket Security: Pull Request Alerts',
  ])
})

test('a pass needs each required check, and gives the head SHA', () => {
  assert.deepEqual(checkState(required), { state: 'pass', failed: [], headSha: 'abc123' })
  for (const name of REQUIRED_CHECKS) {
    const runs = required.filter((r) => r.name !== name)
    assert.equal(checkState(runs).state, 'pending', name)
  }
})

test('more runs on the server than in the page is pending', () => {
  assert.equal(checkState(required, required.length + 1).state, 'pending')
  assert.equal(checkState(required, required.length).state, 'pass')
})

test('no check runs is pending', () => {
  assert.deepEqual(checkState([]), { state: 'pending', failed: [], headSha: null })
})

test('a required check missing is pending, also when each other run passed', () => {
  assert.equal(
    checkState([run('gate', 'completed', 'skipped'), run('ui-tests', 'completed', 'success')]).state,
    'pending',
  )
})

test('a run in progress is pending', () => {
  const runs = [...required, run('ui-tests', 'in_progress')]
  assert.equal(checkState(runs).state, 'pending')
})

test('each run complete with success or skipped passes', () => {
  const runs = [
    ...required,
    run('preview', 'completed', 'skipped'),
    run('Socket Security: Project Report', 'completed', 'neutral'),
  ]
  assert.deepEqual(checkState(runs), { state: 'pass', failed: [], headSha: 'abc123' })
})

test('a failed, cancelled, or timed out run fails and is listed', () => {
  for (const conclusion of ['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']) {
    const runs = [...required, run('extra', 'completed', conclusion)]
    assert.deepEqual(checkState(runs), { state: 'fail', failed: [`extra\t${conclusion}`], headSha: 'abc123' })
  }
})

test('a failed run while another run is in progress stays pending', () => {
  const runs = [run('lint-build-test', 'completed', 'failure'), run('ui-tests', 'queued')]
  assert.deepEqual(checkState(runs), { state: 'pending', failed: ['lint-build-test\tfailure'], headSha: 'abc123' })
})

test('the merge call carries the head SHA of the passed checks', () => {
  assert.deepEqual(mergeArguments('repos/o/r', '7', 'abc123'), [
    'api',
    '--method',
    'PUT',
    'repos/o/r/pulls/7/merge',
    '-f',
    'merge_method=squash',
    '-f',
    'sha=abc123',
  ])
})
