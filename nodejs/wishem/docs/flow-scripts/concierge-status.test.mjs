// Usage: node --test concierge-status.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

test('an empty state folder gives a full status', () => {
  const result = run(fresh(), 'concierge-status.mjs', [])
  assert.equal(result.code, 0)
  const lines = result.out.split('\n')
  assert.match(lines[0], /^WISHEM STATUS \d{4}-\d\d-\d\dT\d\d:\d\dZ \(from concierge-status\.mjs\)$/)
  assert.ok(lines.length <= 40, `${lines.length} lines`)
  assert.match(result.out, /^Due \(0\): none$/m)
  assert.match(result.out, /^Mail to the lead with no ack: 0$/m)
  assert.match(result.out, /Switches: hold off, hook-off off\. Hook errors: 0$/m)
})

test('the status shows the sheet, the due items, the mail, the changes, and the switches', () => {
  const dir = fresh()
  const sheet =
    '## Lead now\n\nOne change is in work.\n\n## Running agents\n\n| Agent | Change |\n| --- | --- |\n| a1 | 1765 |\n'
  writeFileSync(join(dir, 'lead.md'), sheet)
  writeFileSync(join(dir, 'control/due/pace.md'), '---\nid: pace\nevery: 4h\non: true\n---\nMeasure the pace.\n')
  run(dir, 'mail.mjs', ['send', '--from', 'lead', '--to', 'concierge', '--kind', 'question', 'Is the cap 8?'])
  run(dir, 'control.mjs', ['switch', 'hold', 'on', '--by', 'concierge'])
  const { out } = run(dir, 'concierge-status.mjs', [])
  assert.match(out, /^Lead now:\n {2}One change is in work\.\nRunning agents \(1\):\n {2}\| a1 \| 1765 \|$/m)
  assert.match(out, /^Due \(1\): pace$/m)
  assert.match(out, /^Mail to the concierge with no ack: 1 \(oldest 0 min\)\n {2}\S+ question next: Is the cap 8\?$/m)
  assert.match(out, /^Last changes:\n {2}\S+ concierge: switch hold on$/m)
  assert.match(out, /Notes that wait for #521: 1\. Switches: hold ON, hook-off off\./)
})

const flagged = (number) => ({
  number,
  title: `Issue ${number}`,
  flags: ['STALE'],
  tasks: [],
  summary: null,
  lastMs: Date.now() - 30 * 3_600_000,
  pulls: [],
})

test('the Work part shows the work snapshot, at most 5 flagged lines, and starts no build', () => {
  const dir = fresh()
  mkdirSync(join(dir, 'work'), { recursive: true })
  const current = Array.from({ length: 7 }, (_, i) => flagged(i + 1))
  writeFileSync(join(dir, 'work/state.json'), JSON.stringify({ at: Date.now(), current, leftovers: [] }))
  const { out } = run(dir, 'concierge-status.mjs', [])
  const at = out.split('\n').findIndex((line) => line === 'Work:')
  const lines = out.split('\n').slice(at + 1, at + 8)
  assert.match(lines[0], /^ {2}WORK \(0 min old\): 7 issues in work, 0 active, 7 flagged/)
  assert.equal(lines.filter((line) => line.startsWith('  - STALE #')).length, 5)
  assert.equal(lines[6], '  - 2 more flagged: node work-state.mjs lines --max 100')
})

test('the Work part says so when no snapshot exists', () => {
  const dir = fresh()
  assert.match(run(dir, 'concierge-status.mjs', []).out, /^Work:\n {2}WORK: no snapshot yet/m)
})
