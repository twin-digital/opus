// Usage: node --test lead-resume-extra.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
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
