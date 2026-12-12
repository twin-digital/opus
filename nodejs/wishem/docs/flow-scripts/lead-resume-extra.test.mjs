// Usage: node --test lead-resume-extra.test.mjs
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ENV, fresh } from './control-fixture.mjs'

let first

test('the resume block of the lead holds the mail rule and at most 25 work lines', async () => {
  const dir = (first = fresh())
  Object.assign(process.env, ENV, { WISHEM_STATE_DIR: dir })
  const flagged = (number) => ({
    number,
    title: `Issue ${number}`,
    flags: ['STALE'],
    tasks: [],
    summary: null,
    lastMs: 1,
    pulls: [],
  })
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(
    join(dir, 'work', 'state.json'),
    JSON.stringify({ at: Date.now(), current: Array.from({ length: 30 }, (_, i) => flagged(i + 1)), leftovers: [] }),
  )
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  const lines = leadExtra().split('\n')
  assert.match(lines[0], /^--- CONTROL AND MAIL/)
  const at = lines.findIndex((line) => line.startsWith('Work state (node '))
  assert.ok(at > 0)
  assert.match(lines[at], /work-state\.mjs lines; derived, not a record that you write\):$/)
  const work = lines.slice(at + 1)
  assert.ok(work.length <= 25, `${work.length} lines`)
  assert.match(work[0], /^WORK \(0 min old\): 30 issues in work/)
  assert.equal(work[1], 'SLOTS: not built')
  assert.equal(work[2], 'Milestone order: none')
  assert.equal(work.filter((line) => line.startsWith('- STALE #')).length, 8)
  assert.match(work.join(' '), /#9 -! #10 -!/)
  assert.equal(work.at(-1), '- 5 more: node work-state.mjs lines --all --max 100')
})

test('the resume block of the lead gives a line when no snapshot exists', async () => {
  rmSync(join(first, 'work'), { recursive: true, force: true })
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  assert.match(leadExtra(), /\nWORK: no snapshot yet/)
})

const FLOW = 'nodejs/wishem/docs/flow-scripts'
const here = import.meta.dirname
const T = { timeout: 60000 }
const link = () => join(first, 'flow-main')

// A flow-main copy with the real flow-copies.mjs and its imports (optional).
const makeFlowMain = (withScript, script) => {
  rmSync(join(first, 'flow-main-fixture'), { recursive: true, force: true })
  const dir = join(first, 'flow-main-fixture', FLOW)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'land.mjs'), '// marker\n')
  if (withScript) {
    for (const name of ['flow-copies.mjs', 'copy-check.mjs', 'main-guard.mjs', 'state-dir.mjs']) {
      copyFileSync(join(here, name), join(dir, name))
    }
  }
  if (script) writeFileSync(join(dir, 'flow-copies.mjs'), script)
  rmSync(link(), { force: true })
  symlinkSync(join(first, 'flow-main-fixture'), link())
}

test('the block holds one FLOW SCRIPTS line after the mail line', T, async () => {
  makeFlowMain(true)
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  const lines = leadExtra().split('\n')
  const at = lines.findIndex((line) => line.startsWith('FLOW SCRIPTS:'))
  assert.equal(lines.filter((line) => line.startsWith('FLOW SCRIPTS:')).length, 1)
  assert.match(lines[at - 1], /^No mail waits for the lead\.$/)
  assert.match(
    lines[at],
    /run each flow script from .*flow-main-fixture\/nodejs\/wishem\/docs\/flow-scripts only \(flow-main /,
  )
  assert.match(lines[at], /0 other copies in the state folder: node .*flow-copies\.mjs$/)
  assert.ok(lines.some((line) => line.startsWith('Work state (node ')))
})

test('the block holds a fault line when there is no flow-main', T, async () => {
  rmSync(link(), { force: true })
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  const lines = leadExtra().split('\n')
  const at = lines.findIndex((line) => line.startsWith('(flow scripts: not read: '))
  assert.ok(at > 0)
  assert.equal(lines[at - 1], 'No mail waits for the lead.')
  assert.ok(lines.some((line) => line.startsWith('Work state (node ')))
  assert.ok(!lines.some((line) => line.startsWith('FLOW SCRIPTS:')))
  assert.match(lines[at], /^\(flow scripts: not read: Error.*: Cannot find module '.*flow-main.*flow-copies\.mjs'/)
})

test('the block holds a fault line when flow-main has no flow-copies.mjs', T, async () => {
  makeFlowMain(false)
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  const lines = leadExtra().split('\n')
  const at = lines.findIndex((line) => line.startsWith('(flow scripts: not read: '))
  assert.ok(at > 0)
  assert.equal(lines[at - 1], 'No mail waits for the lead.')
  assert.ok(lines.some((line) => line.startsWith('Work state (node ')))
  assert.match(lines[at], /^\(flow scripts: not read: Error.*: Cannot find module '.*flow-copies\.mjs'/)
})

const faultLine = async (script) => {
  makeFlowMain(false, script)
  const { leadExtra } = await import('./lead-resume-extra.mjs')
  const found = leadExtra()
    .split('\n')
    .filter((line) => line.startsWith('(flow scripts: not read: '))
  assert.equal(found.length, 1)
  return found[0]
}

test('the fault line names the message of a child that exits with a message', T, async () => {
  const line = await faultLine("console.error('flow-copies: no flow-main here'); process.exit(1)\n")
  assert.equal(line, '(flow scripts: not read: flow-copies: no flow-main here)')
})

test('the fault line names the exit code of a child that exits with no message', T, async () => {
  const line = await faultLine('process.exit(3)\n')
  assert.equal(line, '(flow scripts: not read: exit code 3 with no message)')
})

test('the fault cause names the time limit and the signal', async () => {
  const { faultCause } = await import('./lead-resume-extra.mjs')
  assert.equal(faultCause({ code: 'ETIMEDOUT', message: 'spawnSync node ETIMEDOUT' }), 'timed out after 15 s')
  assert.equal(faultCause({ killed: true, signal: 'SIGTERM', message: 'x' }), 'timed out after 15 s')
  assert.equal(faultCause({ message: 'spawn failed\nmore' }), 'spawn failed')
})
