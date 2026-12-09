// Usage: node --test week.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { nextSaturdayCt, weekStartCt } from './week.mjs'

const iso = (ms) => new Date(ms).toISOString()
const at = (value) => Date.parse(value)

test('a CST week runs from Saturday 19:00 CST (01:00 UTC on Sunday)', () => {
  const now = at('2026-12-09T12:00:00Z')
  assert.equal(iso(weekStartCt(now)), '2026-12-06T01:00:00.000Z')
  assert.equal(iso(nextSaturdayCt(now)), '2026-12-13T01:00:00.000Z')
})

test('a CDT week runs from Saturday 19:00 CDT (00:00 UTC on Sunday)', () => {
  const now = at('2026-07-15T12:00:00Z')
  assert.equal(iso(weekStartCt(now)), '2026-07-12T00:00:00.000Z')
  assert.equal(iso(nextSaturdayCt(now)), '2026-07-19T00:00:00.000Z')
})

test('the start of a week holds at the exact boundary and one second before it', () => {
  assert.equal(iso(weekStartCt(at('2026-07-12T00:00:00Z'))), '2026-07-12T00:00:00.000Z')
  assert.equal(iso(weekStartCt(at('2026-07-11T23:59:59Z'))), '2026-07-05T00:00:00.000Z')
  assert.equal(iso(weekStartCt(at('2026-12-06T01:00:00Z'))), '2026-12-06T01:00:00.000Z')
  assert.equal(iso(weekStartCt(at('2026-12-06T00:59:59Z'))), '2026-11-29T01:00:00.000Z')
})

test('a week over the change to daylight saving time has 167 hours', () => {
  const now = at('2026-03-12T12:00:00Z')
  const start = weekStartCt(now)
  const end = nextSaturdayCt(now)
  assert.equal(iso(start), '2026-03-08T01:00:00.000Z')
  assert.equal(iso(end), '2026-03-15T00:00:00.000Z')
  assert.equal((end - start) / 3_600_000, 167)
})

const SPAWN_LIMIT_MS = 10_000 // a run takes about 100 ms
const TEST_LIMIT_MS = 30_000
const homes = []
after(() => {
  for (const home of homes) rmSync(home, { recursive: true, force: true })
})

/** Runs usage-report.mjs in a scratch HOME. `reports` is a list of [ISO time, percent]. */
const run = (args, { now, reports = [], env = {} } = {}) => {
  mkdirSync('.superpowers', { recursive: true })
  const home = mkdtempSync(join(process.cwd(), '.superpowers', 'week-test-'))
  homes.push(home)
  mkdirSync(join(home, '.claude', 'projects'), { recursive: true })
  const csv = join(home, 'utilization.csv')
  if (reports.length)
    writeFileSync(csv, `reported_at,percent,issue,note\n${reports.map(([t, p]) => `${t},${p},,\n`).join('')}`)
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'usage-report.mjs'), ...args], {
    encoding: 'utf8',
    timeout: SPAWN_LIMIT_MS,
    killSignal: 'SIGKILL',
    env: { ...process.env, HOME: home, WISHEM_UTILIZATION_FILE: csv, ...(now ? { WISHEM_NOW: now } : {}), ...env },
  })
  assert.equal(result.error, undefined, 'the process ended within the time limit')
  return result
}

const status = (now, reports) => JSON.parse(run(['status', '--json'], { now, reports }).stdout)

test('usage-report status gives the CST week', { timeout: TEST_LIMIT_MS }, () => {
  const result = status('2026-12-09T12:00:00Z')
  assert.equal(result.weekStart, '2026-12-06T01:00:00.000Z')
  assert.equal(result.weekEnd, '2026-12-13T01:00:00.000Z')
  assert.equal(result.elapsedPercent, 49.4)
})

test('usage-report status gives the CDT week', { timeout: TEST_LIMIT_MS }, () => {
  const result = status('2026-07-15T12:00:00Z')
  assert.equal(result.weekStart, '2026-07-12T00:00:00.000Z')
  assert.equal(result.weekEnd, '2026-07-19T00:00:00.000Z')
  assert.equal(result.elapsedPercent, 50)
})

test('usage-report status uses the true length of a week over a time change', { timeout: TEST_LIMIT_MS }, () => {
  const result = status('2026-03-11T12:00:00Z')
  assert.equal(result.weekEnd, '2026-03-15T00:00:00.000Z')
  assert.equal(result.elapsedPercent, Number(((83 / 167) * 100).toFixed(1)))
})

test('a week over the end of daylight saving time has 169 hours', () => {
  const now = at('2026-11-04T12:00:00Z')
  const start = weekStartCt(now)
  const end = nextSaturdayCt(now)
  assert.equal(iso(start), '2026-11-01T00:00:00.000Z')
  assert.equal(iso(end), '2026-11-08T01:00:00.000Z')
  assert.equal((end - start) / 3_600_000, 169)
})

test(
  'usage-report status uses 169 hours for the week of the end of daylight saving time',
  { timeout: TEST_LIMIT_MS },
  () => {
    const result = status('2026-11-04T12:00:00Z')
    assert.equal(result.weekEnd, '2026-11-08T01:00:00.000Z')
    assert.equal(result.elapsedPercent, Number(((84 / 169) * 100).toFixed(1)))
  },
)

test('the pace line uses the true length of a 167 h week', { timeout: TEST_LIMIT_MS }, () => {
  // 50 % at 83 h of 167 h: 50 - 49.7 = +0.3 (a fixed 168 h gives +0.6)
  const out = run(['status'], { now: '2026-03-11T12:00:00Z', reports: [['2026-03-11T12:00:00Z', 50]] })
  assert.equal(out.status, 0)
  assert.match(out.stdout, /^pace at the last report: \+0\.3 points against an even use of the week$/m)
})

test('the pace line uses the true length of a 169 h week', { timeout: TEST_LIMIT_MS }, () => {
  // 50 % at 84 h of 169 h: 50 - 49.7 = +0.3 (a fixed 168 h gives 0)
  const out = run(['status'], { now: '2026-11-04T12:00:00Z', reports: [['2026-11-04T12:00:00Z', 50]] })
  assert.equal(out.status, 0)
  assert.match(out.stdout, /^pace at the last report: \+0\.3 points against an even use of the week$/m)
  const json = status('2026-11-04T12:00:00Z', [['2026-11-04T12:00:00Z', 50]])
  assert.equal(json.pace, 0.3)
})

test('status ends with exit code 0 for a report 2 hours old', { timeout: TEST_LIMIT_MS }, () => {
  const out = run(['status', '--json'], { now: '2026-12-09T12:00:00Z', reports: [['2026-12-09T10:00:00Z', 40]] })
  assert.equal(out.status, 0)
  assert.equal(JSON.parse(out.stdout).reportDue, false)
})

test('a report is due only when it is more than 8 hours old', { timeout: TEST_LIMIT_MS }, () => {
  const exactly = run(['status'], { now: '2026-12-09T12:00:00Z', reports: [['2026-12-09T04:00:00Z', 40]] })
  assert.equal(exactly.status, 0)
  assert.doesNotMatch(exactly.stdout, /a report is due/)
  const over = run(['status'], { now: '2026-12-09T12:00:01Z', reports: [['2026-12-09T04:00:00Z', 40]] })
  assert.equal(over.status, 3)
  assert.match(over.stdout, /a report is due/)
})

test('status ends with exit code 3 when no report exists', { timeout: TEST_LIMIT_MS }, () => {
  const out = run(['status'], { now: '2026-12-09T12:00:00Z' })
  assert.equal(out.status, 3)
  assert.match(out.stdout, /no report yet/)
})

test('usage-report ends with exit code 2 for a wrong call', { timeout: TEST_LIMIT_MS }, () => {
  assert.equal(run(['add', '101']).status, 2)
  assert.equal(run(['bogus']).status, 2)
})

test('an invalid WISHEM_NOW gives one error line', { timeout: TEST_LIMIT_MS }, () => {
  const out = run(['status'], { now: 'bogus' })
  assert.equal(out.status, 2)
  assert.equal(out.stderr.trim().split('\n').length, 1)
  assert.match(out.stderr, /invalid WISHEM_NOW: bogus/)
})
