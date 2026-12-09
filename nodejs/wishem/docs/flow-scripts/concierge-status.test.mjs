// Usage: node --test concierge-status.test.mjs
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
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
