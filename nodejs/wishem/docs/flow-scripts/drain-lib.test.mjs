// Usage: node --test drain-lib.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

mkdirSync('.superpowers', { recursive: true })
const state = resolve(mkdtempSync(join('.superpowers', 'drain-lib-test-')))
mkdirSync(join(state, 'control'), { recursive: true })
mkdirSync(join(state, 'work'), { recursive: true })
process.env.WISHEM_STATE_DIR = state
process.env.WISHEM_PROJECTS_DIR = join(state, 'projects')
const lib = await import('./drain-lib.mjs')

/** Makes `<proc>/<pid>/stat` with a name, a parent, and a start time. */
const addProc = (proc, pid, name, ppid, started) => {
  mkdirSync(join(proc, String(pid)), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? String(started) : '0'))
  writeFileSync(join(proc, String(pid), 'stat'), `${pid} (${name}) S ${ppid} ${rest.join(' ')} 0 0\n`)
}
const reset = () => rmSync(lib.LEAD_PIDS_FILE, { force: true })
const procDir = () => resolve(mkdtempSync(join('.superpowers', 'proc-')))
const pids = () => JSON.parse(readFileSync(lib.LEAD_PIDS_FILE, 'utf8'))

test('claudeProcess: a direct parent, and a parent through a shell', () => {
  const proc = procDir()
  addProc(proc, 100, 'claude', 1, 5000)
  addProc(proc, 200, 'bash', 100, 5100)
  assert.deepEqual(lib.claudeProcess(proc, 100), { pid: 100, started: '5000' })
  assert.deepEqual(lib.claudeProcess(proc, 200), { pid: 100, started: '5000' })
})

test('claudeProcess: null when no claude is in 10 steps, or the chain breaks', () => {
  const proc = procDir()
  for (let pid = 10; pid <= 30; pid++) addProc(proc, pid, 'sh', pid + 1, pid)
  addProc(proc, 31, 'claude', 1, 9)
  assert.equal(lib.claudeProcess(proc, 10), null)
  assert.deepEqual(lib.claudeProcess(proc, 22), { pid: 31, started: '9' })
  assert.equal(lib.claudeProcess(proc, 999), null)
})

test('claudeProcess: a name with spaces and a closing parenthesis does not break the fields', () => {
  const proc = procDir()
  addProc(proc, 50, 'claude', 1, 777)
  addProc(proc, 60, 'a b) c (d', 50, 888)
  assert.deepEqual(lib.claudeProcess(proc, 60), { pid: 50, started: '777' })
  addProc(proc, 70, 'x claude) y', 1, 1)
  assert.equal(lib.claudeProcess(proc, 70), null)
})

test('processMatches: same start, other start, missing process, no record', () => {
  const proc = procDir()
  addProc(proc, 100, 'claude', 1, 5000)
  assert.equal(lib.processMatches(proc, { pid: 100, started: '5000' }), true)
  assert.equal(lib.processMatches(proc, { pid: 100, started: '5001' }), false)
  assert.equal(lib.processMatches(proc, { pid: 101, started: '5000' }), false)
  assert.equal(lib.processMatches(proc, undefined), false)
})

test('recordLeadPid writes the record, and keeps the 20 newest sessions', () => {
  reset()
  const proc = procDir()
  addProc(proc, 100, 'claude', 1, 5000)
  for (let i = 0; i < 22; i++)
    lib.recordLeadPid(`S${i}`, { proc, start: 100, now: Date.parse('2026-12-12T10:00:00Z') + i * 1000 })
  const record = pids()
  assert.equal(Object.keys(record).length, 20)
  assert.equal(record.S0, undefined)
  assert.equal(record.S1, undefined)
  assert.deepEqual(record.S21, { pid: 100, started: '5000', at: '2026-12-12T10:00:21.000Z' })
  assert.deepEqual(lib.readLeadPids(), record)
})

test('recordLeadPid writes nothing when no claude process is found, and keeps the record of the drain session', () => {
  reset()
  const proc = procDir()
  addProc(proc, 100, 'sh', 1, 1)
  lib.recordLeadPid('NONE', { proc, start: 100 })
  assert.equal(lib.readLeadPids().NONE, undefined)
  addProc(proc, 300, 'claude', 1, 1)
  lib.recordLeadPid('D1', { proc, start: 300, now: 1_000 })
  lib.writeDrain({ session: 'D1', since: 'a', until: 'b', by: 'owner' })
  addProc(proc, 400, 'claude', 1, 2)
  lib.recordLeadPid('D1', { proc, start: 400, now: 2_000 })
  assert.equal(lib.readLeadPids().D1.pid, 300)
  lib.writeDrain(null)
})

test('readDrain and writeDrain: none, a round trip, and bad JSON throws', () => {
  lib.writeDrain(null)
  assert.equal(lib.readDrain(), null)
  const drain = { session: 'S', since: '2026-12-12T10:00:00Z', until: '2026-12-12T14:00:00Z', by: 'owner' }
  lib.writeDrain(drain)
  assert.deepEqual(lib.readDrain(), drain)
  writeFileSync(lib.DRAIN_FILE, '{bad')
  assert.throws(() => lib.readDrain())
  lib.writeDrain(null)
  assert.equal(existsSync(lib.DRAIN_FILE), false)
})

test('drainSession: the session when its record matches, else undefined', () => {
  reset()
  const proc = procDir()
  assert.equal(lib.drainSession({ proc }), undefined)
  addProc(proc, 100, 'claude', 1, 5000)
  lib.recordLeadPid('DS', { proc, start: 100 })
  lib.writeDrain({ session: 'DS', since: 'a', until: 'b', by: 'owner' })
  assert.equal(lib.drainSession({ proc }), 'DS')
  addProc(proc, 100, 'claude', 1, 5001)
  assert.equal(lib.drainSession({ proc }), undefined)
  lib.writeDrain(null)
})

test('endedSession: the session of the newest drain-done file while its record matches, else undefined', () => {
  reset()
  const done = join(state, 'control', 'drain-done')
  rmSync(done, { recursive: true, force: true })
  const proc = procDir()
  assert.equal(lib.endedSession({ proc }), undefined)
  addProc(proc, 100, 'claude', 1, 5000)
  lib.recordLeadPid('DS', { proc, start: 100 })
  mkdirSync(done, { recursive: true })
  writeFileSync(join(done, '2026-12-12T08:00:00Z.json'), JSON.stringify({ session: 'OLD' }))
  writeFileSync(join(done, '2026-12-12T10:00:00Z.json'), JSON.stringify({ session: 'DS' }))
  assert.equal(lib.endedSession({ proc }), 'DS')
  addProc(proc, 100, 'claude', 1, 5001)
  assert.equal(lib.endedSession({ proc }), undefined)
  writeFileSync(join(done, '2026-12-12T11:00:00Z.json'), '{bad')
  assert.equal(lib.endedSession({ proc }), undefined)
  rmSync(done, { recursive: true, force: true })
})

test('transcriptFile names the transcript of a session in the projects folder', () => {
  assert.equal(lib.transcriptFile('abc'), join(state, 'projects', '-workspace-opus', 'abc.jsonl'))
})
