// Usage: node --test triage-check.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'triage-check.mjs')
const review = [
  '# Review of task 3',
  'Finding T3-C1: the lock is never released',
  '- Finding T3-I1: the test does not fail',
  'Finding T3-M1: a name is unclear',
  'Findings: 3',
  'Some other prose with T3-I9 in it.',
].join('\n')
const line = (id, sev, disposition, reason = 'because') => `${id} | ${sev} | a claim | ${disposition} | ${reason}`
const good = [
  line('T3-C1', 'C', 'escalated'),
  line('T3-I1', 'I', 'fixed'),
  line('T3-M1', 'M', 'deferred', 'follow-up #12'),
]

const run = (triage, reviews = [review]) => {
  mkdirSync('.superpowers', { recursive: true })
  const dir = mkdtempSync(join('.superpowers', 'triage-test-'))
  const triageFile = join(dir, 'triage.md')
  writeFileSync(triageFile, `# Triage\n\n${triage.join('\n')}\n`)
  const reviewFiles = reviews.map((text, i) => {
    const file = join(dir, `review-${i}.txt`)
    writeFileSync(file, text)
    return file
  })
  const result = spawnSync(process.execPath, [script, triageFile, ...reviewFiles], { encoding: 'utf8' })
  return { status: result.status, out: result.stdout + result.stderr }
}

test('exit 0 when each finding has a valid line', () => assert.equal(run(good).status, 0))
test('exit 1 when a finding has no line', () => {
  const r = run(good.slice(1))
  assert.equal(r.status, 1)
  assert.match(r.out, /T3-C1/)
})
test('prose that names an ID is not a finding', () => assert.doesNotMatch(run(good).out, /T3-I9/))
test('exit 1 when a line has no disposition', () => {
  const r = run([good[0], good[1], 'T3-M1 | M | a claim |  | because'])
  assert.equal(r.status, 1)
  assert.match(r.out, /T3-M1/)
})
test('exit 1 when a line has an unknown disposition', () =>
  assert.equal(run([good[0], line('T3-I1', 'I', 'ignored'), good[2]]).status, 1))
test('exit 1 when a line has no reason', () =>
  assert.equal(run([good[0], good[1], 'T3-M1 | M | a claim | deferred |']).status, 1))
test('exit 1 when a line has the wrong field count', () =>
  assert.equal(run([good[0], good[1], 'T3-M1 | M | deferred | because']).status, 1))
test('exit 1 when the severity differs from the ID', () =>
  assert.equal(run([good[0], line('T3-I1', 'M', 'fixed'), good[2]]).status, 1))
test('exit 1 when a Critical finding is deferred', () =>
  assert.equal(run([line('T3-C1', 'C', 'deferred'), good[1], good[2]]).status, 1))
test('exit 1 when a Critical finding is rejected', () =>
  assert.equal(run([line('T3-C1', 'C', 'rejected'), good[1], good[2]]).status, 1))
test('exit 1 when an Important finding is rejected', () =>
  assert.equal(run([good[0], line('T3-I1', 'I', 'rejected'), good[2]]).status, 1))
test('exit 1 when an Important finding is deferred', () =>
  assert.equal(run([good[0], line('T3-I1', 'I', 'deferred'), good[2]]).status, 1))
test('a Minor finding can be rejected', () =>
  assert.equal(run([good[0], good[1], line('T3-M1', 'M', 'rejected')]).status, 0))
test('an Important finding can be escalated', () =>
  assert.equal(run([good[0], line('T3-I1', 'I', 'escalated'), good[2]]).status, 0))
test('findings of several reviews each need a line', () => {
  const second = 'Finding T4-I1: another fault\nFindings: 1\n'
  assert.equal(run(good, [review, second]).status, 1)
  assert.equal(run([...good, line('T4-I1', 'I', 'fixed')], [review, second]).status, 0)
})
const withCount = (lines) => lines.join('\n')
const T4 = line('T4-I1', 'I', 'fixed')
test('exit 1 when a review has no Findings line', () =>
  assert.equal(run(good, [review.replace('Findings: 3\n', '')]).status, 1))
test('exit 1 when a review has two Findings lines', () => assert.equal(run(good, [`${review}\nFindings: 3`]).status, 1))
test('exit 1 when the Findings count is wrong', () =>
  assert.equal(run(good, [review.replace('Findings: 3', 'Findings: 2')]).status, 1))
test('exit 1 when the Findings line is malformed', () =>
  assert.equal(run(good, [review.replace('Findings: 3', 'Findings: three')]).status, 1))
test('Findings: 0 is valid for a review with no finding', () =>
  assert.equal(run([], [withCount(['# Review', 'Findings: 0'])]).status, 0))
test('exit 1 when an ID is used twice in a review file', () =>
  assert.equal(run(good, [`${review}\nFinding T3-M1: again`.replace('Findings: 3', 'Findings: 3')]).status, 1))
test('exit 1 when an ID is used in two review files', () =>
  assert.equal(run(good, [review, 'Finding T3-M1: again\nFindings: 1']).status, 1))
test('exit 1 when a Finding line is malformed', () => {
  for (const bad of [
    'Finding T3-I2 the claim',
    'Finding T3-X2: claim',
    '- Finding: claim',
    'Finding T3-I2:claim',
    'Finding T3-I2: ',
  ])
    assert.equal(run(good, [`${review}\n${bad}`]).status, 1, bad)
})
test('exit 1 when a triage ID has no review finding', () =>
  assert.equal(run([...good, line('T9-I1', 'I', 'fixed')]).status, 1))
test('exit 1 when an ID has two triage lines', () =>
  assert.equal(run([...good, line('T3-I1', 'I', 'fixed')]).status, 1))
test('exit 1 when an ID-like triage line is malformed', () => {
  for (const bad of [
    'T3-I2 a claim fixed',
    'T3-X2 | X | a | fixed | r',
    'T3-I1x | I | a | fixed | r',
    'T3-I2| I | a | fixed | r',
  ])
    assert.equal(run([...good, bad]).status, 1, bad)
})
test('exit 1 when a Critical finding has a disposition other than escalated', () => {
  for (const d of ['fixed', 'deferred', 'rejected'])
    assert.equal(run([line('T3-C1', 'C', d, 'follow-up'), good[1], good[2]]).status, 1, d)
})
test('exit 1 when a deferred reason lacks follow-up', () =>
  assert.equal(run([good[0], good[1], line('T3-M1', 'M', 'deferred', '#12')]).status, 1))
test('multi-review run needs distinct counts', () =>
  assert.equal(run([...good, T4], [review, 'Finding T4-I1: x\nFindings: 1']).status, 0))
test('exit 2 with no arguments', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' })
  assert.equal(r.status, 2)
})
