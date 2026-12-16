// Usage: node --test land.test.mjs
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fresh } from './control-fixture.mjs'

// land.mjs reads the state folder at its import, so the test sets it first.
const STATE = fresh()
process.env.WISHEM_STATE_DIR = STATE
const { land, samePatch } = await import('./land.mjs')
const { reviewRecord } = await import('./review-record.mjs')
const REVIEWED = '1'.repeat(40)
const PUSHED = '2'.repeat(40)

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const FLOW = 'nodejs/wishem/docs/flow-scripts'
const here = dirname(fileURLToPath(import.meta.url))
const CURRENT = { state: 'current', dir: 'x', changed: [], missing: [] }

// The files that `script` imports, with the files that those import.
const closureOf = (script) => {
  const seen = new Set()
  const queue = [script]
  while (queue.length > 0) {
    const name = queue.pop()
    if (seen.has(name)) continue
    seen.add(name)
    for (const m of readFileSync(join(here, name), 'utf8').matchAll(/(?:from |import\()\s*'\.\/([^']+)'/g))
      queue.push(m[1])
  }
  return [...seen]
}

// Runs a copy of `script` (one file changed) with the working directory in a repository whose `origin/main` holds the original files.
const spawnOldCopy = (script, args) => {
  const names = closureOf(script)
  const repo = mkdtempSync(join(tmpdir(), 'copy-spawn-repo-'))
  const copy = mkdtempSync(join(tmpdir(), 'copy-spawn-copy-'))
  const state = mkdtempSync(join(tmpdir(), 'copy-spawn-state-'))
  const bin = mkdtempSync(join(tmpdir(), 'copy-spawn-bin-'))
  temps.push(repo, copy, state, bin)
  mkdirSync(join(repo, FLOW), { recursive: true })
  for (const name of names) {
    copyFileSync(join(here, name), join(repo, FLOW, name))
    copyFileSync(join(here, name), join(copy, name))
  }
  appendFileSync(join(copy, names[0]), '\n// changed\n')
  const gitPath = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
  symlinkSync(gitPath, join(bin, 'git'))
  const genv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }
  const g = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], {
      cwd: repo,
      env: genv,
      timeout: 30000,
    })
  g('init', '-q', '-b', 'main')
  g('add', '.')
  g('commit', '-q', '-m', 'one')
  g('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const env = { ...genv, WISHEM_STATE_DIR: state, PATH: bin, HOME: state }
  delete env.GH_TOKEN
  delete env.GITHUB_TOKEN
  const run = spawnSync(process.execPath, [join(copy, script), ...args], {
    cwd: repo,
    env,
    encoding: 'utf8',
    timeout: 30000,
  })
  return { run, state }
}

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
    changeFolders: () => [],
    draft: () => false,
    ready: () => ({ ok: true, out: '' }),
    rulingPath: (issue) => `/state/reports/${issue}/${issue}-close-rulings.txt`,
    copyCheck: () => CURRENT,
    selfRefresh: async () => ({}),
    prInfo: () => ({ sha: REVIEWED, ref: 'feature', files: [] }),
    compare: () => ({ files: [], behind: 0 }),
    sameDiff: () => false,

    readRecord: () => ({ head: REVIEWED, c: 0, i: 0 }),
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

const refuses = async (result, pattern) => {
  const { deps, calls, log, evs } = make({ copyCheck: () => result })
  const out = await land(ARGS, deps)
  assert.equal(out.code, 1)
  assert.match(out.output, pattern)
  assert.doesNotMatch(out.output, /; log /)
  assert.deepEqual(calls, [])
  assert.deepEqual(log, [])
  assert.deepEqual(evs, [])
}

test('refuses an old copy: one line, exit 1, no merge, no log, no event', async () => {
  await refuses(
    { state: 'old', dir: '/c', changed: ['a.mjs'], missing: [] },
    /^LAND 7 NOT run: copy of the flow scripts at \/c differs from origin\/main: 1 files differ \(a\.mjs\); run node .*refresh-flow-main\.mjs/,
  )
})

test('gives the arguments, with --release, to the refresh of an old copy', async () => {
  const given = []
  const { deps, calls } = make({
    copyCheck: () => ({ state: 'old', dir: '/c', changed: ['a.mjs'], missing: [] }),
    selfRefresh: async (argv) => {
      given.push(argv)
      return { result: { output: '', code: 3 } }
    },
  })
  assert.deepEqual(await land([...ARGS, '--release'], deps), { output: '', code: 3 })
  assert.deepEqual(given, [[...ARGS, '--release']])
  assert.deepEqual(calls, [])
})

test('refuses a copy that is not checked', async () => {
  await refuses(
    { state: 'unknown', dir: '/c', changed: [], missing: [], error: 'no repo' },
    /^LAND 7 NOT run: copy of the flow scripts at \/c not checked: no repo/,
  )
})

test('keeps exit 2 for a usage fault, without the copy check', async () => {
  const { deps } = make({
    copyCheck: () => {
      throw new Error('the check must not run')
    },
  })
  assert.equal((await land(['x'], deps)).code, 2)
})

test('gives its check result to the steps after the merge', async () => {
  const result = { state: 'current', dir: '/c', changed: [], missing: [] }
  let given
  const { deps } = make({
    copyCheck: () => result,
    after: async (argv, overrides) => {
      given = overrides
      return { output: 'pull request 7 merged abc', code: 0 }
    },
  })
  assert.equal((await land(ARGS, deps)).code, 0)
  assert.deepEqual(given.copyCheck(), result)
})

test('the default copyCheck refuses a copy that differs from origin/main', { timeout: 60000 }, () => {
  const { run, state } = spawnOldCopy('land.mjs', ['7', '--issue', '12'])
  assert.equal(run.status, 1, `${run.stdout}${run.stderr}`)
  assert.match(run.stdout, /^LAND 7 NOT run: copy of the flow scripts/)
  assert.equal(existsSync(join(state, 'land')), false)
})

// The review record. These tests use the record that review-record.mjs writes.
const record = (pr, head, ...ids) => {
  const report = join(STATE, `report-${pr}.txt`)
  const lines = [`Head: ${head}`, ...ids.map((id) => `Finding ${id}: a claim`), `Findings: ${ids.length}`]
  writeFileSync(report, `${lines.join('\n')}\n`)
  assert.equal(reviewRecord(['add', pr, report]).code, 0)
}
const reviewed = (over) => {
  const made = make(over)
  delete made.deps.readRecord
  return made
}
const pull = (sha, files = [], ref = 'feature') => ({ prInfo: () => ({ sha, ref, files }) })
const refusal = async (pr, made, text) => {
  assert.deepEqual(await land([pr, '--issue', '12'], made.deps), {
    output: `LAND ${pr} NOT merged: ${text}; log /state/land/${pr}.log`,
    code: 1,
  })
  assert.deepEqual(made.calls, [])
  assert.deepEqual(
    made.evs.map((e) => e.ev),
    ['land-failed'],
  )
}

test('refuses when the newest review entry has an Important or Critical finding', async () => {
  record('21', REVIEWED, 'I1', 'M1')
  await refusal('21', reviewed(pull(REVIEWED)), 'review 11111111 has C=0 I=1: fix and re-review')
  record('22', REVIEWED, 'T1-C1')
  await refusal('22', reviewed(pull(REVIEWED)), 'review 11111111 has C=1 I=0: fix and re-review')
})

test('merges when the re-review of the head has no Important or Critical finding', async () => {
  record('23', REVIEWED, 'I1')
  record('23', PUSHED, 'M2')
  const made = reviewed(pull(PUSHED))
  assert.deepEqual(await land(['23', '--no-issue'], made.deps), {
    output: 'LAND 23 merged; no issue: after-merge not run; log /state/land/23.log',
    code: 0,
  })
})

test('refuses when a change of code is pushed after the re-review', async () => {
  record('24', REVIEWED)
  const seen = []
  const made = reviewed({
    ...pull(PUSHED, ['openspec/x.json', `${FLOW}/land.mjs`]),
    compare: (from, to) => {
      seen.push([from, to])
      return { files: ['openspec/x.json', `${FLOW}/land.mjs`], behind: 0 }
    },
  })
  await refusal('24', made, 'no review read 22222222 (last review 11111111)')
  assert.deepEqual(seen, [[REVIEWED, PUSHED]])
})

test('merges when only text files changed after the review', async () => {
  record('25', REVIEWED)
  const files = ['openspec/changes/x/tasks.json', '.changeset/config.json', 'nodejs/wishem/CLAUDE.md']
  const made = reviewed({ ...pull(PUSHED, files), compare: () => ({ files, behind: 0 }) })
  assert.equal((await land(['25', '--issue', '12'], made.deps)).code, 0)
})

test('merges when a merge of main changed only files that the pull request does not change', async () => {
  record('29', REVIEWED)
  const made = reviewed({
    ...pull(PUSHED, [`${FLOW}/land.mjs`]),
    compare: () => ({ files: ['nodejs/wishem/hub/src/index.ts', `${FLOW}/scripts.mjs`], behind: 0 }),
  })
  assert.equal((await land(['29', '--no-issue'], made.deps)).code, 0)
})

test('merges when main changed a file of the pull request and the diff of the pull request is the same', async () => {
  record('32', REVIEWED)
  const files = [`${FLOW}/land.mjs`]
  const seen = []
  const made = reviewed({
    ...pull(PUSHED, files),
    compare: () => ({ files, behind: 0 }),
    sameDiff: (...args) => {
      seen.push(args)
      return true
    },
  })
  assert.equal((await land(['32', '--no-issue'], made.deps)).code, 0)
  assert.deepEqual(seen, [['32', REVIEWED, PUSHED, `${FLOW}/land.mjs`]])
})

test('refuses when the diff of the pull request for a file changed after the review', async () => {
  record('33', REVIEWED)
  const files = [`${FLOW}/land.mjs`, `${FLOW}/scripts.mjs`]
  const made = reviewed({
    ...pull(PUSHED, files),
    compare: () => ({ files, behind: 0 }),
    sameDiff: (_pr, _from, _to, file) => file === `${FLOW}/land.mjs`,
  })
  await refusal('33', made, 'no review read 22222222 (last review 11111111)')
})

test('refuses when the diff cannot be read', async () => {
  record('34', REVIEWED)
  const files = [`${FLOW}/land.mjs`]
  const made = reviewed({
    ...pull(PUSHED, files),
    compare: () => ({ files, behind: 0 }),
    sameDiff: () => {
      throw new Error('too many files')
    },
  })
  await refusal('34', made, 'no review read 22222222 (last review 11111111)')
})

test('refuses when a flow .md file of the pull request changed after the review', async () => {
  record('30', REVIEWED)
  const files = ['nodejs/wishem/docs/flow/x.md']
  const made = reviewed({ ...pull(PUSHED, files), compare: () => ({ files, behind: 0 }) })
  await refusal('30', made, 'no review read 22222222 (last review 11111111)')
})

test('refuses a head that is behind the reviewed head', async () => {
  record('31', REVIEWED)
  const made = reviewed({ ...pull(PUSHED), compare: () => ({ files: [], behind: 1 }) })
  await refusal('31', made, 'no review read 22222222 (last review 11111111)')
})

test('refuses a pull request with no entry that changes a flow file or code of Wishem', async () => {
  for (const file of [
    'nodejs/wishem/docs/autonomous-flow.md',
    'nodejs/wishem/docs/flow/scripts.md',
    'nodejs/wishem/docs/flow-scripts/land.mjs',
    'nodejs/wishem/docs/break-test-rules.md',
    '.claude/hooks/on-session-start',
    '.claude/settings.json',
    'nodejs/wishem/hub/src/index.ts',
  ]) {
    const made = reviewed(pull(REVIEWED, ['openspec/x.md', file]))
    await refusal('26', made, 'no review record: run review-record.mjs add 26 <report>')
  }
})

test('merges a pull request with no entry that needs no review, and says so', async () => {
  const docs = reviewed(
    pull(REVIEWED, ['nodejs/wishem/docs/architecture/a.svg', 'nodejs/wishem/hub/README.md', 'openspec/x.md']),
  )
  assert.deepEqual(await land(['27', '--no-issue'], docs.deps), {
    output: 'LAND 27 merged; no issue: after-merge not run; review: not needed; log /state/land/27.log',
    code: 0,
  })
})

test('merges Version Packages with no entry', async () => {
  const made = reviewed(pull(REVIEWED, ['nodejs/wishem/hub/package.json'], 'changeset-release/main'))
  assert.equal((await land(['28', '--no-issue'], made.deps)).code, 0)
})

test('a read of the pull request that fails stops the merge', async () => {
  const made = reviewed({
    prInfo: () => {
      throw new Error('HTTP 502')
    },
  })
  assert.deepEqual(await land(ARGS, made.deps), { output: 'LAND 7 FAILED: HTTP 502', code: 1 })
  assert.deepEqual(made.calls, [])
})

test('passes --release to the merge, and not to the steps after the merge', async () => {
  const seen = []
  const merge = async (pr, { release }) => {
    seen.push(release)
    return true
  }
  const { deps, calls } = make({ merge })
  assert.equal((await land([...ARGS, '--release'], deps)).code, 0)
  assert.equal((await land(ARGS, deps)).code, 0)
  assert.deepEqual(seen, [true, false])
  assert.deepEqual(
    calls.find((call) => call[0] === 'after'),
    ['after', ...ARGS],
  )
})

test('takes --release with --no-issue', async () => {
  const { deps } = make()
  const result = await land(['7', '--no-issue', '--release'], deps)
  assert.equal(result.code, 0)
  assert.match(result.output, /^LAND 7 merged; no issue/)
})

test('the line of a release pull request with no --release names the argument and the packages', async () => {
  const merge = async (pr, { log, release }) => {
    assert.equal(release, false)
    log('pull request 7 is a release: no merge without --release; packages: a@1.0.0')
    return false
  }
  const { deps } = make({ merge })
  const result = await land(['7', '--no-issue'], deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /NOT merged: .*without --release; packages: a@1\.0\.0/)
})

// The comment of `--comment`.
const commentFile = (text = 'merged: done\n') => {
  const dir = mkdtempSync(join(tmpdir(), 'land-comment-'))
  temps.push(dir)
  const path = join(dir, 'comment.md')
  writeFileSync(path, text)
  return path
}
const commenting = (over = {}) => {
  const made = make(over)
  made.deps.comment ??= (issue, body) => made.calls.push(['comment', issue, body])
  return made
}

test('posts the comment on the issue after the merge, and gives the option to no step after it', async () => {
  const { deps, calls } = commenting()
  const result = await land([...ARGS, '--comment', commentFile()], deps)
  assert.deepEqual(result, { output: 'LAND 7 merged; after-merge ok; run 555 green; log /state/land/7.log', code: 0 })
  assert.deepEqual(calls, [
    ['merge', '7'],
    ['comment', '12', 'merged: done\n'],
    ['after', ...ARGS],
    ['watch', '555'],
  ])
})

test('posts the comment on each issue of --issue, with the text of the file before the merge', async () => {
  const path = commentFile('one\n')
  const { deps, calls } = commenting({
    merge: async () => {
      rmSync(path)
      return true
    },
  })
  assert.equal((await land(['7', '--comment', path, '--issue', '12', '13'], deps)).code, 0)
  assert.deepEqual(
    calls.filter((call) => call[0] === 'comment'),
    [
      ['comment', '12', 'one\n'],
      ['comment', '13', 'one\n'],
    ],
  )
})

test('a merge that fails, or a gate that refuses, posts no comment', async () => {
  for (const over of [
    { merge: async () => false },
    { merge: async () => Promise.reject(new Error('refused')) },
    { milestone: () => STABILITY },
    { draft: () => true, ready: () => ({ ok: false, out: 'no' }) },
    { readRecord: () => ({ head: REVIEWED, c: 1, i: 0 }) },
  ]) {
    const { deps, calls } = commenting(over)
    const result = await land([...ARGS, '--comment', commentFile()], deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /^LAND 7 NOT merged/)
    assert.deepEqual(
      calls.filter((call) => call[0] === 'comment'),
      [],
    )
  }
})

test('a comment that is not posted gives exit code 1, and the other steps run', async () => {
  const { deps, calls, log } = commenting({
    comment: () => {
      throw Object.assign(new Error('x'), { stderr: 'HTTP 502\nbad gateway' })
    },
  })
  const result = await land([...ARGS, '--comment', commentFile()], deps)
  assert.deepEqual(result, {
    output:
      'LAND 7 merged; comment FAILED on #12: HTTP 502 bad gateway; after-merge ok; run 555 green; log /state/land/7.log',
    code: 1,
  })
  assert.deepEqual(
    calls.map((call) => call[0]),
    ['merge', 'after', 'watch'],
  )
  assert.match(log[0][1], /comment FAILED on #12/)
})

test('a comment file that is not readable or is empty stops the land before the merge', async () => {
  for (const path of [join(STATE, 'no-such-comment.md'), commentFile(' \n')]) {
    const { deps, calls } = commenting()
    const result = await land([...ARGS, '--comment', path], deps)
    assert.equal(result.code, 1)
    assert.match(result.output, /^LAND 7 NOT merged: comment file /)
    assert.deepEqual(calls, [])
  }
})

test('--comment needs a file and an issue', async () => {
  const { deps, calls } = commenting()
  assert.equal((await land([...ARGS, '--comment'], deps)).code, 2)
  assert.equal((await land(['7', '--comment', '--issue', '12'], deps)).code, 2)
  assert.equal((await land(['7', '--no-issue', '--comment', commentFile()], deps)).code, 2)
  assert.deepEqual(calls, [])
})

test('the default comment step posts the text on the issue with gh', { timeout: 60000 }, async () => {
  const bin = mkdtempSync(join(tmpdir(), 'land-gh-'))
  temps.push(bin)
  const seen = join(bin, 'seen.json')
  const script = `#!${process.execPath}\nrequire('node:fs').writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args: process.argv.slice(2), org: process.env.GH_ORG }))\n`
  writeFileSync(join(bin, 'gh'), script, { mode: 0o755 })
  const { deps } = make()
  const path = process.env.PATH
  process.env.PATH = bin
  try {
    assert.equal((await land([...ARGS, '--comment', commentFile('@not-a-file\n')], deps)).code, 0)
  } finally {
    process.env.PATH = path
  }
  assert.deepEqual(JSON.parse(readFileSync(seen, 'utf8')), {
    args: ['api', '--method', 'POST', 'repos/twin-digital/opus/issues/12/comments', '-f', 'body=@not-a-file\n'],
    org: 'twin-digital',
  })
})

test('refuses a pull request whose change folder for the issue is not archived, and changes nothing on GitHub', async () => {
  const { deps, calls } = make({
    changeFolders: () => ['1641-problems-filters', '99-other'],
    draft: () => {
      calls.push(['draft'])
      return true
    },
    ready: () => {
      calls.push(['ready'])
      return { ok: true, out: '' }
    },
  })
  const result = await land(['7', '--issue', '1641'], deps)
  assert.match(result.output, /^LAND 7 NOT merged: change 1641-problems-filters is not archived; log /)
  assert.equal(result.code, 1)
  assert.deepEqual(calls, [])
})

test('merges when the head has only the change folders of other issues', async () => {
  const { deps } = make({ changeFolders: () => ['1642-other', '16410-x'] })
  const result = await land(['7', '--issue', '1641'], deps)
  assert.equal(result.code, 0)
})

test('a land with --no-issue does not read the change folders', async () => {
  const { deps } = make({
    changeFolders: () => {
      throw new Error('must not run')
    },
  })
  const result = await land(['7', '--no-issue'], deps)
  assert.equal(result.code, 0)
})

test('refuses when the change folders are not readable', async () => {
  const { deps, calls } = make({
    changeFolders: () => {
      throw new Error('boom')
    },
  })
  const result = await land(['7', '--issue', '12'], deps)
  assert.match(result.output, /^LAND 7 NOT merged: change folders are not readable: boom/)
  assert.deepEqual(calls, [])
})

// Runs `land` with the real default changeFolders and a fake gh on PATH that records its arguments.
const landWithFakeGh = async (argv, { folders, fail }) => {
  const bin = mkdtempSync(join(tmpdir(), 'land-gh-'))
  temps.push(bin)
  const seen = join(bin, 'seen.jsonl')
  const body = `
const fs = require('node:fs')
const args = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify({ args, org: process.env.GH_ORG }) + '\\n')
if (args.some((a) => a.includes('/contents/'))) {
  ${fail === undefined ? `process.stdout.write(${JSON.stringify(folders)})` : `process.stderr.write(${JSON.stringify(fail)}); process.exit(1)`}
} else process.stdout.write('abc\\n')
`
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}\n${body}`, { mode: 0o755 })
  const { deps, calls } = make()
  delete deps.changeFolders
  const path = process.env.PATH
  process.env.PATH = bin
  try {
    const result = await land(argv, deps)
    const requests = readFileSync(seen, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    return { result, calls, requests }
  } finally {
    process.env.PATH = path
  }
}

test(
  'the default change folder step reads the folders of the head with gh and refuses an open change',
  { timeout: 60000 },
  async () => {
    const { result, calls, requests } = await landWithFakeGh(['7', '--issue', '12'], { folders: 'archive\n12-x\n' })
    assert.equal(result.code, 1)
    assert.match(result.output, /^LAND 7 NOT merged: change 12-x is not archived; log /)
    assert.deepEqual(calls, [])
    const contents = requests.find((r) => r.args.some((a) => a.includes('/contents/')))
    assert.deepEqual(contents.args, [
      'api',
      'repos/twin-digital/opus/contents/openspec/changes?ref=abc',
      '--jq',
      '.[] | select(.type == "dir") | .name',
    ])
    assert.equal(contents.org, 'twin-digital')
  },
)

test(
  'the default change folder step gives no folders on HTTP 404 and the land merges',
  { timeout: 60000 },
  async () => {
    const { result } = await landWithFakeGh(['7', '--issue', '12'], { fail: 'gh: Not Found (HTTP 404)' })
    assert.equal(result.code, 0)
  },
)

test('the default change folder step refuses on HTTP 500 and changes nothing', { timeout: 60000 }, async () => {
  const { result, calls } = await landWithFakeGh(['7', '--issue', '12'], { fail: 'gh: Server Error (HTTP 500)' })
  assert.equal(result.code, 1)
  assert.match(result.output, /^LAND 7 NOT merged: change folders are not readable: gh: Server Error \(HTTP 500\)/)
  assert.deepEqual(calls, [])
})

test('refuses when the second issue has an open change folder', async () => {
  const { deps, calls } = make({ changeFolders: () => ['archive', '13-y'] })
  const result = await land(['7', '--issue', '12', '13'], deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /^LAND 7 NOT merged: change 13-y is not archived; log /)
  assert.deepEqual(calls, [])
})

const patchOf = (byHead) => (args) => {
  const head = /compare\/main\.\.\.(\w+)\?/.exec(args[0])[1]
  const value = byHead[head]
  if (value instanceof Error) throw value
  return value
}
const HUNK = (n) => `@@ -${n},3 +${n},4 @@ function a() {`
const BODY = ' ctx\n+added\n-removed\n ctx2'

test('samePatch: equal patches at both heads are the same', () => {
  const read = patchOf({ a: `${HUNK(1)}\n${BODY}`, b: `${HUNK(1)}\n${BODY}` })
  assert.equal(samePatch(read, 'a', 'b', 'f.mjs'), true)
})

test('samePatch: a changed + or - line is not the same', () => {
  const read = patchOf({ a: `${HUNK(1)}\n${BODY}`, b: `${HUNK(1)}\n${BODY.replace('+added', '+other')}` })
  assert.equal(samePatch(read, 'a', 'b', 'f.mjs'), false)
})

test('samePatch: an empty patch at both heads is not the same', () => {
  assert.equal(samePatch(patchOf({ a: '', b: '' }), 'a', 'b', 'f.mjs'), false)
})

test('samePatch: a missing file at the reviewed head is not the same', () => {
  assert.equal(samePatch(patchOf({ a: '', b: `${HUNK(1)}\n${BODY}` }), 'a', 'b', 'f.mjs'), false)
})

test('samePatch: a failed read throws', () => {
  const read = patchOf({ a: `${HUNK(1)}\n${BODY}`, b: new Error('gh failed') })
  assert.throws(() => samePatch(read, 'a', 'b', 'f.mjs'), /gh failed/)
})

test('samePatch: a different hunk line number or heading is the same', () => {
  const read = patchOf({ a: `${HUNK(1)}\n${BODY}`, b: `@@ -40,3 +41,4 @@ const b = 2\n${BODY}` })
  assert.equal(samePatch(read, 'a', 'b', 'f.mjs'), true)
})

test('samePatch: the same + and - lines with a different context are not the same', () => {
  const read = patchOf({ a: `${HUNK(1)}\n${BODY}`, b: `${HUNK(1)}\n${BODY.replace('ctx2', 'ctx3')}` })
  assert.equal(samePatch(read, 'a', 'b', 'f.mjs'), false)
})

test('samePatch: reads the patch of the file in compare main...<head> with the file name in the filter', () => {
  const seen = []
  samePatch(
    (args) => {
      seen.push(args)
      return 'x'
    },
    'a',
    'b',
    'f"g.mjs',
  )
  assert.deepEqual(seen, [
    [
      'repos/twin-digital/opus/compare/main...a?per_page=300',
      '--jq',
      '.files[] | select(.filename == "f\\"g.mjs") | .patch // ""',
    ],
    [
      'repos/twin-digital/opus/compare/main...b?per_page=300',
      '--jq',
      '.files[] | select(.filename == "f\\"g.mjs") | .patch // ""',
    ],
  ])
})
