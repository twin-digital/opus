// Usage: node --test drain-status.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const state = resolve(mkdtempSync(join('.superpowers', 'drain-status-test-')))
mkdirSync(join(state, 'control'), { recursive: true })
process.env.WISHEM_STATE_DIR = state
process.env.WISHEM_PROJECTS_DIR = join(state, 'projects')
const lib = await import('./drain-lib.mjs')
const status = await import('./drain-status.mjs')
const { DEFAULT_LIMITS } = await import('./limits.mjs')

const NOW = Date.parse('2026-12-12T12:00:00Z')
const MIN = 60_000
const SINCE = '2026-12-12T10:00:00Z'
const UNTIL = '2026-12-12T14:00:00Z'
const recent = new Date(NOW - 5 * MIN).toISOString()

const addProc = (proc, pid, name, ppid, started, cmdline) => {
  mkdirSync(join(proc, String(pid)), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? String(started) : '0'))
  writeFileSync(join(proc, String(pid), 'stat'), `${pid} (${name}) S ${ppid} ${rest.join(' ')} 0 0\n`)
  if (cmdline) writeFileSync(join(proc, String(pid), 'cmdline'), `${cmdline.join('\0')}\0`)
}
const procDir = () => resolve(mkdtempSync(join(state, 'proc-')))
const claim = (extra = {}) => ({
  id: 'a1',
  role: 'sublead',
  issue: 7,
  slot: 'implementation',
  session: 'S1',
  since: recent,
  ...extra,
})

/** Sets the drain, the process record, and the transcript age. `alive` false leaves no process record. */
const setup = ({ alive = true, idleMin = 1, until = UNTIL, stop, emptySince } = {}) => {
  const proc = procDir()
  if (alive) addProc(proc, 100, 'claude', 1, 5000)
  lib.writeDrain({
    session: 'S1',
    since: SINCE,
    until,
    by: 'owner',
    ...(stop ? { stop } : {}),
    ...(emptySince ? { emptySince } : {}),
  })
  writeFileSync(lib.LEAD_PIDS_FILE, JSON.stringify(alive ? { S1: { pid: 100, started: '5000', at: 'x' } } : {}))
  const transcript = lib.transcriptFile('S1')
  mkdirSync(join(transcript, '..'), { recursive: true })
  writeFileSync(transcript, '{}\n')
  const at = new Date(NOW - idleMin * MIN)
  utimesSync(transcript, at, at)
  return proc
}
const get = (proc, claims = [], extra = {}) =>
  status.drainStatus({ now: NOW, proc, claims, facts: () => ({}), ...extra })

test('no drain file gives null, and the helpers give nothing', () => {
  lib.writeDrain(null)
  assert.equal(get(procDir()), null)
  assert.equal(status.applies(null), false)
  assert.deepEqual(status.ownedIssues(null), [])
  assert.deepEqual(status.outgoingCounts(null, DEFAULT_LIMITS), { implementation: 0, fable: 0, total: 0 })
})

test('state: active with a live claim, or with a recent transcript', () => {
  const proc = setup()
  assert.equal(get(proc, [claim()]).state, 'active')
  assert.equal(get(proc, []).state, 'active')
})

test('state: done with no claim, no land run, and a transcript older than 20 minutes', () => {
  const proc = setup({ idleMin: 25 })
  assert.equal(get(proc, []).state, 'done')
  assert.equal(get(proc, [claim()]).state, 'active')
  addProc(proc, 200, 'node', 100, 7, ['node', '/x/land.mjs', '5', '--issue', '9'])
  assert.equal(get(proc, []).state, 'active')
})

test('state: done with a fresh transcript when emptySince is older than 20 minutes', () => {
  const ago = (min) => new Date(NOW - min * MIN).toISOString()
  assert.equal(get(setup({ emptySince: ago(25) }), []).state, 'done')
  assert.equal(get(setup({ emptySince: ago(5) }), []).state, 'active')
  assert.equal(get(setup({ emptySince: ago(25) }), [claim()]).state, 'active')
  const busy = setup({ emptySince: ago(25) })
  addProc(busy, 200, 'node', 100, 7, ['node', '/x/land.mjs', '5', '--issue', '9'])
  assert.equal(get(busy, []).state, 'active')
})

test('markEmpty: sets emptySince at the first empty status, keeps it, and clears it with a claim or a land run', () => {
  const proc = setup()
  const written = () => lib.readDrain().emptySince
  status.markEmpty(get(proc, []), NOW)
  assert.equal(written(), new Date(NOW).toISOString())
  status.markEmpty(get(proc, []), NOW + 5 * MIN)
  assert.equal(written(), new Date(NOW).toISOString())
  status.markEmpty(get(proc, [claim()]), NOW + 6 * MIN)
  assert.equal(written(), undefined)
  status.markEmpty(get(proc, [claim()]), NOW + 7 * MIN)
  assert.equal(written(), undefined)
})

test('markEmpty: writes nothing for a dead drain or no drain', () => {
  const proc = setup({ alive: false })
  status.markEmpty(get(proc, []), NOW)
  assert.equal(lib.readDrain().emptySince, undefined)
  lib.writeDrain(null)
  status.markEmpty(null, NOW)
  assert.equal(lib.readDrain(), null)
})

test('state: dead beats done, past-limit, and active', () => {
  const proc = setup({ alive: false, idleMin: 25, until: '2026-12-12T11:00:00Z' })
  assert.equal(get(proc, []).state, 'dead')
  assert.equal(get(proc, [claim()]).state, 'dead')
  const other = setup()
  lib.writeDrain({ session: 'S1', since: SINCE, until: UNTIL, by: 'owner' })
  writeFileSync(lib.LEAD_PIDS_FILE, JSON.stringify({ S1: { pid: 100, started: '4999', at: 'x' } }))
  assert.equal(get(other, [claim()]).state, 'dead')
})

test('state: done beats past-limit, and past-limit beats active', () => {
  const late = '2026-12-12T11:00:00Z'
  assert.equal(get(setup({ idleMin: 25, until: late }), []).state, 'done')
  assert.equal(get(setup({ until: late }), [claim()]).state, 'past-limit')
  assert.equal(get(setup({ until: late }), []).state, 'past-limit')
})

test('the claims of the status are the live claims of the drain session only', () => {
  const proc = setup()
  const claims = [claim(), claim({ id: 'b2', session: 'S2' }), claim({ id: 'c3', session: null })]
  assert.deepEqual(
    get(proc, claims).claims.map((entry) => entry.id),
    ['a1'],
  )
  const old = claim({ id: 'o', since: '2026-12-12T08:00:00Z' })
  const ended = get(proc, [old], { facts: () => ({ found: true, session: 'S1', ended: true }) })
  assert.deepEqual(ended.claims, [])
  const kept = get(proc, [old], { facts: () => ({ found: true, session: 'S1', ended: false }) })
  assert.equal(kept.claims.length, 1)
})

test('applies: only active and past-limit', () => {
  assert.equal(status.applies({ state: 'active' }), true)
  assert.equal(status.applies({ state: 'past-limit' }), true)
  assert.equal(status.applies({ state: 'done' }), false)
  assert.equal(status.applies({ state: 'dead' }), false)
})

test('ownedIssues lists the issues of the claims and the land runs once, when the drain applies', () => {
  const owned = {
    state: 'active',
    claims: [claim(), claim({ id: 'b', issue: 8 }), claim({ id: 'c', issue: 7 })],
    lands: [9, 8],
  }
  assert.deepEqual(status.ownedIssues(owned).sort(), [7, 8, 9])
  assert.deepEqual(status.ownedIssues({ ...owned, state: 'dead' }), [])
  assert.deepEqual(status.ownedIssues({ ...owned, state: 'done' }), [])
})

test('outgoingCounts holds the counts of the claims by slot kind, and zeros when the drain does not apply', () => {
  const claims = [
    claim({ id: 'a', slot: 'implementation' }),
    claim({ id: 'b', slot: 'implementation' }),
    claim({ id: 'c', slot: 'fable' }),
    claim({ id: 'd', slot: 'milestone' }),
  ]
  assert.deepEqual(status.outgoingCounts({ state: 'past-limit', claims }, DEFAULT_LIMITS), {
    implementation: 2,
    fable: 1,
    total: 3,
  })
  assert.deepEqual(status.outgoingCounts({ state: 'dead', claims }, DEFAULT_LIMITS), {
    implementation: 0,
    fable: 0,
    total: 0,
  })
})

test('landRuns lists the land runs of descendants of the root process only', () => {
  const proc = procDir()
  addProc(proc, 100, 'claude', 1, 5000)
  addProc(proc, 110, 'bash', 100, 1)
  addProc(proc, 120, 'node', 110, 2, [
    'node',
    '/w/flow-scripts/land.mjs',
    '55',
    '--issue',
    '7',
    '8',
    '--worktree',
    '/w',
  ])
  addProc(proc, 130, 'node', 100, 3, ['node', 'land.mjs', '56', '--no-issue'])
  addProc(proc, 140, 'node', 100, 4, ['node', 'land.mjs', '57', '--issue', '9'])
  addProc(proc, 300, 'claude', 1, 6000)
  addProc(proc, 310, 'node', 300, 5, ['node', 'land.mjs', '58', '--issue', '99'])
  addProc(proc, 320, 'node', 100, 6, ['node', 'not-land.mjs', '59', '--issue', '77'])
  assert.deepEqual(status.landRuns(proc, 100).sort(), [7, 8, 9])
  assert.deepEqual(status.landRuns(proc, 300), [99])
  assert.deepEqual(status.landRuns(proc, 999), [])
})

test('the status has the land runs of its process', () => {
  const proc = setup()
  addProc(proc, 120, 'node', 100, 2, ['node', 'land.mjs', '55', '--issue', '7'])
  assert.deepEqual(get(proc, []).lands, [7])
})

test('a bad drain file throws', () => {
  writeFileSync(lib.DRAIN_FILE, '{nope')
  assert.throws(() => get(procDir()))
  lib.writeDrain(null)
})

// --- drainResume (D7) ---
const resume = (proc, input) => status.drainResume(input, { now: NOW, proc, claims: [], facts: () => ({}) })

test('drainResume: the drain session, not a resume, with an applying drain, gets the card', () => {
  const proc = setup()
  for (const source of ['compact', 'startup', 'clear']) {
    const out = resume(proc, { session_id: 'S1', source })
    assert.equal(out.mode, 'outgoing')
    assert.equal(out.text, status.drainCard())
  }
  assert.match(status.drainCard(), /control\.mjs/)
  assert.doesNotMatch(status.drainCard(), /<flow-scripts>/)
})

test('drainResume: the drain session after a resume gets the dead text and the mail form', () => {
  const proc = setup()
  const out = resume(proc, { session_id: 'S1', source: 'resume' })
  assert.equal(out.mode, 'dead')
  assert.ok(out.text.startsWith('Your agents are dead. Send one handover mail. Stop.'))
  for (const line of ['Agent:', 'Result:', 'Report:', 'Change:', 'Next:']) assert.ok(out.text.includes(line))
})

test('drainResume: a different session gets one line with the owned issues', () => {
  const proc = setup()
  const out = status.drainResume(
    { session_id: 'S2', source: 'startup' },
    { now: NOW, proc, claims: [claim({ issue: 7 }), claim({ id: 'a2', issue: 9 })], facts: () => ({}) },
  )
  assert.deepEqual(out, {
    mode: 'new',
    text: 'DRAIN: the outgoing lead owns #7, #9. Do not dispatch for them and do not remove their worktrees.',
  })
})

test('drainResume: none with no drain, or when the drain does not apply', () => {
  lib.writeDrain(null)
  assert.deepEqual(resume(procDir(), { session_id: 'S1', source: 'compact' }), { mode: 'none', text: '' })
  const dead = setup({ alive: false })
  assert.equal(resume(dead, { session_id: 'S1', source: 'compact' }).mode, 'none')
  assert.equal(resume(dead, { session_id: 'S2', source: 'startup' }).mode, 'none')
  const done = setup({ idleMin: 25 })
  assert.equal(resume(done, { session_id: 'S2', source: 'startup' }).mode, 'none')
})

test('drain-card.md is at most 2 KB and names each item of D7', () => {
  const card = readFileSync(status.DRAIN_CARD_FILE, 'utf8')
  assert.ok(Buffer.byteLength(card) <= 2048)
  const items = [
    /start no agent/i,
    /do not read or ack mail to `lead`/i,
    /no due item/i,
    /do not write the lead sheet/i,
    /no `land\.mjs`/,
    /no `dispatch-check\.mjs`/,
    /delete the heartbeat cron/i,
    /30 minutes/,
    /<flow-scripts>\/control\.mjs drain status/,
    /one `handover` mail/,
    /take no next step/i,
    /Result: drain done/,
    /notice to the concierge/i,
    /`past-limit`/,
    /stop no agent/i,
    /STOP NOW/,
    /Result: stopped/,
    /Agent:.*\n.*Result:.*\n.*Report:.*\n.*Change:.*\n.*Next:/,
  ]
  for (const item of items) assert.match(card, item)
})

test('cleanup', () => rmSync(state, { recursive: true, force: true }))
