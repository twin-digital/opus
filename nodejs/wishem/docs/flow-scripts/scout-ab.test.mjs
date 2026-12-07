// Usage: node --test scout-ab.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CRITERIA, RUNS, decide, metricsOf, scoutAb } from './scout-ab.mjs'

const scores = (value) => Object.fromEntries(CRITERIA.map((name) => [name, value]))
const row = (name, weighted, first, last) => ({ key: `2f611ad8 a1 ${name}`, weighted, first, last })
const ROWS = (issue) => [
  row(`#${issue} AB planner A`, 10, '2026-12-08T10:10:00.000Z', '2026-12-08T10:40:00.000Z'),
  row(`#${issue} AB planner B`, 12, '2026-12-08T10:10:00.000Z', '2026-12-08T10:50:00.000Z'),
  row(`#${issue} scout runner`, 1, '2026-12-08T10:00:00.000Z', '2026-12-08T10:08:00.000Z'),
  row(`#${issue} scout judge Q1`, 0.5, '2026-12-08T10:04:00.000Z', '2026-12-08T10:06:00.000Z'),
  row(`#${issue} AB judge`, 3, '2026-12-08T11:00:00.000Z', '2026-12-08T11:20:00.000Z'),
  row('#99 AB planner A', 50, '2026-12-08T10:00:00.000Z', '2026-12-08T10:01:00.000Z'),
]

const make = (over = {}) => {
  mkdirSync('.superpowers', { recursive: true })
  const root = mkdtempSync(join('.superpowers', 'scout-ab-test-'))
  const posted = []
  const deps = {
    root,
    scoutRoot: join(root, 'scout'),
    now: () => Date.parse('2026-12-08T10:00:00Z'),
    pickX: () => 'b',
    tokenRows: () => ROWS('1400'),
    post: (body) => posted.push(body),
    ...over,
  }
  const run = (...argv) => scoutAb(argv, deps)
  return { root, run, posted }
}
const put = (file, value) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value))
}
// Does one full run for an issue. X is plan b, so the winner `Y` is plan a.
const fullRun = ({ root, run }, issue, winner = 'Y', a = 4, b = 3) => {
  assert.equal(run('start', issue, '--base', 'abc1234').code, 0)
  put(join(root, issue, 'a', 'design.md'), 'plan a')
  put(join(root, issue, 'b', 'design.md'), 'plan b')
  put(join(root, issue, 'places.txt'), 'src/a.ts:1')
  assert.equal(run('blind', issue).code, 0)
  put(join(root, issue, 'judge', 'blind.json'), { scores: { X: scores(b), Y: scores(a) }, winner, reasons: 'r' })
  assert.equal(run('reveal', issue).code, 0)
  put(join(root, issue, 'judge', 'scout.json'), { effect: 1, used: 3, missed: 1, noise: 0, reasons: 's' })
  return run('record', issue)
}

test('status says that the next planner is a pair, until 8 runs are recorded', () => {
  const made = make()
  assert.deepEqual(made.run('status'), {
    output: `AB open: 0 of ${RUNS} runs recorded; the next planner is a pair`,
    code: 0,
  })
})

test('start makes the folders of the two planners and refuses a second start', () => {
  const made = make()
  const result = made.run('start', '1400', '--base', 'abc1234')
  assert.equal(result.code, 0)
  assert.ok(existsSync(join(made.root, '1400', 'a')) && existsSync(join(made.root, '1400', 'b')))
  assert.match(result.output, /planner A \(with places\): .*1400\/a\n.*planner B \(no places\): .*1400\/b/)
  assert.equal(made.run('start', '1400', '--base', 'abc1234').code, 1)
  assert.equal(made.run('start', 'x', '--base', 'abc1234').code, 2)
  assert.equal(made.run('start', '1401').code, 2)
})

test('blind copies the plans as X and Y, and keeps the key out of the folder of the judge', () => {
  const made = make()
  made.run('start', '1400', '--base', 'abc1234')
  assert.match(made.run('blind', '1400').output, /no plan in .*1400\/a/)
  put(join(made.root, '1400', 'a', 'design.md'), 'plan a')
  put(join(made.root, '1400', 'b', 'design.md'), 'plan b')
  const result = made.run('blind', '1400')
  assert.equal(result.code, 0)
  assert.equal(readFileSync(join(made.root, '1400', 'judge', 'X', 'design.md'), 'utf8'), 'plan b')
  assert.equal(readFileSync(join(made.root, '1400', 'judge', 'Y', 'design.md'), 'utf8'), 'plan a')
  assert.deepEqual(JSON.parse(readFileSync(join(made.root, 'keys', '1400.json'), 'utf8')), { X: 'b', Y: 'a' })
  assert.doesNotMatch(result.output, /keys|X is|Y is/)
  assert.ok(!existsSync(join(made.root, '1400', 'judge', 'reveal')))
})

test('reveal needs a valid blind judgement, and then gives the key and the places', () => {
  const made = make()
  made.run('start', '1400', '--base', 'abc1234')
  put(join(made.root, '1400', 'a', 'design.md'), 'plan a')
  put(join(made.root, '1400', 'b', 'design.md'), 'plan b')
  put(join(made.root, '1400', 'places.txt'), 'src/a.ts:1')
  made.run('blind', '1400')
  assert.match(made.run('reveal', '1400').output, /no blind judgement/)
  const blind = join(made.root, '1400', 'judge', 'blind.json')
  put(blind, { scores: { X: scores(3), Y: { ...scores(4), issue: 6 } }, winner: 'Y', reasons: 'r' })
  assert.match(made.run('reveal', '1400').output, /blind judgement not valid/)
  put(blind, { scores: { X: scores(3), Y: scores(4) }, winner: 'both', reasons: 'r' })
  assert.equal(made.run('reveal', '1400').code, 1)
  put(blind, { scores: { X: scores(3), Y: scores(4) }, winner: 'Y', reasons: 'r' })
  assert.equal(made.run('reveal', '1400').code, 0)
  const reveal = join(made.root, '1400', 'judge', 'reveal')
  assert.deepEqual(JSON.parse(readFileSync(join(reveal, 'key.json'), 'utf8')), { X: 'b', Y: 'a' })
  assert.equal(readFileSync(join(reveal, 'places.txt'), 'utf8'), 'src/a.ts:1')
})

test('record refuses a blind judgement that changed after the reveal', () => {
  const made = make()
  fullRun(made, '1400')
  const second = make()
  second.run('start', '1400', '--base', 'abc1234')
  put(join(second.root, '1400', 'a', 'design.md'), 'plan a')
  put(join(second.root, '1400', 'b', 'design.md'), 'plan b')
  put(join(second.root, '1400', 'places.txt'), 'p')
  second.run('blind', '1400')
  const blind = join(second.root, '1400', 'judge', 'blind.json')
  put(blind, { scores: { X: scores(3), Y: scores(4) }, winner: 'Y', reasons: 'r' })
  second.run('reveal', '1400')
  put(blind, { scores: { X: scores(3), Y: scores(5) }, winner: 'Y', reasons: 'r' })
  put(join(second.root, '1400', 'judge', 'scout.json'), { effect: 1, used: 3, missed: 1, noise: 0, reasons: 's' })
  const result = second.run('record', '1400')
  assert.equal(result.code, 1)
  assert.match(result.output, /blind judgement changed after the reveal/)
})

test('metricsOf sums the units and the time of each group of one issue', () => {
  assert.deepEqual(metricsOf(ROWS('1400'), '1400'), {
    plannerA: { units: 10, minutes: 30 },
    plannerB: { units: 12, minutes: 40 },
    scout: { units: 1.5, minutes: 8 },
    judge: { units: 3, minutes: 20 },
    withScout: { units: 11.5, minutes: 38 },
    without: { units: 12, minutes: 40 },
  })
  assert.deepEqual(metricsOf([], '1400').plannerA, { units: 0, minutes: 0 })
})

test('record names the winner, writes the comment with both judgements and the metrics, and posts it', () => {
  const made = make()
  const result = fullRun(made, '1400')
  assert.equal(result.code, 0)
  assert.match(result.output, /^AB run 1 of 8 recorded: the plan of planner A wins \(.*1400\/a\)/)
  assert.equal(made.posted.length, 1)
  const body = made.posted[0]
  assert.match(body, /Scout A\/B run 1 of 8: #1400/)
  assert.match(body, /\| A \+ scout \| 11\.5 \| 38 \|/)
  assert.match(body, /\| B \| 12\.0 \| 40 \|/)
  assert.match(body, /Blind judgement: plan A \(with the scout\) wins, 20 to 15 points/)
  assert.match(body, /effect \+1/)
  assert.equal(made.run('record', '1400').code, 1)
  assert.match(made.run('status').output, /AB open: 1 of 8/)
})

test('a tie adopts plan X', () => {
  const made = make()
  assert.match(fullRun(made, '1400', 'tie', 4, 4).output, /tie: the plan of planner B is used/)
})

test('decide keeps the scout only when the quality gain is worth the cost', () => {
  const run = (a, b, winner, withUnits, withoutUnits, withMinutes = 40, withoutMinutes = 40) => ({
    scoreA: a,
    scoreB: b,
    winner,
    metrics: {
      withScout: { units: withUnits, minutes: withMinutes },
      without: { units: withoutUnits, minutes: withoutMinutes },
    },
  })
  const eight = (one) => Array.from({ length: 8 }, () => one)
  assert.equal(decide(eight(run(20, 18, 'a', 11, 10))).verdict, 'KEEP')
  assert.equal(decide(eight(run(20, 18, 'a', 12, 10))).verdict, 'REMOVE')
  assert.equal(decide(eight(run(20, 18, 'a', 11, 10, 60, 40))).verdict, 'REMOVE')
  assert.equal(decide(eight(run(18.5, 18, 'a', 11, 10))).verdict, 'REMOVE')
  assert.equal(decide(eight(run(18, 18, 'tie', 9, 10, 38, 40))).verdict, 'KEEP')
  assert.equal(decide(eight(run(17, 18, 'b', 9, 10, 38, 40))).verdict, 'REMOVE')
  const mixed = [...Array(4).fill(run(22, 18, 'a', 11, 10)), ...Array(4).fill(run(18, 20, 'b', 11, 10))]
  assert.equal(decide(mixed).verdict, 'REMOVE')
})

test('after 8 runs the status is complete, start is refused, and the summary gives the table and the verdict', () => {
  const made = make({ tokenRows: () => Array.from({ length: 8 }, (_, i) => ROWS(String(1400 + i))).flat() })
  assert.match(made.run('summary').output, /0 of 8 runs/)
  for (let i = 0; i < 8; i += 1) assert.equal(fullRun(made, String(1400 + i)).code, 0)
  assert.deepEqual(made.run('status'), { output: 'AB complete: scout KEEP for planners (rule of the trial)', code: 3 })
  assert.equal(made.run('start', '1500', '--base', 'abc1234').code, 1)
  const summary = made.run('summary', '--post')
  assert.equal(summary.code, 0)
  const body = made.posted.at(-1)
  assert.match(body, /Scout A\/B summary: 8 runs/)
  assert.equal(body.split('\n').filter((line) => line.startsWith('| #14')).length, 8)
  assert.match(body, /Mean \| 20\.0 \| 15\.0 \| 11\.5 \| 12\.0 \| 38 \| 40 \|/)
  assert.match(body, /Verdict of the rule: KEEP/)
})

test('reveal takes the places of the scout run <issue>-plan', () => {
  const made = make()
  made.run('start', '1400', '--base', 'abc1234')
  put(join(made.root, '1400', 'a', 'design.md'), 'plan a')
  put(join(made.root, '1400', 'b', 'design.md'), 'plan b')
  made.run('blind', '1400')
  put(join(made.root, '1400', 'judge', 'blind.json'), {
    scores: { X: scores(3), Y: scores(4) },
    winner: 'Y',
    reasons: 'r',
  })
  assert.match(made.run('reveal', '1400').output, /no places\.txt in /)
  put(join(made.root, 'scout', '1400-plan', 'places.txt'), 'src/b.ts:2')
  assert.equal(made.run('reveal', '1400').code, 0)
  assert.equal(readFileSync(join(made.root, '1400', 'judge', 'reveal', 'places.txt'), 'utf8'), 'src/b.ts:2')
})

test('cancel removes a run that is not recorded, and refuses a recorded run', () => {
  const made = make()
  made.run('start', '1400', '--base', 'abc1234')
  assert.equal(made.run('cancel', '1400').code, 0)
  assert.equal(made.run('start', '1400', '--base', 'abc1234').code, 0)
  made.run('cancel', '1400')
  assert.equal(fullRun(made, '1401').code, 0)
  assert.equal(made.run('cancel', '1401').code, 1)
  assert.equal(made.run('cancel', '1402').code, 1)
})
