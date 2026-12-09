// Usage: node --test concierge-status.test.mjs
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run as runIn } from './control-fixture.mjs'

// The tests give the script a fake process search and an own credentials folder.
const run = (dir, script, args, { lead = true, creds = [] } = {}) => {
  const pgrep = join(dir, 'pgrep')
  writeFileSync(pgrep, lead ? '#!/bin/sh\necho 123\n' : '#!/bin/sh\nexit 1\n')
  chmodSync(pgrep, 0o755)
  mkdirSync(join(dir, 'creds'), { recursive: true })
  for (const [name, state] of creds) writeFileSync(join(dir, 'creds', name), `${state}\n`)
  return runIn(dir, script, args, undefined, { WISHEM_PGREP: pgrep, WISHEM_CREDS_DIR: join(dir, 'creds') })
}

test('an empty state folder gives one line with the lead state', () => {
  const result = run(fresh(), 'concierge-status.mjs', [])
  assert.equal(result.code, 0)
  assert.match(result.out, /^WISHEM \d\d:\d\dZ \| lead alive$/)
  assert.match(run(fresh(), 'concierge-status.mjs', [], { lead: false }).out, /\| LEAD NOT FOUND$/)
})

const mailToLead = (dir, minutes) => {
  run(dir, 'mail.mjs', ['send', '--from', 'concierge', '--to', 'lead', '--kind', 'request', 'Do it.'])
  const folder = join(dir, 'mail/to-lead')
  const [name] = readdirSync(folder)
  const text = readFileSync(join(folder, name), 'utf8')
  const sent = new Date(Date.now() - minutes * 60_000).toISOString()
  writeFileSync(join(folder, name), text.replace(/^sent: .*$/m, `sent: ${sent}`))
}

test('lead mail older than 30 minutes shows LATE, and newer mail does not', () => {
  const late = fresh()
  mailToLead(late, 45)
  assert.match(run(late, 'concierge-status.mjs', []).out, /lead mail 1 \(oldest 45 min\) LATE/)
  const fresher = fresh()
  mailToLead(fresher, 10)
  const out = run(fresher, 'concierge-status.mjs', []).out
  assert.match(out, /lead mail 1 \(oldest 10 min\)/)
  assert.doesNotMatch(out, /LATE/)
})

test('the MEMORY alert shows at 75 % anon memory or at pressure 5, and not below', () => {
  const csv = (anon, psi) => `ts,anon_mb,mem_max_mb,mem_psi_some60\nx,${anon},1000,${psi}\n`
  const check = (anon, psi) => {
    const dir = fresh()
    writeFileSync(join(dir, 'resources.csv'), csv(anon, psi))
    return run(dir, 'concierge-status.mjs', []).out
  }
  assert.match(check(800, 0), /MEMORY anon 80 %, pressure 0/)
  assert.match(check(100, 6), /MEMORY anon 10 %, pressure 6/)
  assert.doesNotMatch(check(700, 4), /MEMORY/)
})

test('the CREDENTIALS alert names each credential that is not ok, and no alert shows when all are ok', () => {
  const bad = run(fresh(), 'concierge-status.mjs', [], {
    creds: [
      ['aws', 'ok since 1'],
      ['github', 'expired'],
    ],
  }).out
  assert.match(bad, /CREDENTIALS not ok: github/)
  assert.doesNotMatch(bad, /aws/)
  const good = run(fresh(), 'concierge-status.mjs', [], { creds: [['aws', 'ok since 1']] }).out
  assert.doesNotMatch(good, /CREDENTIALS/)
})

test('HOOK ERRORS shows the count of the lines of the log', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'control/hook-errors.log'), 'a\nb\nc\n')
  assert.match(run(dir, 'concierge-status.mjs', []).out, /HOOK ERRORS 3/)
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
  assert.match(head, /\| work flagged 5$/)
  assert.equal(lines.filter((line) => line.startsWith('  STALE #')).length, 5)
  assert.equal(lines.at(-1), '  2 more flagged: node work-state.mjs lines --max 100')
})

test('the Work part shows nothing when no snapshot exists', () => {
  assert.doesNotMatch(run(fresh(), 'concierge-status.mjs', []).out, /work/)
})
