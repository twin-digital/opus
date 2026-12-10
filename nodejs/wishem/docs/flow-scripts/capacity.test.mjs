// Usage: node --test capacity.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { capacity, liveClaims, openClaims } from './capacity.mjs'
import { DEFAULT_LIMITS } from './limits.mjs'
import { appendEvent } from './work-events.mjs'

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
