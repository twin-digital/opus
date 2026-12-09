// Usage: node --test week.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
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

const status = (now) => {
  mkdirSync('.superpowers', { recursive: true })
  const home = mkdtempSync(join(process.cwd(), '.superpowers', 'week-test-'))
  mkdirSync(join(home, '.claude', 'projects'), { recursive: true })
  const run = spawnSync(process.execPath, [join(import.meta.dirname, 'usage-report.mjs'), 'status', '--json'], {
    encoding: 'utf8',
    env: { ...process.env, HOME: home, WISHEM_UTILIZATION_FILE: join(home, 'utilization.csv'), WISHEM_NOW: now },
  })
  return JSON.parse(run.stdout)
}

test('usage-report status gives the CST week', () => {
  const result = status('2026-12-09T12:00:00Z')
  assert.equal(result.weekStart, '2026-12-06T01:00:00.000Z')
  assert.equal(result.weekEnd, '2026-12-13T01:00:00.000Z')
  assert.equal(result.elapsedPercent, 49.4)
})

test('usage-report status gives the CDT week', () => {
  const result = status('2026-07-15T12:00:00Z')
  assert.equal(result.weekStart, '2026-07-12T00:00:00.000Z')
  assert.equal(result.weekEnd, '2026-07-19T00:00:00.000Z')
  assert.equal(result.elapsedPercent, 50)
})

test('usage-report status uses the true length of a week over a time change', () => {
  const result = status('2026-03-11T12:00:00Z')
  assert.equal(result.weekEnd, '2026-03-15T00:00:00.000Z')
  assert.equal(result.elapsedPercent, Number(((83 / 167) * 100).toFixed(1)))
})
