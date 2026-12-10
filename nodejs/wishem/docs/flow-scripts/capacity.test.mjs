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

test('liveClaims keeps a claim with a recent transcript and drops one with no transcript, a silent one, or a no-id one older than 2 hours', () => {
  const old = '2026-12-09T08:00:00Z'
  const seen = { live: NOW - 1000, silent: NOW - 3 * HOUR }
  const claims = [
    claim('implementation', 'live', { since: old }),
    claim('implementation', 'silent', { since: old }),
    claim('implementation', 'none', { since: old }),
    claim('implementation', 'new'),
    { ...claim('implementation'), id: null, since: old },
    { ...claim('implementation'), id: null, since: '2026-12-09T11:00:00Z' },
  ]
  const kept = liveClaims(claims, { now: NOW, transcript: (id) => seen[id] })
  assert.deepEqual(
    kept.map((entry) => entry.id),
    ['live', 'new', null],
  )
})

test('liveClaims calls stat one time for each claim that it checks', () => {
  const calls = []
  liveClaims([claim('fable', 'a', { since: '2026-12-09T08:00:00Z' }), claim('fable', 'b')], {
    now: NOW,
    transcript: (id) => (calls.push(id), NOW),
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
