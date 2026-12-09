// Usage: node --test land.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

// land.mjs reads the state folder at its import, so the test sets it first.
const STATE = fresh()
process.env.WISHEM_STATE_DIR = STATE
const { land } = await import('./land.mjs')

const make = (over = {}) => {
  const calls = []
  const log = []
  const evs = []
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
    event: (fields) => evs.push(fields),
    writeLog: (pr, text) => log.push([pr, text]),
    logPath: (pr) => `/state/land/${pr}.log`,
    gateOn: () => true,
    milestone: () => '[WSH] R1 Sandbox',
    closeRuling: () => false,
    draft: () => false,
    ready: () => ({ ok: true, out: '' }),
    rulingPath: (issue) => `/state/reports/${issue}/${issue}-close-rulings.txt`,
    ...over,
  }
  return { deps, calls, log, evs }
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
      output: 'pull request 7 merged abc\nrow not dropped: no match\nrun 555\nworktree kept: it is locked',
      code: 1,
    }),
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    'LAND 7 merged; after-merge FAILED: row not dropped: no match | worktree kept: it is locked; run 555 green; log /state/land/7.log',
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
  assert.match(result.output, /run 555 timeout; log /)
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

// Gate G3.
const STABILITY = '[WSH] CI Stability'
test('G3 refuses an --issue of the milestone CI Stability that has no rulings file for the close, before the merge', async () => {
  const { deps, calls, log } = make({ milestone: (issue) => (issue === '13' ? STABILITY : '') })
  const result = await land(['7', '--issue', '12', '13', '--row', 'a1'], deps)
  assert.deepEqual(result, {
    output:
      'LAND 7 NOT merged: gate G3: #13 is in the milestone [WSH] CI Stability and has no rulings file for the close (/state/reports/13/13-close-rulings.txt). Ask for the ruling (flow/rulings.md); log /state/land/7.log',
    code: 1,
  })
  assert.deepEqual(calls, [])
  assert.match(log[0][1], /gate G3: #13 is in the milestone/)
})
test('G3 permits the merge with the rulings file for the close, and for an issue of each other milestone', async () => {
  const seen = []
  const withRuling = make({
    milestone: () => STABILITY,
    closeRuling: (issue) => {
      seen.push(issue)
      return true
    },
  })
  assert.equal((await land(['7', '--issue', '12', '13'], withRuling.deps)).code, 0)
  assert.deepEqual(seen, ['12', '13'])
  assert.deepEqual(withRuling.calls[0], ['merge', '7'])
  const read = []
  const other = make({
    milestone: (issue) => {
      read.push(issue)
      return null
    },
  })
  assert.equal((await land(ARGS, other.deps)).code, 0)
  assert.deepEqual(read, ['12'])
  assert.deepEqual(other.calls[0], ['merge', '7'])
})
test('G3: only the rulings file of the step close counts, in the report folder of the issue', async () => {
  const { closeRuling: _c, rulingPath: _p, ...deps } = make({ milestone: () => STABILITY }).deps
  const folder = join(STATE, 'reports/13')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, '13-plan-rulings.txt'), 'Ruling R1: x\n')
  const refused = await land(['7', '--issue', '13'], deps)
  assert.equal(refused.code, 1)
  assert.ok(
    refused.output.startsWith(
      `LAND 7 NOT merged: gate G3: #13 is in the milestone [WSH] CI Stability and has no rulings file for the close (${join(folder, '13-close-rulings.txt')}).`,
    ),
    refused.output,
  )
  writeFileSync(join(folder, '13-close-rulings.txt'), 'Ruling R1: close\n')
  assert.equal((await land(['7', '--issue', '13'], deps)).code, 0)
})
test('G3 refuses when it cannot read the milestone', async () => {
  const { deps, calls } = make({
    milestone: () => {
      throw new Error('HTTP 502\nbad gateway')
    },
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.equal(
    result.output,
    'LAND 7 NOT merged: gate G3 cannot decide: the milestone of #12 is not readable (HTTP 502 bad gateway); log /state/land/7.log',
  )
  assert.deepEqual(calls, [])
})
test('G3: the switch gates.G3 turns it off, and --no-issue reads no milestone', async () => {
  const off = make({ gateOn: () => false, milestone: () => STABILITY })
  assert.equal((await land(ARGS, off.deps)).code, 0)
  const none = make({
    milestone: () => {
      throw new Error('not read')
    },
  })
  assert.equal((await land(['7', '--no-issue'], none.deps)).code, 0)
})

const ARGS2 = ['7', '--issue', '12', '13']

test('writes land-started and merged for each issue, and no land-failed on success', async () => {
  const { deps, evs } = make()
  await land(ARGS2, deps)
  assert.deepEqual(evs, [
    { ev: 'land-started', issue: 12, pr: 7, by: 'land' },
    { ev: 'land-started', issue: 13, pr: 7, by: 'land' },
    { ev: 'merged', issue: 12, pr: 7, by: 'land' },
    { ev: 'merged', issue: 13, pr: 7, by: 'land' },
  ])
})
test('writes land-failed with the reason when the pull request is not merged', async () => {
  const { deps, evs } = make({
    merge: async (_pr, { log }) => {
      log('ui-tests\tfailure')
      return false
    },
  })
  const result = await land(ARGS, deps)
  const failed = evs.filter((e) => e.ev === 'land-failed')
  assert.equal(failed.length, 1)
  assert.deepEqual(
    { ...failed[0], why: undefined },
    { ev: 'land-failed', issue: 12, pr: 7, by: 'land', why: undefined },
  )
  assert.match(failed[0].why, /^NOT merged/)
  assert.match(failed[0].why, /ui-tests/)
  assert.equal(
    evs.some((e) => e.ev === 'merged'),
    false,
  )
  assert.equal(result.code, 1)
})
test('writes merged, then land-failed, when after-merge fails', async () => {
  const { deps, evs } = make({
    after: async () => ({ output: 'run 555\nworktree kept: it has a changed file', code: 1 }),
  })
  await land(ARGS, deps)
  assert.deepEqual(
    evs.map((e) => e.ev),
    ['land-started', 'merged', 'land-failed'],
  )
  assert.match(evs.at(-1).why, /after-merge FAILED: worktree kept: it has a changed file/)
})
test('writes land-failed when the run of main fails', async () => {
  const { deps, evs } = make({ watch: async () => ({ state: 'failed', jobs: ['unit'], lines: [] }) })
  await land(ARGS, deps)
  assert.match(evs.at(-1).why, /run 555 FAILED: unit/)
})
test('writes land-failed when the gate refuses, with no land-started', async () => {
  const { deps, evs } = make({ milestone: () => '[WSH] CI Stability' })
  await land(ARGS, deps)
  assert.deepEqual(
    evs.map((e) => e.ev),
    ['land-failed'],
  )
  assert.match(evs[0].why, /gate G3/)
})
test('writes land-failed for an unexpected error', async () => {
  const { deps, evs } = make({
    after: async () => ({ output: 'x', code: 0 }),
    watch: async () => {
      throw new Error('x')
    },
    writeLog: () => {
      throw new Error('log disk full')
    },
  })
  const result = await land(ARGS, deps)
  assert.match(result.output, /FAILED: log disk full/)
  assert.match(evs.at(-1).why, /FAILED: log disk full/)
})
test('--no-issue writes no event, and a fault of the write changes nothing', async () => {
  const { deps, evs } = make()
  await land(['7', '--no-issue'], deps)
  assert.deepEqual(evs, [])
  const bad = make({
    event: () => {
      throw new Error('boom')
    },
  })
  assert.equal((await land(ARGS, bad.deps)).code, 0)
})

test('the default writer appends the events to the work folder of the state folder', async () => {
  const { deps } = make()
  delete deps.event
  await land(['8', '--issue', '14'], deps)
  const day = new Date().toISOString().slice(0, 10)
  const lines = readFileSync(join(STATE, 'work', `events-${day}.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.deepEqual(
    lines.map(({ ev, issue, pr, by }) => ({ ev, issue, pr, by })),
    [
      { ev: 'land-started', issue: 14, pr: 8, by: 'land' },
      { ev: 'merged', issue: 14, pr: 8, by: 'land' },
    ],
  )
})

test('a draft pull request gets `gh pr ready` before the merge, then merges', async () => {
  const order = []
  const { deps, calls } = make({
    event: (fields) => order.push(fields.ev),
    draft: (pr) => {
      calls.push(['draft', pr])
      order.push('draft')
      return true
    },
    ready: (pr) => {
      calls.push(['ready', pr])
      order.push('ready')
      return { ok: true, out: '' }
    },
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 0)
  assert.deepEqual(calls.slice(0, 3), [
    ['draft', '7'],
    ['ready', '7'],
    ['merge', '7'],
  ])
  assert.deepEqual(order.slice(0, 3), ['land-started', 'draft', 'ready'])
})

test('G3 refuses a draft pull request before the draft read and before `gh pr ready`', async () => {
  const { deps, calls } = make({
    milestone: () => '[WSH] CI Stability',
    closeRuling: () => false,
    draft: (pr) => {
      calls.push(['draft', pr])
      return true
    },
    ready: (pr) => {
      calls.push(['ready', pr])
      return { ok: true, out: '' }
    },
  })
  const result = await land(['7', '--issue', '13'], deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /^LAND 7 NOT merged: gate G3/)
  assert.deepEqual(calls, [])
})

test('a pull request that is not a draft gets no `gh pr ready`', async () => {
  const { deps, calls } = make({
    ready: () => {
      calls.push(['ready'])
      return { ok: true, out: '' }
    },
  })
  await land(ARGS, deps)
  assert.equal(
    calls.some((call) => call[0] === 'ready'),
    false,
  )
})

test('ends with `NOT merged: draft` when `gh pr ready` fails, and does not merge', async () => {
  const { deps, calls, evs } = make({
    draft: () => true,
    ready: () => ({ ok: false, out: 'GraphQL: not allowed' }),
  })
  const result = await land(ARGS, deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /^LAND 7 NOT merged: draft/)
  assert.deepEqual(calls, [])
  assert.equal(evs.at(-1).ev, 'land-failed')
})

test('ends with `NOT merged: draft` when the read of the draft field fails', async () => {
  const { deps, calls } = make({
    draft: () => {
      throw new Error('HTTP 502')
    },
  })
  const result = await land(['7', '--no-issue'], deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /^LAND 7 NOT merged: draft/)
  assert.deepEqual(calls, [])
})

test('a read fault with an empty stderr gives the message of the error in the reason', async () => {
  const { deps } = make({
    draft: () => {
      throw Object.assign(new Error('spawn gh ENOENT'), { stderr: '' })
    },
  })
  const result = await land(['7', '--no-issue'], deps)
  assert.match(result.output, /draft \(the draft field is not readable: spawn gh ENOENT\)/)
})
