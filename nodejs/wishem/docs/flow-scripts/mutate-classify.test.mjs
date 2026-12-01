// Usage: node --test mutate-classify.test.mjs
// Tests of the result classes of mutate.mjs: `classify`, the real vitest, the baseline, the confirmation of kills,
// the totals of the report, and the paths of files.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { classify, generate } from './mutate.mjs'
import {
  SOURCE,
  VITEST_HOME,
  git,
  idOf,
  listLines,
  makeRepo,
  makeVitestRepo,
  mutate,
  readState,
  resultsOf,
  run,
} from './mutate-fixture.mjs'

const failed = (kind, name = 'a.test.ts > t') => ({ name, kind })
const report = (extra) => ({ ran: 1, failed: [], broken: false, ...extra })

test('classify gives a kill only for a failed test of the report', () => {
  const cases = [
    [{ status: 1, report: report({ failed: [failed('assertion')] }) }, 'killed'],
    [{ status: 0, report: report() }, 'survived'],
    [{ status: 0, report: report({ ran: 0 }) }, 'unclear'],
    [{ status: 1, report: report({ failed: [failed('timeout')] }) }, 'timeout'],
    [{ status: 1, report: report({ ran: 0, broken: true }) }, 'unclear'],
    [{ status: 1, report: report() }, 'unclear'],
    [{ status: 1, report: undefined }, 'unclear'],
    [{ status: 127, report: undefined }, 'unclear'],
    [{ status: 134, report: undefined }, 'unclear'],
    [{ status: null, signal: 'SIGKILL', report: undefined }, 'unclear'],
    [{ status: 137, report: undefined }, 'timeout'],
    [{ status: 124, report: undefined }, 'timeout'],
    [{ status: null, walled: true, report: undefined }, 'timeout'],
    [{ status: 1, report: report({ failed: [failed('other')] }) }, 'unclear'],
  ]
  for (const [input, state] of cases) assert.equal(classify(input).state, state, JSON.stringify(input))
  assert.equal(classify({ status: 1, report: report({ failed: [failed('assertion', 'x > y')] }) }).test, 'x > y')
})

const VITEST_SOURCE = `export const big = (n: number): boolean => n > 3
const g = (a: number, b: string): number => a + b.length
export const compiled = (): number => g(1, 'x')
export const hookOk = true
export const limit = 3
if (limit > 3) throw new Error('load')
export const noisy = false
export const fire = (): void => {
  if (noisy) void Promise.reject(new Error('rejected'))
}
export const slow = false
export const wait = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, slow ? 300 : 0)
  })
`

const head = "import { describe, expect, it, beforeAll } from 'vitest'\n"
const TESTS = {
  'src/a.test.ts': `${head}import { big, compiled } from './a.js'\nit('big', () => { expect(big(4)).toBe(true); expect(big(3)).toBe(false); expect(compiled()).toBe(2) })\n`,
  'src/hook.test.ts': `${head}import { hookOk } from './a.js'\ndescribe('s', () => { beforeAll(() => { if (!hookOk) throw new Error('hook') }); it('t', () => { expect(1).toBe(1) }) })\n`,
  'src/unhandled.test.ts': `${head}import { fire } from './a.js'\nit('fires', () => { fire(); expect(1).toBe(1) })\n`,
  'src/slow.test.ts': `${head}import { wait } from './a.js'\nit('waits', async () => { await wait() }, 50)\n`,
}

test('the real vitest: each class of a failed run has its own state', { skip: VITEST_HOME === undefined }, (t) => {
  const repo = makeVitestRepo(t, { 'src/a.ts': VITEST_SOURCE, ...TESTS })
  const pick = (kind, text) => idOf(repo, kind, text)
  const ids = {
    killed: pick('compare', 'n >= 3'),
    invalid: pick('optional-arg', 'g(1)'),
    hook: pick('boolean', 'hookOk = false'),
    load: pick('compare', 'limit >= 3'),
    unhandled: pick('boolean', 'noisy = true'),
    slow: pick('boolean', 'slow = true'),
    survived: pick('number', '300 : 1'),
  }
  const result = run(repo, ['--only', ...Object.values(ids), '--max-minutes', '2.3', '--timeout', '50'])
  assert.equal(result.status, 0, result.out)
  const results = resultsOf(repo)
  const states = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, results[id]]))
  assert.equal(states.killed.state, 'killed')
  assert.match(states.killed.test, /a\.test\.ts > big/)
  assert.equal(states.killed.confirmed, true)
  assert.equal(states.invalid.state, 'invalid')
  assert.match(states.invalid.reason, /TS2554/)
  assert.equal(states.hook.state, 'unclear')
  assert.match(states.hook.reason, /file or a hook/)
  assert.equal(states.load.state, 'unclear')
  assert.equal(states.unhandled.state, 'unclear')
  assert.match(states.unhandled.reason, /no test fails/)
  assert.equal(states.slow.state, 'timeout')
  assert.equal(states.slow.reason, 'test timeout')
  assert.equal(states.survived.state, 'survived')
})

test('the baseline needs executed tests and runs at each call', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const zero = run(repo, ['--only', id], { env: { KIND: 'zero' } })
  assert.equal(zero.status, 4, zero.out)
  assert.match(zero.out, /baseline fails \(unclear\): no test ran/)
  assert.equal(run(repo, ['--only', id]).status, 0)
  const wrong = run(repo, ['--only', id], { env: { FAIL_ALL: '1' } })
  assert.equal(wrong.status, 4, 'a test that fails with no mutation is no proof')
  assert.equal(resultsOf(repo)[id].state, 'notrun')
})

test('a kill whose test fails with no mutation is unclear and outside the score', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const result = run(repo, ['--only', id], { env: { FLAKE_FILE: join(repo.base, 'flake') } })
  assert.equal(result.status, 0, result.out)
  assert.match(resultsOf(repo)[id].reason, /^flaky/)
})

test('a test command that exits 75 by itself ends in a state after two tries', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'boolean', 'const flag = false')
  const began = Date.now()
  const result = run(repo, ['--only', id], { env: { KIND: 'none', EXIT: '75', KIND_ON: 'const flag = false' } })
  assert.equal(result.status, 0, result.out)
  assert.ok(Date.now() - began < 20_000, `${Date.now() - began} ms`)
  assert.match(resultsOf(repo)[id].reason, /exit 75/)
})

const sums = (out) =>
  [
    ...out.matchAll(
      /(TOTAL|FILE \S+): (\d+) mutations = killed (\d+), survived (\d+) \(equivalent \d+\), timeout (\d+), invalid (\d+), unclear (\d+), not run (\d+), pending (\d+)/g,
    ),
  ].map(([, label, total, ...parts]) => ({
    label,
    total: Number(total),
    sum: parts.map(Number).reduce((a, b) => a + b, 0),
  }))

test('the totals of each file and of all add up after a cut, a rerun, and another --max-per-file', (t) => {
  const repo = makeRepo(t, {
    'pkg/src/a.ts': SOURCE,
    'pkg/src/b.ts': 'export const b = (x: number): boolean => x > 1\n',
  })
  const check = (label) => {
    const lines = sums(mutate(repo, ['report', 'pkg']).out)
    assert.ok(lines.length >= 3, `${label}: TOTAL and a line for each file`)
    for (const line of lines) assert.equal(line.sum, line.total, `${label}: ${line.label}`)
  }
  const args = (extra) => ['run', 'pkg', 'src/a.ts', 'src/b.ts', ...extra]
  mutate(repo, ['setup', 'pkg'])
  const cut = mutate(repo, args(['--max-minutes', '0.7', '--timeout', '5']), { env: { SLEEP_ALL: '1500' } })
  assert.equal(cut.status, 3, cut.out)
  check('cut')
  mutate(repo, ['list', 'pkg', 'src/a.ts', 'src/b.ts', '--max-per-file', '5'])
  check('max-per-file')
  const again = mutate(repo, args(['--max-per-file', '5']))
  assert.equal(again.status, 0, again.out)
  check('rerun')
  assert.match(mutate(repo, ['report', 'pkg']).out, /left out by --max-per-file \d+/)
})

test('report names what changed at HEAD since the results', (t) => {
  const repo = makeRepo(t)
  const id = idOf(repo, 'number', 'a ?? 8')
  assert.equal(run(repo, ['--only', id]).status, 0)
  assert.doesNotMatch(mutate(repo, ['report', 'pkg']).out, /STALE/)
  writeFileSync(join(repo.wt, 'pkg/src/a.ts'), `${SOURCE}// more\n`)
  git(repo.wt, 'commit', '-qam', 'change')
  const stale = mutate(repo, ['report', 'pkg'])
  assert.equal(stale.status, 1)
  assert.match(stale.out, /MUTATE STALE: pkg\/src\/a\.ts changed/)
})

test('run goes on again when the set of tests changes', (t) => {
  const repo = makeRepo(t)
  const options = ['--max-per-file', '1']
  assert.equal(run(repo, options).status, 0)
  const [id] = Object.keys(resultsOf(repo))
  assert.equal(resultsOf(repo)[id].tests, 'all')
  const other = run(repo, [...options, '--tests', 'src/a.test.ts'])
  assert.equal(other.status, 0, other.out)
  assert.equal(resultsOf(repo)[id].tests, 'src/a.test.ts')
})

test('list gives one mutation for one program, and a Math.log call is mutated', (t) => {
  const text = 'export const f = (a: number): number => {\n  if (a === 1) return 2\n  Math.log(a)\n  return a\n}\n'
  const mutations = generate('a.ts', text)
  assert.equal(mutations.filter((m) => m.kind === 'call').length, 1)
  const repo = makeRepo(t, { 'pkg/src/a.ts': text })
  mutate(repo, ['list', 'pkg', 'src/a.ts'])
  const programs = listLines(repo).map((line) => line.change)
  assert.equal(new Set(programs).size, programs.length)
  assert.equal(listLines(repo).filter((line) => line.kind === 'equality' || line.kind === 'negate').length, 1)
})

test('a path with a space, a quote, and a non-ASCII letter is tracked and refused when it differs', (t) => {
  const name = 'src/we ird $"é.ts'
  const repo = makeRepo(t, { [`pkg/${name}`]: 'export const x = true\n' })
  const listed = mutate(repo, ['list', 'pkg', name])
  assert.equal(listed.status, 0, listed.out)
  assert.equal(listLines(repo).length, 1)
  writeFileSync(join(repo.wt, 'pkg', name), 'export const x = false\n')
  mutate(repo, ['setup', 'pkg'])
  const refused = mutate(repo, ['run', 'pkg', name])
  assert.equal(refused.status, 2, refused.out)
  assert.match(refused.out, /commit first.*we ird/)
})
