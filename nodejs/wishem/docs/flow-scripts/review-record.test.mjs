// Usage: node --test review-record.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './control-fixture.mjs'

// review-record.mjs reads the state folder at its import, so the test sets it first.
const STATE = fresh()
process.env.WISHEM_STATE_DIR = STATE
const { reviewRecord, readRecord } = await import('./review-record.mjs')

const HEAD = 'a'.repeat(40)
const NOW = () => '2026-12-14T00:00:00.000Z'
const file = (name, lines) => {
  const path = join(STATE, name)
  writeFileSync(path, `${lines.join('\n')}\n`)
  return path
}
const add = (...args) => reviewRecord(['add', ...args], { now: NOW })
const logOf = (pr) => join(STATE, 'reviews', `${pr}.log`)

test('add appends one line with the head and the count of each severity, and prints it', () => {
  const report = file('r1.txt', [
    `Head: ${HEAD}`,
    'Free text.',
    'Finding T3-I1: one',
    '- Finding C2: two',
    'Finding M-1: three',
    'Finding M-2: four',
    'Findings: 4',
  ])
  const line = `2026-12-14T00:00:00.000Z\t11\t${HEAD}\tC=1\tI=1\tM=2\t${report}`
  assert.deepEqual(add('11', report), { output: line, code: 0 })
  assert.equal(readFileSync(logOf(11), 'utf8'), `${line}\n`)
  const clean = file('r2.txt', [`Head: ${'b'.repeat(40)}`, 'Findings: 0'])
  add('11', clean)
  assert.equal(readFileSync(logOf(11), 'utf8').split('\n').length, 3)
  assert.deepEqual(readRecord('11'), { head: 'b'.repeat(40), c: 0, i: 0, m: 0, path: clean })
  assert.equal(readRecord('12'), undefined)
})

test('add refuses a report that it cannot count, with exit code 2 and no line', () => {
  const bad = {
    'no line "Head:': ['Findings: 0'],
    'Findings:': [`Head: ${HEAD}`],
    'count is 2': [`Head: ${HEAD}`, 'Finding I1: a', 'Finding I1: b', 'Findings: 2'],
    'count is 0': [`Head: ${HEAD}`, 'Finding I1: a', 'Findings: 0'],
    'one line "Findings:': [`Head: ${HEAD}`, 'Findings: 0', 'Findings: 0'],
    'X-1': [`Head: ${HEAD}`, 'Finding X-1: a', 'Findings: 1'],
    'I1 Important': [`Head: ${HEAD}`, 'Finding I1 Important: a', 'Findings: 0'],
  }
  for (const [why, lines] of Object.entries(bad)) {
    const result = add('13', file('bad.txt', lines))
    assert.equal(result.code, 2, why)
    assert.ok(result.output.includes(why), `${why}: ${result.output}`)
  }
  assert.equal(add('13', join(STATE, 'absent.txt')).code, 2)
  assert.equal(reviewRecord(['add', 'x', 'y']).code, 2)
  assert.equal(reviewRecord([]).code, 2)
  assert.equal(existsSync(logOf(13)), false)
})

test('--ruling appends a clean entry at the reviewed head only when Ruling lines name each open C and I ID', () => {
  const report = file('r3.txt', [`Head: ${HEAD}`, 'Finding I1: a', 'Finding T2-C1: b', 'Finding M1: c', 'Findings: 3'])
  add('14', report)
  const partial = file('rule1.txt', ['Ruling R1: reject I1 and I12.', 'T2-C1 is named outside a ruling.'])
  const refused = add('14', '--ruling', partial)
  assert.equal(refused.code, 2)
  assert.match(refused.output, /no "Ruling" line names T2-C1$/)
  const full = file('rule2.txt', ['Ruling R1: reject I1.', 'Ruling R2: T2-C1 is not a fault.'])
  assert.deepEqual(add('14', '--ruling', full), {
    output: `2026-12-14T00:00:00.000Z\t14\t${HEAD}\tC=0\tI=0\tM=1\t${full}`,
    code: 0,
  })
  assert.equal(add('14', '--ruling', full).code, 2)
  assert.equal(add('15', '--ruling', full).code, 2)
})

test('the command line prints the line, or the refusal on stderr', () => {
  const report = file('r4.txt', [`Head: ${HEAD}`, 'Findings: 0'])
  const run = (...args) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'review-record.mjs'), ...args], {
      env: { ...process.env, WISHEM_STATE_DIR: STATE },
      encoding: 'utf8',
      timeout: 30000,
    })
  const good = run('add', '16', report)
  assert.equal(good.status, 0, good.stderr)
  assert.ok(good.stdout.includes(`\t16\t${HEAD}\tC=0\tI=0\tM=0\t`))
  const bad = run('add', '16')
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /^usage: /)
})

test('--ruling refuses a newest entry with no Critical or Important finding', () => {
  add('17', file('r5.txt', [`Head: ${HEAD}`, 'Finding M1: a', 'Findings: 1']))
  const refused = add('17', '--ruling', file('rule3.txt', ['Ruling R1: reject M1.']))
  assert.equal(refused.code, 2)
  assert.match(refused.output, /no Critical or Important finding$/)
})

test('--ruling refuses when the report of the newest entry has another head now', () => {
  const report = file('r6.txt', [`Head: ${HEAD}`, 'Finding I1: a', 'Findings: 1'])
  add('18', report)
  file('r6.txt', [`Head: ${'b'.repeat(40)}`, 'Finding I1: a', 'Findings: 1'])
  const refused = add('18', '--ruling', file('rule4.txt', ['Ruling R1: reject I1.']))
  assert.equal(refused.code, 2)
  assert.match(refused.output, /is not the report of the newest entry$/)
})

test('--ruling does not read a task ID as the ID without the task number', () => {
  add('19', file('r7.txt', [`Head: ${HEAD}`, 'Finding I1: a', 'Findings: 1']))
  const refused = add('19', '--ruling', file('rule5.txt', ['Ruling R1: reject T3-I1.']))
  assert.equal(refused.code, 2)
  assert.match(refused.output, /no "Ruling" line names I1$/)
})
