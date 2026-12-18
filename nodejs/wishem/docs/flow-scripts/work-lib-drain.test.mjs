// Usage: node --test work-lib-drain.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { testFolder } from './test-folders.mjs'

const stateDir = resolve(testFolder('work-lib-drain-'))
process.env.WISHEM_STATE_DIR = stateDir
const { appendEvent } = await import('./work-events.mjs')
const { buildSnapshot } = await import('./work-lib.mjs')

const NOW = Date.parse('2026-12-09T12:00:00Z')
const control = join(stateDir, 'control')
const github = async () => ({ milestones: [], openIssues: [], closedIssues: [], pulls: [], merged: [] })
const liveLog = () => ({ found: true, session: 'S1', mtimeMs: 0, ended: false, unread: false })

const procWith = (dir, started) => {
  const proc = join(dir, 'proc')
  mkdirSync(join(proc, '100'), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? started : '0'))
  writeFileSync(join(proc, '100', 'stat'), `100 (claude) S 1 ${rest.join(' ')} 0 0\n`)
  return proc
}

/** Makes a state with the lead session S2, an old open claim of S1, and a drain file of S1. */
const setup = (name, procStarted) => {
  const dir = join(stateDir, name)
  const repoDir = join(dir, 'repo')
  mkdirSync(repoDir, { recursive: true })
  spawnSync('git', ['init', '-q', repoDir])
  spawnSync('git', [
    '-C',
    repoDir,
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'b',
  ])
  const at = new Date(NOW - 30 * 60_000)
  appendEvent(dir, { ev: 'dispatched', issue: 5, agent: 'L', parent: null, session: 'S2', by: 'flow-hook' }, at)
  appendEvent(dir, { ev: 'dispatched', issue: 7, agent: 'A1', role: 'implementer', session: 'S1', by: 'flow-hook' }, at)
  mkdirSync(control, { recursive: true })
  writeFileSync(join(control, 'drain.json'), JSON.stringify({ session: 'S1' }))
  writeFileSync(join(control, 'lead-pids.json'), JSON.stringify({ S1: { pid: 100, started: '5000', at: 'x' } }))
  process.env.WISHEM_PROC_DIR = procWith(dir, procStarted)
  return { dir: join(dir, 'work'), repoDir }
}

const eventText = (dir) => readFileSync(join(dir, 'events-2026-12-09.jsonl'), 'utf8')

test('buildSnapshot keeps an old claim of the drain session while the drain process lives', async () => {
  const { dir, repoDir } = setup('live', '5000')
  await buildSnapshot({ dir, repoDir, fetchGithub: github, now: NOW, facts: liveLog })
  assert.doesNotMatch(eventText(dir), /"ev":"returned","agent":"A1"/)
})

test('buildSnapshot releases the same claim as other session when the drain process is gone', async () => {
  const { dir, repoDir } = setup('gone', '1')
  await buildSnapshot({ dir, repoDir, fetchGithub: github, now: NOW, facts: liveLog })
  assert.match(eventText(dir), /"ev":"returned","agent":"A1","why":"other session","by":"reconcile"/)
})

test('buildSnapshot releases the same claim as other session when drain.json is absent', async () => {
  const { dir, repoDir } = setup('nofile', '5000')
  rmSync(join(control, 'drain.json'))
  await buildSnapshot({ dir, repoDir, fetchGithub: github, now: NOW, facts: liveLog })
  assert.match(eventText(dir), /"ev":"returned","agent":"A1","why":"other session","by":"reconcile"/)
})
