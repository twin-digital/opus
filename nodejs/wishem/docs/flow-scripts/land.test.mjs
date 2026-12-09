// Usage: node --test land.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { land } from './land.mjs'

const make = (over = {}) => {
  const calls = []
  const log = []
  const deps = {
    merge: async (pr, { log: write }) => {
      calls.push(['merge', pr])
      write('auto-merge on')
      return true
    },
    after: async (argv) => {
      calls.push(['after', ...argv])
      return {
        output: 'pull request 7 merged abc\n#12 done\nrun 555\nrow dropped: a1\nworktree removed with branch x',
        code: 0,
      }
    },
    watch: async (run) => {
      calls.push(['watch', run])
      return { state: 'green', jobs: [], lines: [] }
    },
    writeLog: (pr, text) => log.push([pr, text]),
    logPath: (pr) => `/state/land/${pr}.log`,
    ...over,
  }
  return { deps, calls, log }
}
const ARGS = ['7', '--issue', '12', '--worktree', '/w/x', '--row', 'a1']

test('merges, runs the steps after the merge with the same arguments, and prints one line', async () => {
  const { deps, calls, log } = make()
  const result = await land(ARGS, deps)
  assert.deepEqual(result, { output: 'LAND 7 merged; after-merge ok; run 555 green; log /state/land/7.log', code: 0 })
  assert.deepEqual(calls, [
    ['merge', '7'],
    ['after', ...ARGS],
    ['watch', '555'],
  ])
  assert.match(log[0][1], /auto-merge on\n[\s\S]*#12 done/)
})

test('does not run the steps after the merge when the pull request is not merged', async () => {
  const { deps, calls } = make({
    merge: async (pr, { log }) => {
      log('ui-tests\tfailure')
      log('auto-merge off')
      return false
    },
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(result.output, 'LAND 7 NOT merged: ui-tests failure | auto-merge off; log /state/land/7.log')
  assert.deepEqual(calls, [])
})

test('names the first line of a step after the merge that failed', async () => {
  const { deps } = make({
    after: async () => ({
      output: 'pull request 7 merged abc\nno board item for #12\nrun 555\nworktree kept: it is locked',
      code: 1,
    }),
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    'LAND 7 merged; after-merge FAILED: no board item for #12 | worktree kept: it is locked; run 555 green; log /state/land/7.log',
  )
})

test('a step that throws gives one line and exit code 1', async () => {
  const { deps } = make({
    after: async () => {
      throw new Error('gh broke\nmore')
    },
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /^LAND 7 merged; after-merge FAILED: gh broke more/)
})

test('needs a number and one issue or --no-issue', async () => {
  const { deps, calls } = make()
  assert.equal((await land(['x', '--issue', '1'], deps)).code, 2)
  assert.equal((await land(['7'], deps)).code, 2)
  assert.deepEqual(calls, [])
  const result = await land(['7', '--no-issue'], deps)
  assert.deepEqual(result, { output: 'LAND 7 merged; no issue: after-merge not run; log /state/land/7.log', code: 0 })
  assert.deepEqual(calls, [['merge', '7']])
})

test('the line names a rerun of a failed check', async () => {
  const { deps } = make({
    merge: async (pr, { log }) => {
      log('rerun of the failed jobs of run 55: ui-tests, lint-build-test')
      return true
    },
  })
  const result = await land(ARGS, deps)
  assert.equal(
    result.output,
    'LAND 7 merged; rerun 1: ui-tests, lint-build-test; after-merge ok; run 555 green; log /state/land/7.log',
  )
  const failed = make({
    merge: async (pr, { log }) => {
      log('rerun of the failed jobs of run 55: ui-tests')
      log('ui-tests\tfailure')
      return false
    },
  })
  assert.match((await land(ARGS, failed.deps)).output, /^LAND 7 NOT merged; rerun 1: ui-tests: /)
})

test('a failed run of main gives exit code 1 and the folder of the logs', async () => {
  const { deps, log } = make({
    watch: async () => ({
      state: 'failed',
      jobs: ['ui-tests', 'lint-build-test'],
      dir: '/state/land/ci/555',
      lines: ['--- ui-tests (/state/land/ci/555/ui-tests.log)', 'FAIL a.test.ts > one'],
    }),
  })
  const result = await land(ARGS, deps)
  assert.deepEqual(result, {
    output:
      'LAND 7 merged; after-merge ok; run 555 FAILED: ui-tests, lint-build-test; ci log /state/land/ci/555; log /state/land/7.log',
    code: 1,
  })
  assert.match(log[0][1], /FAIL a\.test\.ts > one/)
})

test('a run of main that does not end, or a watch that throws, gives exit code 1', async () => {
  const late = make({ watch: async () => ({ state: 'not finished', jobs: [], lines: [] }) })
  assert.deepEqual(await land(ARGS, late.deps), {
    output: 'LAND 7 merged; after-merge ok; run 555 not finished; log /state/land/7.log',
    code: 1,
  })
  const broken = make({
    watch: async () => {
      throw new Error('gh broke\nmore')
    },
  })
  assert.deepEqual(await land(ARGS, broken.deps), {
    output: 'LAND 7 merged; after-merge ok; run 555 watch failed: gh broke more; log /state/land/7.log',
    code: 1,
  })
})

test('does not watch when the steps after the merge give no run, or with --no-issue', async () => {
  const { deps, calls } = make({
    after: async () => ({ output: 'pull request 7 merged abc\nno run of main within 60 s', code: 1 }),
  })
  const result = await land(ARGS, deps)
  assert.equal(result.output, 'LAND 7 merged; after-merge FAILED: no run of main within 60 s; log /state/land/7.log')
  assert.deepEqual(calls, [['merge', '7']])
  const none = make()
  await land(['7', '--no-issue'], none.deps)
  assert.deepEqual(none.calls, [['merge', '7']])
})

test('a cancelled run of main gives exit code 0', async () => {
  const { deps } = make({ watch: async () => ({ state: 'cancelled', jobs: [], lines: [] }) })
  assert.deepEqual(await land(ARGS, deps), {
    output: 'LAND 7 merged; after-merge ok; run 555 cancelled; log /state/land/7.log',
    code: 0,
  })
})

test('an unexpected error ends with exit code 1 and one line', async () => {
  const { deps } = make({
    writeLog: () => {
      throw new Error('disk full')
    },
  })
  const result = await land(ARGS, deps)
  assert.deepEqual(result, { output: 'LAND 7 FAILED: disk full', code: 1 })
})

test('a watch result with an unknown state and no jobs ends with exit code 1 and one line', async () => {
  const { deps } = make({ watch: async () => ({ state: 'timeout', lines: [] }) })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(result.output.split('\n').length, 1)
  assert.match(result.output, /run 555 timeout: ; log /)
})

test('a merge that is not done, a failed watch, and a failed after-merge each end with exit code 1', async () => {
  for (const over of [
    { merge: async () => false },
    { merge: async () => Promise.reject(new Error('refused')) },
    { watch: async () => Promise.reject(new Error('net')) },
    { after: async () => ({ output: 'after-merge failed', code: 1 }) },
  ]) {
    const result = await land(ARGS, make(over).deps)
    assert.equal(result.code, 1)
    assert.equal(result.output.split('\n').length, 1)
  }
})
