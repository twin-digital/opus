// Usage: node --test mutate.test.mjs
// Each test uses a temporary git repository with a linked worktree and a fake test command.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  SOURCE,
  git,
  idOf,
  listLines,
  makeRepo,
  mutate,
  prepare,
  readState,
  resultsOf,
  run,
  runArgs,
} from './mutate-fixture.mjs'

test('list refuses a named file that differs from HEAD, and names it', (t) => {
  const repo = makeRepo(t)
  writeFileSync(join(repo.wt, 'pkg/src/a.ts'), `${SOURCE}// edit\n`)
  const result = mutate(repo, ['list', 'pkg', 'src/a.ts'])
  assert.equal(result.status, 2)
  assert.match(result.out, /commit first.*pkg\/src\/a\.ts/)
})

test('list gives a usage error for a bad call', (t) => {
  const repo = makeRepo(t, { 'pkg/src/a.ts': SOURCE, 'pkg/src/a.test.ts': 'x', 'other/b.ts': 'x' })
  assert.equal(mutate(repo, ['list']).status, 2)
  assert.equal(mutate(repo, ['list', 'pkg']).status, 2)
  assert.equal(mutate(repo, ['list', 'pkg', 'src/a.ts', '--nope']).status, 2)
  assert.match(mutate(repo, ['list', 'pkg', 'src/a.ts', '--max-per-file=5']).out, /unknown option --max-per-file=5/)
  assert.match(mutate(repo, ['list', 'pkg', 'src/missing.ts']).out, /does not exist/)
  assert.match(mutate(repo, ['list', 'pkg', 'src/a.test.ts']).out, /test file/)
  assert.match(mutate(repo, ['list', 'pkg', '../other/b.ts']).out, /not in the package/)
  assert.equal(mutate(repo, ['bogus']).status, 2)
})

test('list makes each kind of mutation', (t) => {
  const repo = makeRepo(t)
  const result = mutate(repo, ['list', 'pkg', 'src/a.ts'])
  assert.equal(result.status, 0, result.out)
  const lines = listLines(repo)
  const has = (kind, before, after) =>
    assert.ok(
      lines.some((l) => l.kind === kind && l.change.includes(before) && l.change.includes(after)),
      `${kind} ${before} => ${after}\n${lines.map((l) => `${l.kind} ${l.change}`).join('\n')}`,
    )
  has('compare', 'if (a > 3)', 'if (a >= 3)')
  has('equality', 'a === 2', 'a !== 2')
  has('logical', '&&', '||')
  has('negate', 'if (a > 3)', 'if (!(a > 3))')
  has('guard', 'if (a > 3)', 'if (false)')
  has('early-return', 'return 1', ';')
  has('call', 'g(1, 2)', ';')
  has('call', 'cleanup()', ';')
  has('call', 'await g(a, b)', ';')
  has('boolean', 'const flag = true', 'const flag = false')
  has('number', 'a ?? 7', 'a ?? 8')
  has('await', 'await g(a, b)', 'g(a, b)')
  has('finally', 'finally {', 'finally {}')
  has('catch', 'catch (error) {', 'catch (error) {}')
  has('error-code', "'ENOENT'", "'ENOENT_'")
  has('optional-arg', 'g(a, b)', 'g(a)')
  has('nullish', 'a ?? 7', 'const t = a')
})

test('list leaves out type code, comments, imports, and log text', (t) => {
  const repo = makeRepo(t)
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const text = listLines(repo)
    .map((l) => l.change)
    .join('\n')
  for (const left of ['type T', 'interface I', '5 > 3 comment', 'readFileSync', 'console.log', "'hello'"]) {
    assert.ok(!text.includes(left), `${left} is mutated`)
  }
})

test('list gives each mutation one stable id and writes nothing to the worktree', (t) => {
  const repo = makeRepo(t)
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const first = listLines(repo)
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  assert.deepEqual(listLines(repo), first)
  assert.equal(new Set(first.map((l) => l.id)).size, first.length)
  assert.match(first[0].id, /^a:\d+:[a-z-]+:[0-9a-f]{6}$/)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('list keeps at most --max-per-file mutations of a file', (t) => {
  const repo = makeRepo(t)
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const all = listLines(repo)
  assert.ok(all.length > 10)
  const total = all.length
  const cut = mutate(repo, ['list', 'pkg', 'src/a.ts', '--max-per-file', '5'])
  assert.match(cut.out, new RegExp(`pkg/src/a\\.ts: 5 mutations; left out by --max-per-file ${total - 5}\\n`))
  assert.doesNotMatch(mutate(repo, ['list', 'pkg', 'src/a.ts']).out, /left out/)
  mutate(repo, ['list', 'pkg', 'src/a.ts', '--max-per-file', '5'])
  const few = listLines(repo)
  assert.equal(few.length, 5)
  for (const line of few) assert.ok(all.some((other) => other.id === line.id))
})

test('run refuses until setup is done, and names the uncommitted files', (t) => {
  const repo = makeRepo(t)
  assert.match(mutate(repo, runArgs(repo, [])).out, /run setup first/)
  prepare(repo)
  writeFileSync(join(repo.wt, 'pkg/src/a.ts'), `${SOURCE}// edit\n`)
  assert.match(mutate(repo, runArgs(repo, [])).out, /commit first.*pkg\/src\/a\.ts/)
  git(repo.wt, 'checkout', '--', 'pkg/src/a.ts')
  writeFileSync(join(repo.wt, 'pkg/src/a.test.ts'), 'x')
  const untracked = mutate(repo, runArgs(repo, []))
  assert.equal(untracked.status, 2)
  assert.match(untracked.out, /commit first.*a\.test\.ts/)
})

test('run records killed with the first failing test, survived, and leaves the worktree clean', (t) => {
  const repo = makeRepo(t)
  const killed = idOf(repo, 'compare', 'a >= 3')
  const survived = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', killed, survived], { env: { MUTANT_FAIL: 'a >= 3' } })
  assert.equal(result.status, 0, result.out)
  const results = resultsOf(repo)
  assert.equal(results[killed].state, 'killed')
  assert.match(results[killed].test, /checks the value/)
  assert.equal(results[survived].state, 'survived')
  assert.equal(Object.keys(results).length, 2)
  assert.equal(git(repo.wt, 'status', '--porcelain').stdout, '')
})

test('run reports a timeout apart from a kill and runs it again with a longer limit', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const slow = run(repo, ['--only', id, '--timeout', '3'], {
    env: { SLEEP_ON: 'const flag = false', SLEEP_MS: '8000' },
  })
  assert.equal(slow.status, 0, slow.out)
  assert.equal(resultsOf(repo)[id].state, 'timeout')
  assert.equal(resultsOf(repo)[id].limit, 3)
  const again = run(repo, ['--only', id, '--timeout', '30'], {
    env: { SLEEP_ON: 'const flag = false', SLEEP_MS: '2000' },
  })
  assert.equal(again.status, 0, again.out)
  assert.equal(resultsOf(repo)[id].state, 'survived')
})

test('run records a mutation that does not parse as invalid', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const state = readState(repo)
  state.mutations.find((m) => m.id === id).replacement = '}}}'
  writeFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg/state.json'), JSON.stringify(state))
  const result = run(repo, ['--only', id])
  assert.equal(result.status, 0, result.out)
  assert.equal(resultsOf(repo)[id].state, 'invalid')
  assert.match(resultsOf(repo)[id].reason, /does not compile/)
})

test('run stops with exit 4 when the baseline fails and marks the mutations not run', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { FAIL_ALL: '1' } })
  assert.equal(result.status, 4)
  assert.match(result.out, /baseline fails.*always fails/)
  assert.equal(resultsOf(repo)[id].reason, 'baseline fails')
  const fixed = run(repo, ['--only', id])
  assert.equal(fixed.status, 0, fixed.out)
  assert.equal(resultsOf(repo)[id].state, 'survived')
})

test('a kill whose test fails with no mutation is unclear (flaky), outside the score', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { FLAKE_FILE: join(repo.base, 'flake') } })
  assert.equal(result.status, 0, result.out)
  assert.equal(resultsOf(repo)[id].state, 'unclear')
  assert.match(resultsOf(repo)[id].reason, /^flaky/)
  assert.match(
    mutate(repo, ['report', 'pkg']).out,
    /TOTAL: \d+ mutations = killed 0, survived 0 \(equivalent 0\), timeout 0, invalid \d+, unclear 1/,
  )
})

test('run stops with exit 5 when the resource log shows memory or throttling above the limit', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const csv = (age, memory, throttled) =>
    writeFileSync(
      join(repo.stateDir, 'resources.csv'),
      `time,mem_pct,throttled_pct\n${new Date(Date.now() - age).toISOString()},${memory},${throttled}\n`,
    )
  prepare(repo)
  csv(1000, 85, 0)
  const high = run(repo, ['--only', id])
  assert.equal(high.status, 5)
  assert.match(high.out, /memory 85/)
  csv(1000, 10, 25)
  assert.match(run(repo, ['--only', id]).out, /throttling 25/)
  assert.equal(resultsOf(repo)[id], undefined)
  csv(10 * 60_000, 99, 99)
  assert.equal(run(repo, ['--only', id]).status, 0)
  csv(1000, 80, 20)
  assert.equal(run(repo, ['--only', id]).status, 0)
})

test('run picks the test files that import the file, also by another file', (t) => {
  const repo = makeRepo(t, {
    'pkg/src/a.ts': SOURCE,
    'pkg/src/a.test.ts': "import './a.js'",
    'pkg/src/b.test.ts': "import './b.js'",
    'pkg/src/b.ts': 'export const b = 1',
    'pkg/src/d.ts': "export * from './a.js'",
    'pkg/src/c.test.ts': "import './d.js'",
  })
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'args.log')
  assert.equal(run(repo, ['--only', id], { env: { ARGS_LOG: log } }).status, 0)
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').at(-1), 'src/a.test.ts src/c.test.ts')
  const explicit = join(repo.base, 'explicit.log')
  run(repo, ['--only', id, '--tests', 'src/b.test.ts'], { env: { ARGS_LOG: explicit } })
  assert.equal(readFileSync(explicit, 'utf8').trim().split('\n').at(-1), 'src/b.test.ts')
})

test('run uses all test files when no test file imports the file', (t) => {
  const repo = makeRepo(t, { 'pkg/src/a.ts': SOURCE, 'pkg/src/b.test.ts': 'x', 'pkg/src/c.test.ts': 'y' })
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'args.log')
  run(repo, ['--only', id], { env: { ARGS_LOG: log } })
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').at(-1), 'src/b.test.ts src/c.test.ts')
})

test('run starts each test through heavy with the limits of the rules', (t) => {
  const repo = makeRepo(t)
  writeFileSync(join(repo.wt, 'pkg/package.json'), '{"name":"@t/pkg","devDependencies":{"vitest":"1"}}\n')
  git(repo.wt, 'commit', '-qam', 'vitest')
  const id = idOf(repo, 'boolean', 'const flag = false')
  const log = join(repo.base, 'heavy.log')
  prepare(repo)
  mutate(repo, ['run', 'pkg', 'src/a.ts', '--only', id], {
    env: { HEAVY_LOG: log, FAKE_HEAVY_DRY: '1', MUTATE_COMMAND: '' },
  })
  const line = readFileSync(log, 'utf8').trim().split('\n').at(-1)
  assert.match(
    line,
    /^env NODE_OPTIONS=--max-old-space-size=1024 NO_COLOR=1 MUTATE_REPORT=\S+ sh -c date \+%s%3N >\S+; exec "\$@" sh timeout -k 5 \d+ pnpm exec vitest run --maxWorkers=2 --bail=1 --reporter=json --outputFile=\S+$/,
  )
})

const runThree = (repo) => {
  const killed = idOf(repo, 'compare', 'a >= 3')
  const first = idOf(repo, 'boolean', 'const flag = false')
  const second = idOf(repo, 'number', 'a ?? 8')
  const result = run(repo, ['--only', killed, first, second], { env: { MUTANT_FAIL: 'a >= 3' } })
  assert.equal(result.status, 0, result.out)
  return { killed, first, second }
}

test('report prints the score and each survivor with the line before and after', (t) => {
  const repo = makeRepo(t)
  const { first, second } = runThree(repo)
  const result = mutate(repo, ['report', 'pkg'])
  assert.equal(result.status, 1)
  assert.match(result.out, /TOTAL: \d+ mutations = killed 1, survived 2 \(equivalent 0\).*score 33\.3 %/)
  assert.match(result.out, new RegExp(`SURVIVED ${first} pkg/src/a\\.ts:\\d+ boolean`))
  assert.match(result.out, /- const flag = true\n\s*\+ const flag = false/)
  assert.ok(result.out.includes(second))
  assert.equal(mutate(repo, ['report']).out, result.out)
})

test('judge marks a survivor equivalent and the score shows it apart', (t) => {
  const repo = makeRepo(t)
  const { first, second, killed } = runThree(repo)
  assert.equal(mutate(repo, ['judge', first, 'equivalent', 'same result']).status, 0)
  const partly = mutate(repo, ['report'])
  assert.match(partly.out, /equivalent 1/)
  assert.match(partly.out, /adjusted 50\.0 %/)
  assert.ok(!partly.out.includes(`SURVIVED ${first}`))
  mutate(repo, ['judge', second, 'equivalent', 'no effect'])
  const all = mutate(repo, ['report'])
  assert.equal(all.status, 1, 'the mutations with no result stay open')
  assert.match(all.out, /adjusted 100\.0 %/)
  assert.match(readFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg/report.txt'), 'utf8'), /EQUIVALENT .*same result/)
  assert.equal(mutate(repo, ['judge', killed, 'equivalent', 'x']).status, 1)
})

test('judge gives an error for a bad call or an unknown mutation', (t) => {
  const repo = makeRepo(t)
  const { first } = runThree(repo)
  assert.equal(mutate(repo, ['judge', 'nope:1:call:000000', 'equivalent', 'x']).status, 1)
  assert.equal(mutate(repo, ['judge', first, 'equivalent']).status, 2)
  assert.equal(mutate(repo, ['judge', first, 'fine', 'x']).status, 2)
  assert.equal(mutate(repo, ['judge']).status, 2)
})

test('report keeps to 40 lines and writes the full list to a file', (t) => {
  const repo = makeRepo(t)
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const ids = listLines(repo)
    .slice(0, 24)
    .map((l) => l.id)
  assert.equal(run(repo, ['--only', ...ids]).status, 0)
  const result = mutate(repo, ['report'])
  const shown = result.out.trimEnd().split('\n')
  assert.ok(shown.length <= 40, `${shown.length} lines`)
  assert.match(result.out, /and \d+ more/)
  const full = readFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg/report.txt'), 'utf8')
  for (const id of ids) assert.ok(full.includes(id), id)
})

test('report lists timeouts and not run mutations apart from the survivors', (t) => {
  const repo = makeRepo(t)
  const slow = idOf(repo, 'boolean', 'const flag = false')
  run(repo, ['--only', slow, '--timeout', '3'], { env: { SLEEP_ON: 'const flag = false', SLEEP_MS: '8000' } })
  const state = readState(repo)
  const other = state.mutations.find((m) => m.id !== slow)
  state.results[other.id] = { state: 'invalid', reason: 'does not compile: TS1005', limit: 1 }
  writeFileSync(join(repo.wt, '.superpowers/mutate/@t_pkg/state.json'), JSON.stringify(state))
  const result = mutate(repo, ['report'])
  assert.equal(result.status, 1)
  assert.match(result.out, new RegExp(`TIMEOUT ${slow} .*limit 3 s`))
  assert.match(result.out, /INVALID .*does not compile/)
  assert.match(result.out, /timeout 1, invalid 1,/)
  assert.doesNotMatch(result.out, /SURVIVED/)
})

test('report gives exit 2 when there is no state', (t) => {
  assert.equal(mutate(makeRepo(t), ['report']).status, 2)
})
