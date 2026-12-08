// Usage: node --test heavy-stats.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'heavy-stats.mjs')
mkdirSync('.superpowers', { recursive: true })
const state = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
writeFileSync(
  join(state, 'heavy-log.csv'),
  [
    'time,slot,wait_ms,run_ms,exit,slots,command',
    '2026-12-07T10:00:00.000Z,1,0,60000,0,3,"pnpm run test"',
    '2026-12-07T10:01:00.000Z,busy,15000,0,75,3,"pnpm run test:ui"',
    '2026-12-07T10:02:00.000Z,2,3000,140000,124,3,"env A=1,2 pnpm run test:ui --project style-guide"',
    '2026-12-07T10:03:00.000Z,busy,15000,0,75,3,"pnpm run lint"',
    '2026-12-07T10:04:00.000Z,1,6000,40000,0,3,"pnpm exec playwright test"',
    '2026-12-07T11:00:00.000Z,3,0,30000,124,3,"pnpm run build"',
    '',
  ].join('\n'),
)
const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, WISHEM_STATE_DIR: state } })
const line = (result, start) => result.stdout.split('\n').find((text) => text.startsWith(start))

test('the wait of all calls counts the busy calls', () => {
  const result = run('2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z')
  assert.equal(result.status, 0)
  assert.equal(line(result, 'calls:'), 'calls: 5, ran: 3, busy (exit 75): 2 (40.0 %)')
  assert.equal(
    line(result, 'wait of all calls'),
    'wait of all calls, minutes: 0.7 (busy calls 0.5), run: 4.0, wait/run: 0.16',
  )
})

test('the time-limit failures are divided into browser/UI runs and other runs', () => {
  const result = run('2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z')
  assert.equal(
    line(result, 'exit 124'),
    'exit 124 (time limit): 1 of 3 (33.3 %) of the runs; browser/UI: 1 of 2 (50.0 %); other: 0 of 1 (0.0 %)',
  )
})

test('--until excludes a call at that time, and no --until includes it', () => {
  assert.match(line(run('2026-12-07T10:00:00Z'), 'exit 124'), /^exit 124 \(time limit\): 2 of 4 \(50\.0 %\)/)
  assert.match(line(run('--until', '2026-12-07T10:02:00Z'), 'calls:'), /^calls: 2, ran: 1,/)
})

test('a period with no run prints no division by zero', () => {
  const result = run('2026-12-07T10:01:00Z', '--until', '2026-12-07T10:02:00Z')
  assert.equal(result.status, 0)
  assert.match(line(result, 'wait of all calls'), /wait\/run: -$/)
  assert.match(line(result, 'exit 124'), /0 of 0 \(- %\)/)
})

test('a time that is not valid gives exit code 2', () => {
  assert.equal(run('--until', 'tomorrow').status, 2)
  assert.equal(run('yesterday').status, 2)
})
