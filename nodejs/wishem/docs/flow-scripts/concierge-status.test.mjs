// Usage: node --test concierge-status.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

test('an empty state folder gives one line with the lead state', () => {
  const result = run(fresh(), 'concierge-status.mjs', [])
  assert.equal(result.code, 0)
  assert.match(result.out, /^WISHEM \d\d:\d\dZ \| (lead alive|LEAD NOT FOUND)$/)
})

test('the status shows only the mail, the due items, the switches, and the notes that need attention', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'control/due/pace.md'), '---\nid: pace\nevery: 4h\non: true\n---\nMeasure the pace.\n')
  run(dir, 'mail.mjs', ['send', '--from', 'lead', '--to', 'concierge', '--kind', 'question', 'Is the cap 8?'])
  run(dir, 'mail.mjs', ['send', '--from', 'concierge', '--to', 'lead', '--kind', 'request', 'Do it.'])
  run(dir, 'control.mjs', ['switch', 'hold', 'on', '--by', 'concierge'])
  const [head, ...alerts] = run(dir, 'concierge-status.mjs', []).out.split('\n')
  assert.match(
    head,
    /^WISHEM \d\d:\d\dZ \| .*mail for you 1 \| lead mail 1 \(oldest 0 min\) \| due: pace \| SWITCH ON: hold \| #521 notes waiting 1$/,
  )
  assert.equal(alerts.length, 1)
  assert.match(alerts[0], /^ {2}\S+ question: Is the cap 8\?$/)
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

test('the Work part shows at most 5 flagged lines, and starts no build', () => {
  const dir = fresh()
  mkdirSync(join(dir, 'work'), { recursive: true })
  const current = Array.from({ length: 7 }, (_, i) => flagged(i + 1))
  writeFileSync(join(dir, 'work/state.json'), JSON.stringify({ at: Date.now(), current, leftovers: [] }))
  const [head, ...lines] = run(dir, 'concierge-status.mjs', []).out.split('\n')
  assert.match(head, /\| work flagged \d+$/)
  assert.equal(lines.filter((line) => line.startsWith('  STALE #')).length, 5)
  assert.equal(lines.at(-1), '  2 more flagged: node work-state.mjs lines --max 100')
})

test('the Work part shows nothing when no snapshot exists', () => {
  assert.doesNotMatch(run(fresh(), 'concierge-status.mjs', []).out, /work/)
})
