// Usage: node --test resource-verdict.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_LIMITS } from './limits.mjs'
import { GATE_CPU_PCT, logReasons, resourceReport } from './resource-verdict.mjs'

const NOW = Date.parse('2026-12-12T12:00:00Z')
const HEADER = 'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,cpu_pct,mem_psi_some60'
const csv = ({ anon = 1000, max = 26000, filePct = 99, cpu = 20, psi = 0, time = '2026-12-12T11:59:30Z' } = {}) =>
  `${HEADER}\n${time},0,${max},${filePct},${anon},20000,${cpu},${psi}\n`
const report = (extra = {}, containers = 0) =>
  resourceReport({ csv: extra.csv ?? csv(extra), now: NOW, limits: DEFAULT_LIMITS, containers })
const verdict = (lines, name) => lines.find((line) => line.startsWith(name))?.split(' ')[2]

test('a file cache that is high and an anon memory that is low give yes for each start', () => {
  const lines = report({ filePct: 99, anon: 1000 })
  assert.equal(lines.length, 6)
  assert.match(lines[0], /^MEMORY anon 3\.8 % \(1000 of 26000 MB\), stop at 87 %: ok$/)
  assert.equal(verdict(lines, 'UI START'), 'yes')
  assert.equal(verdict(lines, 'GATE START'), 'yes')
  assert.equal(verdict(lines, 'AGENT START'), 'yes')
})

test('the report is at most 8 lines, also with a log fault', () => {
  assert.ok(report({ csv: 'time\n' }).length <= 8)
  assert.ok(report({ time: '2026-12-12T10:00:00Z' }).length <= 8)
})

test('an anon memory at the stop gives no for each start', () => {
  const lines = report({ anon: 22620 })
  assert.match(lines[0], /87 %: stop$/)
  for (const name of ['UI START', 'GATE START', 'AGENT START']) assert.equal(verdict(lines, name), 'no')
})

test('a CPU above the gate limit stops only the gate start', () => {
  const lines = report({ cpu: GATE_CPU_PCT + 1 })
  assert.match(lines[1], /gate limit 75 %: stop$/)
  assert.equal(verdict(lines, 'GATE START'), 'no')
  assert.equal(verdict(lines, 'UI START'), 'yes')
  assert.equal(verdict(lines, 'AGENT START'), 'yes')
  assert.equal(verdict(report({ cpu: GATE_CPU_PCT }), 'GATE START'), 'yes')
})

test('the containers against uiRuns stop only the UI start', () => {
  const full = report({}, DEFAULT_LIMITS.caps.uiRuns)
  assert.match(full[2], /^UI containers 4 of uiRuns 4: stop$/)
  assert.equal(verdict(full, 'UI START'), 'no')
  assert.equal(verdict(full, 'GATE START'), 'yes')
  assert.equal(verdict(report({}, 3), 'UI START'), 'yes')
})

test('a memory pressure at the limit stops only the agent start', () => {
  const lines = report({ psi: DEFAULT_LIMITS.stops.memoryPsi })
  assert.equal(verdict(lines, 'AGENT START'), 'no')
  assert.equal(verdict(lines, 'GATE START'), 'yes')
})

test('an old log gives no for each start and a LOG line', () => {
  const lines = report({ time: '2026-12-12T11:50:00Z' })
  for (const name of ['UI START', 'GATE START', 'AGENT START']) assert.equal(verdict(lines, name), 'no')
  assert.match(lines.at(-1), /^LOG log is 10 min old$/)
})

test('unknown containers or a log with no data give no', () => {
  assert.equal(
    verdict(resourceReport({ csv: csv(), now: NOW, limits: DEFAULT_LIMITS, containers: undefined }), 'UI START'),
    'no',
  )
  const lines = report({ csv: 'time\n' })
  assert.match(lines[0], /^MEMORY unknown/)
  assert.equal(verdict(lines, 'AGENT START'), 'no')
})

test('each verdict line names its rule', () => {
  for (const line of report().filter((entry) => / START /.test(entry))) assert.match(line, /\(rule: /)
})

test('logReasons keeps the reasons of the dispatch check', () => {
  const reasons = logReasons(csv({ anon: 22620, psi: 12, time: '2026-12-12T11:50:00Z' }), NOW, DEFAULT_LIMITS.stops)
  assert.deepEqual(reasons, ['log is 10 min old', 'anon memory 87 %', 'memory pressure 12'])
})
