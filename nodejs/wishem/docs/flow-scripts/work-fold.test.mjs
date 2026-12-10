// Usage: node --test work-fold.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  applyEvents,
  dispatchNote,
  emptyState,
  eventIssues,
  foldDaily,
  foldEvents,
  loadFolded,
  stageOf,
} from './work-fold.mjs'

const NOW = Date.parse('2026-12-09T12:00:00Z')
const H = 3_600_000
const at = (hours) => new Date(NOW - hours * H).toISOString().replace(/\.\d+Z$/, 'Z')
const ev = (hours, fields) => ({ t: at(hours), by: 'test', ...fields })
const dir = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'fold-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  return d
}
const writeDay = (d, day, events) =>
  writeFileSync(join(d, `events-${day}.jsonl`), events.map((e) => JSON.stringify(e)).join('\n') + '\n')
const issue = (over = {}) => ({
  number: 1,
  tasks: [{}],
  summary: { current: { n: '1' } },
  pulls: [],
  mergedPulls: [],
  lastMs: NOW - H,
  flags: [],
  ...over,
})

test('fold: an agent keeps the slot, the milestone, the parent, and the session of the dispatched event', () => {
  const pre = ev(3, {
    ev: 'dispatched',
    issue: 1,
    tool_use_id: 'tu1',
    slot: 'fable',
    milestone: 30,
    parent: 'p1',
    session: 's1',
  })
  const post = ev(2, { ev: 'dispatched', issue: 1, tool_use_id: 'tu1', agent: 'aa', slot: 'fable', milestone: 30 })
  const [agent] = foldEvents(emptyState(), [pre, post]).agents
  assert.deepEqual(
    { slot: agent.slot, milestone: agent.milestone, parent: agent.parent, session: agent.session },
    { slot: 'fable', milestone: 30, parent: 'p1', session: 's1' },
  )
})

test('fold: a later dispatched event gives the slot and the milestone to an agent that has none', () => {
  const pre = ev(3, { ev: 'dispatched', issue: 1, tool_use_id: 'tu1' })
  const post = ev(2, { ev: 'dispatched', issue: 1, tool_use_id: 'tu1', agent: 'aa', slot: 'fable', milestone: 30 })
  const [agent] = foldEvents(emptyState(), [pre, post]).agents
  assert.deepEqual([agent.slot, agent.milestone], ['fable', 30])
})

test('fold: the Pre and Post dispatch events make one agent, and returned removes it', () => {
  const pre = ev(3, { ev: 'dispatched', issue: 1, tool_use_id: 'tu1', role: 'implementer', next: 'gate' })
  const post = ev(3, { ev: 'dispatched', issue: 1, tool_use_id: 'tu1', agent: 'aa', role: 'implementer' })
  const s = foldEvents(emptyState(), [pre, post])
  assert.deepEqual(
    s.agents.map((a) => a.id),
    ['aa'],
  )
  assert.equal(s.issues[1].next, 'gate')
  const done = foldEvents(s, [ev(2, { ev: 'returned', agent: 'aa' })])
  assert.deepEqual(done.agents, [])
})

test('fold: pause, wait, block, resume, and land events', () => {
  let s = foldEvents(emptyState(), [
    ev(5, { ev: 'paused', issue: 1, why: 'owner' }),
    ev(4, { ev: 'waiting', issue: 2, on: '#9', why: 'slot' }),
    ev(3, { ev: 'land-started', issue: 3 }),
    ev(2, { ev: 'land-failed', issue: 3, why: 'ci' }),
  ])
  assert.equal(s.issues[1].paused.why, 'owner')
  assert.equal(s.issues[2].waiting.on, '#9')
  assert.deepEqual(s.issues[3].landing, { state: 'failed', t: at(2), why: 'ci' })
  s = foldEvents(s, [ev(1, { ev: 'resumed', issue: 1 }), ev(1, { ev: 'worktree-removed', issue: 3 })])
  assert.equal(s.issues[1].paused, null)
  assert.equal(s.issues[3], undefined)
})

test('stage: a derived merge wins over a pause event; the others follow the events and the tasks', () => {
  const paused = { paused: { why: 'x' } }
  assert.equal(stageOf(issue({ mergedPulls: [{ number: 5 }] }), paused, []), 'merged')
  assert.equal(stageOf(issue(), paused, []), 'paused')
  assert.equal(stageOf(issue(), { blocked: {} }, []), 'blocked')
  assert.equal(stageOf(issue(), { landing: { state: 'started' } }, []), 'landing')
  assert.equal(stageOf(issue(), {}, [{ role: 'final-review' }]), 'review')
  assert.equal(stageOf(issue(), {}, [{ role: 'gate-runner' }]), 'gate')
  assert.equal(stageOf(issue(), {}, []), 'build')
  assert.equal(stageOf(issue({ summary: null }), {}, []), 'plan')
  assert.equal(stageOf(issue({ summary: null }), {}, [{ role: 'implementer' }]), 'build')
  const done = issue({ summary: { current: null } })
  assert.equal(stageOf(done, {}, []), 'gate')
  assert.equal(stageOf({ ...done, pulls: [{ number: 2 }] }, {}, []), 'review')
})

test('applyEvents: a paused or waiting event removes DONE-NOT-LANDED and STALE, and keeps other flags', () => {
  const state = foldEvents(emptyState(), [
    ev(1, { ev: 'paused', issue: 1, why: 'o' }),
    ev(1, { ev: 'waiting', issue: 2, on: '#1' }),
  ])
  const list = [
    issue({ number: 1, flags: ['STALE'] }),
    issue({ number: 2, flags: ['DONE-NOT-LANDED', 'MERGED-STILL-QUEUED'] }),
    issue({ number: 3, flags: ['STALE'] }),
  ]
  applyEvents(list, { state, hasEvents: true }, { now: NOW })
  assert.deepEqual(list[0].flags, [])
  assert.deepEqual(list[1].flags, ['MERGED-STILL-QUEUED'])
  assert.ok(list[2].flags.includes('STALE'))
  assert.equal(list[0].stage, 'paused')
  assert.equal(list[1].waiting_on.on, '#1')
})

test('applyEvents: NO-EVENT for a commit with no dispatch event ever, not for a running agent or when no event exists', () => {
  const state = foldEvents(emptyState(), [ev(0.5, { ev: 'dispatched', issue: 2, agent: 'a', role: 'implementer' })])
  const list = [issue({ number: 1 }), issue({ number: 2 })]
  applyEvents(list, { state, hasEvents: true }, { now: NOW })
  assert.ok(list[0].flags.includes('NO-EVENT'))
  assert.ok(!list[1].flags.includes('NO-EVENT'))
  const none = [issue({ number: 1 })]
  applyEvents(none, { state: emptyState(), hasEvents: false }, { now: NOW })
  assert.deepEqual(none[0].flags, [])
})

test('foldDaily: folds the days before today into baseline.json, loadFolded reads baseline and newer files', (t) => {
  const d = dir(t)
  writeDay(d, '2026-12-07', [ev(60, { ev: 'paused', issue: 1, why: 'old' })])
  writeDay(d, '2026-12-08', [ev(30, { ev: 'dispatched', issue: 2, agent: 'x', role: 'planner' })])
  writeDay(d, '2026-12-09', [ev(1, { ev: 'returned', agent: 'x' }), ev(1, { ev: 'waiting', issue: 3, on: '#1' })])
  assert.deepEqual(foldDaily(d, NOW), { folded: 2, archived: 0 })
  assert.equal(JSON.parse(readFileSync(join(d, 'baseline.json'), 'utf8')).through, '2026-12-08')
  assert.deepEqual(foldDaily(d, NOW), { folded: 0, archived: 0 })
  const { state, hasEvents } = loadFolded(d)
  assert.equal(hasEvents, true)
  assert.equal(state.issues[1].paused.why, 'old')
  assert.deepEqual(state.agents, [])
  assert.equal(state.issues[3].waiting.on, '#1')
  assert.deepEqual(eventIssues(state).sort(), [1, 3])
})

test('foldDaily: moves the folded files older than 14 days to archive/, and keeps the newer ones', (t) => {
  const d = dir(t)
  writeDay(d, '2026-11-20', [ev(500, { ev: 'paused', issue: 1 })])
  writeDay(d, '2026-11-30', [ev(300, { ev: 'paused', issue: 2 })])
  assert.deepEqual(foldDaily(d, NOW), { folded: 2, archived: 1 })
  assert.ok(existsSync(join(d, 'archive', 'events-2026-11-20.jsonl')))
  assert.ok(existsSync(join(d, 'events-2026-11-30.jsonl')))
  mkdirSync(join(d, 'x'), { recursive: true })
  assert.equal(loadFolded(d).state.issues[1].paused !== null, true)
})

test('loadFolded: a line that is not valid is skipped', (t) => {
  const d = dir(t)
  writeFileSync(join(d, 'events-2026-12-09.jsonl'), `not json\n${JSON.stringify(ev(1, { ev: 'paused', issue: 4 }))}\n`)
  assert.equal(loadFolded(d).state.issues[4].paused.by, 'test')
})

test('dispatchNote: a merged, running, or paused issue gives one line, others none', () => {
  const snap = {
    current: [
      { number: 1, stage: 'merged', mergedPulls: [{ number: 7 }], agents: [] },
      { number: 2, stage: 'build', agents: [{ role: 'implementer' }], paused: null },
      { number: 3, stage: 'paused', agents: [], paused: { why: 'owner' } },
      { number: 4, stage: 'build', agents: [], paused: null },
    ],
  }
  assert.match(dispatchNote(snap, 1), /#1 is merged \(PR #7\)/)
  assert.match(dispatchNote(snap, 2), /1 running agent: implementer/)
  assert.match(dispatchNote(snap, 3), /is paused: owner/)
  assert.equal(dispatchNote(snap, 4), null)
  assert.equal(dispatchNote(snap, 99), null)
  assert.equal(dispatchNote(null, 1), null)
})

const noEvent = (events, lastMs) => {
  const list = [issue({ number: 1, lastMs })]
  applyEvents(list, { state: foldEvents(emptyState(), events), hasEvents: true }, { now: NOW })
  return list[0].flags.includes('NO-EVENT')
}
const run = (extra = []) => [
  ev(4, { ev: 'dispatched', issue: 1, agent: 'a', role: 'sublead' }),
  ev(0.5, { ev: 'returned', agent: 'a' }),
  ...extra,
]

test('emptyState has the keys that foldEvents keeps', () => {
  assert.deepEqual(Object.keys(emptyState()).sort(), [
    'agents',
    'issues',
    'leadSession',
    'parents',
    'released',
    'reopens',
    'returnedIds',
    'through',
  ])
  assert.deepEqual(emptyState().reopens, [])
  assert.deepEqual(emptyState().returnedIds, {})
})

test('foldEvents: the foreground order dispatched (no agent), returned, dispatched (agent) leaves no open claim', () => {
  const state = foldEvents(emptyState(), [
    ev(1, { ev: 'dispatched', issue: 5, tool_use_id: 'X', role: 'implementer', slot: 'implementation' }),
    ev(0.9, { ev: 'returned', agent: 'A', by: 'subagent-stop-hook' }),
    ev(0.8, { ev: 'dispatched', issue: 5, agent: 'A', tool_use_id: 'X', by: 'flow-hook' }),
  ])
  assert.deepEqual(state.agents, [])
  assert.equal(state.released.length, 1)
  assert.equal(state.released[0].id, 'A')
  assert.equal(state.released[0].by, 'subagent-stop-hook')
  assert.equal(state.released[0].at, at(0.9))
  assert.deepEqual(state.returnedIds, {})
  assert.equal(state.issues[5].lastReturnedAt, Date.parse(at(0.9)))
})

test('foldEvents: a returned id closes one dispatch only, a later dispatch of the agent opens a claim', () => {
  const state = foldEvents(emptyState(), [
    ev(3, { ev: 'returned', agent: 'A', by: 'subagent-stop-hook' }),
    ev(2, { ev: 'dispatched', issue: 5, agent: 'A', by: 'flow-hook' }),
    ev(1, { ev: 'dispatched', issue: 5, agent: 'A', by: 'reconcile' }),
  ])
  assert.deepEqual(
    state.agents.map((agent) => agent.id),
    ['A'],
  )
  assert.deepEqual(state.released, [])
})

test('foldEvents: a returned id with no dispatch is dropped after 24 hours', () => {
  const state = foldEvents(emptyState(), [
    ev(30, { ev: 'returned', agent: 'A', by: 'subagent-stop-hook' }),
    ev(0, { ev: 'paused', issue: 5 }),
  ])
  assert.deepEqual(state.returnedIds, {})
})

test('applyEvents: NO-EVENT needs a commit later than the last return plus 10 minutes, with no dispatch after the return', () => {
  assert.equal(noEvent(run(), NOW - (40 / 60) * H), false, 'a run of 4 hours with a commit inside the run')
  assert.equal(noEvent(run(), NOW - (25 / 60) * H), false, 'a commit 5 minutes after the return')
  assert.equal(noEvent(run(), NOW - (15 / 60) * H), true, 'a commit 15 minutes after the return')
  assert.equal(
    noEvent(run([ev(0.4, { ev: 'dispatched', issue: 1, agent: 'b' })]), NOW - 0.2 * H),
    false,
    'a dispatch after the return',
  )
})

test('applyEvents: a running agent gives no NO-EVENT, and the last return time survives a fold', (t) => {
  const running = [ev(4, { ev: 'dispatched', issue: 1, agent: 'a', role: 'sublead' })]
  assert.equal(noEvent(running, NOW - 0.1 * H), false)
  const d = dir(t)
  writeDay(d, '2026-12-08', [
    ev(30, { ev: 'dispatched', issue: 1, agent: 'a', role: 'implementer' }),
    ev(29, { ev: 'returned', agent: 'a' }),
  ])
  foldDaily(d, NOW)
  const { state } = loadFolded(d)
  assert.equal(state.issues[1].lastReturnedAt, Date.parse(at(29)))
})

test('stageOf: plan-review gives plan, and finisher gives landing', () => {
  assert.equal(stageOf(issue(), undefined, [{ role: 'plan-review' }]), 'plan')
  assert.equal(
    stageOf(issue({ pulls: [{ number: 5 }], summary: { current: null } }), undefined, [{ role: 'finisher' }]),
    'landing',
  )
  assert.equal(stageOf(issue(), undefined, [{ role: 'opus-review' }]), 'review')
})

test('fold: released keeps the claim of each returned event with the time, the reason, and who released it', () => {
  const state = foldEvents(emptyState(), [
    ev(3, { ev: 'dispatched', issue: 1, agent: 'a', role: 'implementer', slot: 'implementation', parent: 'p' }),
    ev(3, { ev: 'dispatched', issue: 2, agent: 'b', role: 'implementer' }),
    ev(2, { ev: 'returned', agent: 'a', by: 'subagent-stop-hook' }),
    ev(1, { ev: 'returned', agent: 'b', by: 'reconcile', why: 'log ended' }),
    ev(1, { ev: 'returned', agent: 'nobody', by: 'reconcile' }),
  ])
  assert.deepEqual(
    state.released.map(({ id, at: when, by, why, slot, parent }) => ({ id, when, by, why, slot, parent })),
    [
      { id: 'a', when: at(2), by: 'subagent-stop-hook', why: null, slot: 'implementation', parent: 'p' },
      { id: 'b', when: at(1), by: 'reconcile', why: 'log ended', slot: null, parent: null },
    ],
  )
})

test('fold: released keeps only the entries of the last 24 hours before the newest event', () => {
  const state = foldEvents(emptyState(), [
    ev(30, { ev: 'dispatched', issue: 1, agent: 'old' }),
    ev(26, { ev: 'returned', agent: 'old', by: 'x' }),
    ev(2, { ev: 'dispatched', issue: 1, agent: 'new' }),
    ev(1, { ev: 'returned', agent: 'new', by: 'x' }),
  ])
  assert.deepEqual(
    state.released.map((entry) => entry.id),
    ['new'],
  )
})

test('fold: a dispatched event for a released agent opens it again and takes it out of released', () => {
  const state = foldEvents(emptyState(), [
    ev(3, { ev: 'dispatched', issue: 1, agent: 'a' }),
    ev(2, { ev: 'returned', agent: 'a', by: 'reconcile' }),
    ev(1, { ev: 'dispatched', issue: 1, agent: 'a', by: 'reconcile' }),
  ])
  assert.equal(state.released.length, 0)
  assert.equal(state.agents[0].since, at(1))
})

test('fold: parents maps an agent id to its parent, for open or released agents only', () => {
  const state = foldEvents(emptyState(), [
    ev(3, { ev: 'dispatched', issue: 1, agent: 'c1', parent: 'p1' }),
    ev(3, { ev: 'dispatched', issue: 1, agent: 'c2', parent: 'p1' }),
    ev(2, { ev: 'returned', agent: 'c2', by: 'x' }),
    ev(2, { ev: 'dispatched', agent: 'c3', parent: 'p1' }),
  ])
  assert.deepEqual(state.parents, { c1: 'p1', c2: 'p1' })
})

test('fold: leadSession is the session of the newest dispatched event with parent null, and a child event does not change it', () => {
  const state = foldEvents(emptyState(), [
    ev(5, { ev: 'dispatched', issue: 1, agent: 'a', parent: null, session: 'S0' }),
    ev(3, { ev: 'dispatched', issue: 1, agent: 'b', parent: null, session: 'S1' }),
    ev(2, { ev: 'dispatched', issue: 1, agent: 'c', parent: 'b', session: 'S9' }),
    ev(1, { ev: 'dispatched', issue: 1, agent: 'd', session: 'S8' }),
  ])
  assert.equal(state.leadSession, 'S1')
  assert.equal(foldEvents(emptyState(), []).leadSession, null)
})

test('fold: an old baseline with none of the new keys folds', () => {
  const state = foldEvents({ through: '2026-12-01', agents: [], issues: {} }, [
    ev(1, { ev: 'dispatched', issue: 1, agent: 'a', parent: null, session: 'S1' }),
    ev(0.5, { ev: 'returned', agent: 'a', by: 'x' }),
  ])
  assert.equal(state.released.length, 1)
  assert.equal(state.leadSession, 'S1')
})

test('applyEvents: AGENT-LOST is set for an issue in unreadIssues, and the 2-hour rule is gone', () => {
  const state = foldEvents(emptyState(), [ev(5, { ev: 'dispatched', issue: 1, agent: 'old', role: 'implementer' })])
  const list = [issue({ number: 1 }), issue({ number: 2 })]
  applyEvents(list, { state, hasEvents: true }, { now: NOW })
  assert.ok(!list[0].flags.includes('AGENT-LOST'))
  applyEvents(list, { state, hasEvents: true }, { now: NOW, unreadIssues: [1] })
  assert.ok(list[0].flags.includes('AGENT-LOST'))
  assert.ok(!list[1].flags.includes('AGENT-LOST'))
})

test('fold: reopens keeps the time of each reconcile reopen of the last 24 hours', () => {
  const state = foldEvents(emptyState(), [
    ev(30, { ev: 'dispatched', issue: 1, agent: 'a', by: 'reconcile', why: 'child event' }),
    ev(26, { ev: 'dispatched', issue: 1, agent: 'b', by: 'reconcile', why: 'log grew' }),
    ev(2, { ev: 'dispatched', issue: 1, agent: 'c', by: 'reconcile', why: 'log grew' }),
    ev(1, { ev: 'dispatched', issue: 1, agent: 'd', by: 'flow-hook' }),
  ])
  assert.deepEqual(state.reopens, [at(2)])
})
