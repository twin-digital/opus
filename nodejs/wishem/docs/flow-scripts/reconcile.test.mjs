// Usage: node --test reconcile.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { reconcile } from './reconcile.mjs'
import { appendEventTo } from './work-events.mjs'
import { loadFolded } from './work-fold.mjs'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const MIN = 60_000
const iso = (minutesAgo) => new Date(NOW - minutesAgo * MIN).toISOString().replace(/\.\d+Z$/, 'Z')
const fact = (extra = {}) => ({
  found: true,
  session: 'S1',
  mtimeMs: NOW - 60 * MIN,
  ended: false,
  unread: false,
  ...extra,
})

const setup = (t, table = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'reconcile-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const events = []
  const written = []
  const file = join(dir, 'events-2026-12-10.jsonl')
  const put = (minutesAgo, fields) => {
    events.push(JSON.stringify({ t: iso(minutesAgo), by: 'test', ...fields }))
    writeFileSync(file, `${events.join('\n')}\n`)
  }
  const run = () => {
    const result = reconcile(loadFolded(dir).state, {
      now: NOW,
      facts: (id) => table[id] ?? { found: false },
      append: (fields) => {
        written.push(fields)
        appendEventTo(dir, fields, new Date(NOW))
      },
    })
    return result
  }
  return { dir, put, run, written, table, state: () => loadFolded(dir).state }
}
const lead = (put, minutes = 90) =>
  put(minutes, { ev: 'dispatched', issue: 1, agent: 'L', parent: null, session: 'S1', slot: 'implementation' })

test('reconcile: a claim with a missed returned event and an ended log gets returned by reconcile, one time', (t) => {
  const s = setup(t, { A1: fact({ ended: true }) })
  s.put(20, { ev: 'dispatched', issue: 5, agent: 'A1', slot: 'implementation', session: 'S1' })
  const result = s.run()
  assert.deepEqual(s.written, [{ ev: 'returned', agent: 'A1', why: 'log ended', by: 'reconcile' }])
  assert.equal(result.released.length, 1)
  assert.equal(s.state().agents.length, 0)
  s.written.length = 0
  s.run()
  assert.deepEqual(s.written, [])
})

test('reconcile: only the claims of the current session stay', (t) => {
  const s = setup(t, { L: fact(), X: fact({ session: 'S0' }), Y: fact() })
  lead(s.put)
  s.put(20, { ev: 'dispatched', issue: 5, agent: 'X', session: 'S0' })
  s.put(20, { ev: 'dispatched', issue: 6, agent: 'Y', session: 'S1' })
  s.run()
  assert.deepEqual(s.written, [{ ev: 'returned', agent: 'X', why: 'other session', by: 'reconcile' }])
  assert.deepEqual(
    s.state().agents.map((claim) => claim.id),
    ['L', 'Y'],
  )
})

test('reconcile: during a handover the claims of the drain session and of the lead session stay', (t) => {
  const s = setup(t, { L: fact(), D: fact({ session: 'S0' }), X: fact({ session: 'S9' }) })
  lead(s.put)
  s.put(20, { ev: 'dispatched', issue: 5, agent: 'D', session: 'S0' })
  s.put(20, { ev: 'dispatched', issue: 6, agent: 'X', session: 'S9' })
  reconcile(s.state(), {
    now: NOW,
    facts: (id) => s.table[id],
    drain: 'S0',
    append: (fields) => {
      s.written.push(fields)
      appendEventTo(s.dir, fields, new Date(NOW))
    },
  })
  assert.deepEqual(s.written, [{ ev: 'returned', agent: 'X', why: 'other session', by: 'reconcile' }])
  assert.deepEqual(
    s.state().agents.map((claim) => claim.id),
    ['L', 'D'],
  )
})

test('reconcile: an unread log keeps the claim, lists it as unread, and writes no event', (t) => {
  const s = setup(t, { A1: fact({ unread: true }) })
  s.put(20, { ev: 'dispatched', issue: 5, agent: 'A1' })
  const result = s.run()
  assert.deepEqual(s.written, [])
  assert.deepEqual(
    result.unread.map((claim) => claim.id),
    ['A1'],
  )
})

test('reconcile: a claim with no agent id is released by its tool_use_id after the grace time', (t) => {
  const s = setup(t)
  s.put(20, { ev: 'dispatched', issue: 5, tool_use_id: 'tu1' })
  s.put(2, { ev: 'dispatched', issue: 6, tool_use_id: 'tu2' })
  s.run()
  assert.deepEqual(s.written, [{ ev: 'returned', tool_use_id: 'tu1', why: 'no log', by: 'reconcile' }])
  assert.deepEqual(
    s.state().agents.map((claim) => claim.tool_use_id),
    ['tu2'],
  )
})

const released = (s, id = 'R') => {
  s.put(60, {
    ev: 'dispatched',
    issue: 5,
    agent: id,
    slot: 'implementation',
    role: 'sublead',
    session: 'S1',
    parent: 'L',
  })
  s.put(30, { ev: 'returned', agent: id, by: 'reconcile', why: 'log ended' })
}

test('reconcile: a child dispatched event opens a released claim again, one time', (t) => {
  const s = setup(t, { R: fact({ ended: true }) })
  released(s)
  s.put(10, { ev: 'dispatched', issue: 5, agent: 'C1', parent: 'R', slot: 'implementation' })
  const result = s.run()
  assert.equal(result.reopened.length, 1)
  assert.equal(s.written[0].ev, 'dispatched')
  assert.deepEqual(
    {
      agent: s.written[0].agent,
      by: s.written[0].by,
      why: s.written[0].why,
      role: s.written[0].role,
      parent: s.written[0].parent,
    },
    { agent: 'R', by: 'reconcile', why: 'child event', role: 'sublead', parent: 'L' },
  )
  assert.equal(
    s.state().agents.some((claim) => claim.id === 'R'),
    true,
  )
  s.written.length = 0
  s.run()
  assert.deepEqual(s.written, [])
})

test('reconcile: a child returned event opens a released claim again, but a reconcile release of the child does not', (t) => {
  const s = setup(t, { R: fact({ ended: true }), R2: fact({ ended: true }) })
  released(s)
  released(s, 'R2')
  s.put(40, { ev: 'dispatched', issue: 5, agent: 'C1', parent: 'R' })
  s.put(10, { ev: 'returned', agent: 'C1', by: 'subagent-stop-hook' })
  s.put(40, { ev: 'dispatched', issue: 5, agent: 'C2', parent: 'R2' })
  s.put(10, { ev: 'returned', agent: 'C2', by: 'reconcile' })
  s.run()
  assert.deepEqual(
    s.written.filter((e) => e.ev === 'dispatched').map((e) => [e.agent, e.why]),
    [['R', 'child event']],
  )
})

test('reconcile: a log that grew after the release opens the claim again, and a log that grew and ended does not', (t) => {
  const s = setup(t, {
    G: fact({ mtimeMs: NOW - 5 * MIN }),
    E: fact({ mtimeMs: NOW - 5 * MIN, ended: true }),
    Q: fact({ mtimeMs: NOW - 90 * MIN }),
  })
  for (const id of ['G', 'E', 'Q']) released(s, id)
  s.run()
  assert.deepEqual(
    s.written.map((e) => [e.agent, e.why]),
    [['G', 'log grew']],
  )
})

test('reconcile: a claim released for another session does not open again when its log grows', (t) => {
  const s = setup(t, { O: fact({ mtimeMs: NOW - 5 * MIN, session: 'S0' }) })
  s.put(60, { ev: 'dispatched', issue: 5, agent: 'O', session: 'S0' })
  s.put(30, { ev: 'returned', agent: 'O', by: 'reconcile', why: 'other session' })
  s.run()
  assert.deepEqual(s.written, [])
})

test('reconcile: a reopen is held for 10 minutes and is not released in the same build', (t) => {
  const s = setup(t, { G: fact({ mtimeMs: NOW - 5 * MIN, ended: false }) })
  released(s, 'G')
  s.run()
  s.written.length = 0
  s.run()
  assert.deepEqual(s.written, [])
  assert.equal(s.state().agents[0].id, 'G')
})

test('reconcile: a child dispatched in the same second as the release opens the claim again', (t) => {
  const s = setup(t, { R: fact({ ended: true }) })
  released(s)
  s.put(30, { ev: 'dispatched', issue: 5, agent: 'C1', parent: 'R', slot: 'implementation' })
  s.run()
  assert.deepEqual(
    s.written.filter((e) => e.ev === 'dispatched').map((e) => [e.agent, e.why]),
    [['R', 'child event']],
  )
})

test('reconcile: a claim with no agent id and no tool_use_id is skipped, and the claims after it are reconciled', (t) => {
  const s = setup(t, { A1: fact({ ended: true }) })
  s.put(30, { ev: 'dispatched', issue: 5 })
  s.put(20, { ev: 'dispatched', issue: 6, agent: 'A1', slot: 'implementation', session: 'S1' })
  const result = s.run()
  assert.deepEqual(s.written, [{ ev: 'returned', agent: 'A1', why: 'log ended', by: 'reconcile' }])
  assert.equal(result.error, null)
})

test('reconcile: a fault of one append does not stop the pass, and the first fault is returned', () => {
  const state = {
    leadSession: 'S1',
    released: [],
    parents: {},
    agents: ['A1', 'A2', 'A3'].map((id) => ({ id, since: iso(30), session: 'S1', tool_use_id: null })),
  }
  const written = []
  const result = reconcile(state, {
    now: NOW,
    facts: () => fact({ ended: true }),
    append: (fields) => {
      if (fields.agent === 'A1') throw new Error('disk one')
      if (fields.agent === 'A2') throw new Error('disk two')
      written.push(fields.agent)
    },
  })
  assert.deepEqual(written, ['A3'])
  assert.equal(result.error, 'disk one')
  assert.equal(result.released.length, 1)
})

test('reconcile: a foreground child that ended normally gives no release by reconcile', (t) => {
  const s = setup(t)
  lead(s.put)
  s.put(25, { ev: 'dispatched', issue: 5, tool_use_id: 'X', parent: 'L', slot: 'implementation', session: 'S1' })
  s.put(24, { ev: 'returned', agent: 'C1', by: 'subagent-stop-hook' })
  s.put(23, { ev: 'dispatched', issue: 5, agent: 'C1', tool_use_id: 'X', parent: 'L', session: 'S1' })
  s.table.L = fact()
  s.run()
  assert.deepEqual(s.written, [])
  assert.deepEqual(
    s.state().agents.map((claim) => claim.id),
    ['L'],
  )
})

test('reconcile: a claim with no agent id under an open parent follows the log of the parent', (t) => {
  const s = setup(t, { P: fact(), Q: fact({ ended: true }) })
  for (const id of ['P', 'Q'])
    s.put(60, { ev: 'dispatched', issue: 5, agent: id, role: 'sublead', parent: null, session: 'S1' })
  s.put(30, { ev: 'dispatched', issue: 5, tool_use_id: 'under-live', parent: 'P', session: 'S1' })
  s.put(30, { ev: 'dispatched', issue: 6, tool_use_id: 'under-ended', parent: 'Q', session: 'S1' })
  s.run()
  assert.deepEqual(
    s.written.map((e) => [e.tool_use_id ?? e.agent, e.why]),
    [['under-ended', 'no log']],
  )
})
