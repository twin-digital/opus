// Usage: node --test claim-check.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { claimVerdict, logFacts } from './claim-check.mjs'

const NOW = Date.parse('2026-12-10T12:00:00Z')
const MIN = 60_000
const old = '2026-12-10T11:00:00Z'
const claim = (extra = {}) => ({ id: 'a1', since: old, session: null, ...extra })
const facts = (extra = {}) => ({ found: true, session: 'S1', mtimeMs: NOW, ended: false, unread: false, ...extra })
const verdict = (c, f, rest = {}) =>
  claimVerdict(c, { facts: f, current: undefined, openClaims: [], now: NOW, ...rest })

test('verdict D3.1: a claim of 10 minutes or less is live whatever the log says', () => {
  const since = new Date(NOW - 10 * MIN).toISOString()
  assert.deepEqual(verdict(claim({ since }), facts({ ended: true }), { current: 'S2' }), { verdict: 'live', why: null })
  assert.deepEqual(verdict(claim({ since, id: null }), undefined), { verdict: 'live', why: null })
})

test('verdict D3.2: an open child claim keeps the claim, also with an ended log', () => {
  const child = { id: 'c1', parent: 'a1' }
  assert.equal(verdict(claim(), facts({ ended: true }), { openClaims: [child] }).verdict, 'live')
  assert.equal(
    verdict(claim(), facts({ ended: true }), { openClaims: [{ id: 'c1', parent: 'zz' }] }).verdict,
    'release',
  )
})

test('verdict D3.3: a different session releases the claim', () => {
  assert.deepEqual(verdict(claim({ session: 'S1' }), facts(), { current: 'S2' }), {
    verdict: 'release',
    why: 'other session',
  })
  assert.deepEqual(verdict(claim(), facts({ session: 'S1' }), { current: 'S2' }), {
    verdict: 'release',
    why: 'other session',
  })
  assert.equal(verdict(claim({ session: 'S2' }), facts(), { current: 'S2' }).verdict, 'live')
  assert.equal(verdict(claim({ session: 'S1' }), facts(), { current: undefined }).verdict, 'live')
})

test('verdict D3.3: a list of current sessions releases only a claim that is in none', () => {
  const current = ['S2', 'S1']
  assert.equal(verdict(claim({ session: 'S1' }), facts(), { current }).verdict, 'live')
  assert.equal(verdict(claim({ session: 'S2' }), facts(), { current }).verdict, 'live')
  assert.equal(verdict(claim(), facts({ session: 'S1' }), { current }).verdict, 'live')
  assert.deepEqual(verdict(claim({ session: 'S3' }), facts(), { current }), {
    verdict: 'release',
    why: 'other session',
  })
  assert.equal(verdict(claim({ session: 'S3' }), facts(), { current: [] }).verdict, 'live')
})

test('verdict D3.4: a claim with no agent id and no open parent releases after the grace time', () => {
  assert.deepEqual(verdict(claim({ id: null }), undefined), { verdict: 'release', why: 'no log' })
  assert.deepEqual(verdict(claim({ id: null, parent: 'P' }), undefined, { openClaims: [] }), {
    verdict: 'release',
    why: 'no log',
  })
})

test('verdict D3.4: a claim with no agent id and an open parent takes the verdict of the log of the parent', () => {
  const child = claim({ id: null, parent: 'P' })
  const openClaims = [claim({ id: 'P' })]
  const of = (parentFacts) => verdict(child, undefined, { openClaims, parentFacts })
  assert.deepEqual(of(facts()), { verdict: 'live', why: null })
  assert.deepEqual(of(facts({ unread: true })), { verdict: 'unread', why: null })
  assert.deepEqual(of(facts({ ended: true })), { verdict: 'release', why: 'no log' })
  assert.deepEqual(of({ found: false }), { verdict: 'release', why: 'no log' })
  assert.deepEqual(of(undefined), { verdict: 'release', why: 'no log' })
})

test('verdict D3.5 to D3.8: no log releases, an unread log keeps, an ended log releases, else live', () => {
  assert.deepEqual(verdict(claim(), facts({ found: false })), { verdict: 'release', why: 'no log' })
  assert.deepEqual(verdict(claim(), facts({ unread: true })), { verdict: 'unread', why: null })
  assert.deepEqual(verdict(claim(), facts({ ended: true })), { verdict: 'release', why: 'log ended' })
  assert.deepEqual(verdict(claim(), facts()), { verdict: 'live', why: null })
})

const withLogs = (run) => {
  const root = mkdtempSync(join(tmpdir(), 'claim-check-'))
  const folder = join(root, 'proj', 'S1', 'subagents')
  mkdirSync(folder, { recursive: true })
  try {
    run(root, (id, text) => writeFileSync(join(folder, `agent-${id}.jsonl`), text), folder)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
const line = (stop) => `${JSON.stringify({ message: { stop_reason: stop } })}\n`
const filler = `${JSON.stringify({ message: { content: 'x'.repeat(1000) } })}\n`

test('logFacts: the last stop_reason decides, and the session is the folder name', () => {
  withLogs((root, write) => {
    write('e', `${line('tool_use')}${line('end_turn')}`)
    write('r', `${line('end_turn')}${line('tool_use')}`)
    assert.deepEqual(
      { ...logFacts('e', root), mtimeMs: 0 },
      { found: true, session: 'S1', mtimeMs: 0, ended: true, unread: false },
    )
    assert.equal(logFacts('r', root).ended, false)
    assert.equal(logFacts('zz', root).found, false)
  })
})

test('logFacts: reads the full file when the last 64 KB has no stop_reason line', () => {
  withLogs((root, write) => {
    write('big', line('end_turn') + filler.repeat(100))
    const found = logFacts('big', root)
    assert.equal(found.ended, true)
    assert.equal(found.unread, false)
  })
})

test('logFacts: a bad last line is skipped, and a file with no stop_reason line is unread', () => {
  withLogs((root, write, folder) => {
    write('bad', `${line('end_turn')}{"message":{"stop_re`)
    assert.equal(logFacts('bad', root).ended, true)
    write('none', filler)
    assert.equal(logFacts('none', root).unread, true)
    mkdirSync(join(folder, 'agent-dir.jsonl'))
    assert.deepEqual(
      { found: logFacts('dir', root).found, unread: logFacts('dir', root).unread },
      { found: true, unread: true },
    )
  })
})
