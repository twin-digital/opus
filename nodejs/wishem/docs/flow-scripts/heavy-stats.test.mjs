// Usage: node --test heavy-stats.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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

test('light rows have their own line and change no slot number', () => {
  const lightState = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
  const heavyRows = readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n')
  writeFileSync(
    join(lightState, 'heavy-log.csv'),
    [
      ...heavyRows,
      '2026-12-07T10:00:30.000Z,light,0,10000,0,3,"vitest run a.test.ts"',
      '2026-12-07T10:00:31.000Z,light,0,20000,0,3,"vitest run b.test.ts"',
      '2026-12-07T10:00:32.000Z,light,0,30000,124,3,"vitest run c.test.ts"',
      '2026-12-07T10:00:40.000Z,light-busy,15000,0,75,3,"vitest run d.test.ts"',
      '',
    ].join('\n'),
  )
  const withLight = spawnSync(process.execPath, [script, '2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z'], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: lightState },
  })
  const plain = run('2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z')
  for (const start of ['calls:', 'wait of all calls', 'run time', 'exit 124', 'slot ', 'wait before'])
    assert.equal(line(withLight, start), line(plain, start), start)
  assert.doesNotMatch(withLight.stdout, /slot light/)
  assert.equal(
    line(withLight, 'light:'),
    'light: 3 runs, busy (exit 75): 1, run time, seconds: median 20.0, p90 30.0, exit 124: 1 of 3 (33.3 %), most at one time: 3',
  )
})

test('a period with light rows only prints the light line', () => {
  const lightState = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
  writeFileSync(
    join(lightState, 'heavy-log.csv'),
    'time,slot,wait_ms,run_ms,exit,slots,command\n2026-12-07T10:00:30.000Z,light,0,10000,0,3,"vitest run a.test.ts"\n',
  )
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: lightState },
  })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /no heavy calls in the period/)
  assert.match(line(result, 'light:'), /^light: 1 runs/)
})

test('refused rows and light rows have their own lines and change no slot number', () => {
  const mixState = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
  const heavyRows = readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n')
  writeFileSync(
    join(mixState, 'heavy-log.csv'),
    [
      ...heavyRows,
      '2026-12-07T10:00:30.000Z,light,0,10000,0,3,"vitest run a.test.ts"',
      '2026-12-07T10:00:35.000Z,refused,0,0,2,0,"pnpm run test:ui"',
      '2026-12-07T10:00:36.000Z,refused,0,0,2,0,"pnpm run test:ui:update"',
      '2026-12-07T10:59:59.000Z,refused,0,0,2,0,"playwright test"',
      '',
    ].join('\n'),
  )
  const period = ['2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z']
  const mixed = spawnSync(process.execPath, [script, ...period], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: mixState },
  })
  const plain = run(...period)
  for (const start of [
    'period:',
    'calls:',
    'slots now:',
    'wait of all calls',
    'run time',
    'exit 124',
    'slot ',
    'wait before',
  ])
    assert.equal(line(mixed, start), line(plain, start), start)
  assert.doesNotMatch(mixed.stdout, /slot (refused|light)/)
  assert.equal(line(mixed, 'refused'), 'refused (exit 2): 3')
  assert.match(line(mixed, 'light:'), /^light: 1 runs/)
})

test('a stopped row is not slot time and has its own line', () => {
  const stopState = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
  writeFileSync(
    join(stopState, 'heavy-log.csv'),
    [
      'time,slot,wait_ms,run_ms,exit,slots,command',
      '2026-12-07T10:00:00.000Z,1,0,60000,0,3,"pnpm run test"',
      '2026-12-07T10:02:00.000Z,2,0,140000,124,3,"pnpm run build"',
      '2026-12-07T10:02:00.000Z,stopped,0,2400000,0,3,"pnpm run build"',
      '',
    ].join('\n'),
  )
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: stopState },
  })
  assert.match(result.stdout, /calls: 2, ran: 2/)
  assert.doesNotMatch(result.stdout, /slot stopped/)
  assert.equal(line(result, 'stopped'), 'stopped (late timer): 1 rows, 40.0 minutes not counted')
})

test('a cpu-busy row is a CPU wait with its own line and changes no slot number', () => {
  const cpuState = mkdtempSync(join('.superpowers', 'heavy-stats-test-'))
  const heavyRows = readFileSync(join(state, 'heavy-log.csv'), 'utf8').trimEnd().split('\n')
  writeFileSync(
    join(cpuState, 'heavy-log.csv'),
    [...heavyRows, '2026-12-07T10:00:30.000Z,cpu-busy,100000,0,75,3,"pnpm test"', ''].join('\n'),
  )
  const period = ['2026-12-07T10:00:00Z', '--until', '2026-12-07T11:00:00Z']
  const withCpu = spawnSync(process.execPath, [script, ...period], {
    encoding: 'utf8',
    env: { ...process.env, WISHEM_STATE_DIR: cpuState },
  })
  const plain = run(...period)
  for (const start of ['calls:', 'wait of all calls', 'run time', 'slot ', 'wait before'])
    assert.equal(line(withCpu, start), line(plain, start), start)
  assert.equal(line(withCpu, 'cpu stop'), 'cpu stop (exit 75): 1, wait 1.7 minutes')
})
