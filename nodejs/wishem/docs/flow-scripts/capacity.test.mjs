// Usage: node --test capacity.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const stateDir = resolve(mkdtempSync(join('.superpowers', 'capacity-test-')))
process.env.WISHEM_STATE_DIR = stateDir
const { DEFAULT_LIMITS } = await import('./limits.mjs')
const { appendEvent } = await import('./work-events.mjs')
const { capacity, currentSession, liveClaims, openClaims } = await import('./capacity.mjs')

const NOW = Date.parse('2026-12-09T12:00:00Z')
const HOUR = 3_600_000
const claim = (slot, id = slot, extra = {}) => ({ id, slot, issue: 1, since: '2026-12-09T11:59:00Z', ...extra })

test('capacity counts held and free for each slot kind and the total', () => {
  const claims = [
    claim('implementation', 'a'),
    claim('implementation', 'b'),
    claim('fable', 'c'),
    claim('milestone', 'd'),
    claim('none', 'e'),
  ]
  const result = capacity(DEFAULT_LIMITS, claims)
  assert.deepEqual(
    Object.fromEntries(Object.entries(result).map(([kind, { held, free, cap }]) => [kind, [held, free, cap]])),
    {
      implementation: [2, 1, 3],
      fable: [1, 1, 2],
      milestone: [1, 0, 1],
      total: [4, 5, 9],
    },
  )
  assert.deepEqual(
    result.implementation.claims.map((entry) => entry.id),
    ['a', 'b'],
  )
})

test('capacity never gives a free number below 0', () => {
  const claims = [claim('implementation', 'a'), claim('implementation', 'b')]
  const limits = { caps: { ...DEFAULT_LIMITS.caps, implementers: 1 } }
  assert.equal(capacity(limits, claims).implementation.free, 0)
})

test('capacity counts a claim with no slot only in the total', () => {
  const result = capacity(DEFAULT_LIMITS, [claim(undefined, 'a'), claim(null, 'b')])
  assert.equal(result.total.held, 2)
  assert.equal(result.implementation.held, 0)
})

const factsOf = (table) => (id) => table[id]
const fact = (extra = {}) => ({ found: true, session: 'S1', mtimeMs: NOW, ended: false, unread: false, ...extra })

test('liveClaims keeps a live or unread claim and drops an ended, a lost, a no-id, or an other-session claim', () => {
  const old = '2026-12-09T08:00:00Z'
  const table = {
    live: fact(),
    unread: fact({ unread: true }),
    ended: fact({ ended: true }),
    lost: { found: false },
    other: fact({ session: 'S0' }),
  }
  const claims = [
    ...Object.keys(table).map((id) => claim('implementation', id, { since: old })),
    claim('implementation', 'new'),
    { ...claim('implementation'), id: null, since: old },
    { ...claim('implementation'), id: null },
  ]
  const kept = liveClaims(claims, { now: NOW, facts: factsOf(table), current: 'S1' })
  assert.deepEqual(
    kept.map((entry) => entry.id),
    ['live', 'unread', 'new', null],
  )
})

test('liveClaims: a no-id claim of 30 minutes follows the log of its open parent', () => {
  const since = '2026-12-09T11:30:00Z'
  const table = { P: fact(), Q: fact({ ended: true }) }
  const claims = [
    claim('implementation', 'P', { since }),
    claim('implementation', 'Q', { since }),
    { ...claim('implementation'), id: null, parent: 'P', tool_use_id: 'x1', since },
    { ...claim('implementation'), id: null, parent: 'Q', tool_use_id: 'x2', since },
    { ...claim('implementation'), id: null, parent: 'Z', tool_use_id: 'x3', since },
  ]
  const kept = liveClaims(claims, { now: NOW, facts: factsOf(table), current: 'S1' })
  assert.deepEqual(
    kept.map((entry) => entry.tool_use_id ?? entry.id),
    ['P', 'Q', 'x1'],
  )
})

test('liveClaims keeps a silent claim for hours', () => {
  const kept = liveClaims([claim('fable', 'a', { since: '2026-12-09T01:00:00Z' })], {
    now: NOW,
    facts: () => fact({ mtimeMs: NOW - 10 * HOUR }),
  })
  assert.equal(kept.length, 1)
})

test('liveClaims reads the log facts one time for each claim older than 10 minutes', () => {
  const calls = []
  liveClaims([claim('fable', 'a', { since: '2026-12-09T08:00:00Z' }), claim('fable', 'b')], {
    now: NOW,
    facts: (id) => (calls.push(id), fact()),
  })
  assert.deepEqual(calls, ['a'])
})

test('openClaims reads the slot record of the event files', () => {
  const state = mkdtempSync(join(tmpdir(), 'capacity-'))
  try {
    const at = new Date('2026-12-09T11:59:00Z')
    appendEvent(
      state,
      {
        ev: 'dispatched',
        issue: 5,
        milestone: 30,
        slot: 'fable',
        agent: 'x1',
        parent: null,
        session: 's',
        role: 'fable-slot',
        by: 'flow-hook',
      },
      at,
    )
    appendEvent(state, { ev: 'dispatched', issue: 6, slot: 'implementation', agent: 'x2', by: 'flow-hook' }, at)
    appendEvent(state, { ev: 'returned', agent: 'x2', by: 'subagent-stop-hook' }, at)
    const claims = openClaims(join(state, 'work'))
    assert.equal(claims.length, 1)
    assert.deepEqual(
      { id: claims[0].id, slot: claims[0].slot, milestone: claims[0].milestone, parent: claims[0].parent },
      { id: 'x1', slot: 'fable', milestone: 30, parent: null },
    )
    mkdirSync(join(state, 'empty'))
    writeFileSync(join(state, 'empty', 'baseline.json'), 'not json')
    assert.deepEqual(openClaims(join(state, 'empty')), [])
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
})

const lead = (dir, session) => {
  mkdirSync(join(dir, 'work'), { recursive: true })
  appendEvent(dir, { ev: 'dispatched', issue: 5, agent: 'L', parent: null, session, by: 'flow-hook' })
}

const procWith = (dir, started) => {
  const proc = join(dir, 'proc')
  mkdirSync(join(proc, '100'), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? started : '0'))
  writeFileSync(join(proc, '100', 'stat'), `100 (claude) S 1 ${rest.join(' ')} 0 0\n`)
  return proc
}

test('currentSession is the lead session with no drain, and the lead and drain sessions with a live drain', () => {
  const dir = join(stateDir, 'cs')
  lead(dir, 'S2')
  const work = join(dir, 'work')
  assert.equal(currentSession(work), 'S2')
  mkdirSync(join(stateDir, 'control'), { recursive: true })
  writeFileSync(join(stateDir, 'control', 'drain.json'), JSON.stringify({ session: 'S1' }))
  writeFileSync(
    join(stateDir, 'control', 'lead-pids.json'),
    JSON.stringify({ S1: { pid: 100, started: '5000', at: 'x' } }),
  )
  const proc = procWith(dir, '5000')
  assert.deepEqual(currentSession(work, proc), ['S2', 'S1'])
  assert.equal(currentSession(work, procWith(join(dir, 'other'), '1')), 'S2')
  rmSync(join(stateDir, 'control', 'drain.json'))
  assert.equal(currentSession(work, proc), 'S2')
})

test('currentSession with a drain and no lead dispatch is the drain session alone', () => {
  const dir = join(stateDir, 'cs2')
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(join(stateDir, 'control', 'drain.json'), JSON.stringify({ session: 'S1' }))
  assert.deepEqual(currentSession(join(dir, 'work'), procWith(dir, '5000')), ['S1'])
  rmSync(join(stateDir, 'control', 'drain.json'))
  assert.equal(currentSession(join(dir, 'work'), procWith(dir, '5000')), undefined)
})

test('liveClaims keeps a claim of a session in the list current', () => {
  const claims = [claim('implementation', 'a', { session: 'S1', since: '2026-12-09T08:00:00Z' })]
  const table = { a: fact() }
  assert.equal(liveClaims(claims, { now: NOW, facts: factsOf(table), current: 'S2' }).length, 0)
  assert.equal(liveClaims(claims, { now: NOW, facts: factsOf(table), current: ['S2', 'S1'] }).length, 1)
})
