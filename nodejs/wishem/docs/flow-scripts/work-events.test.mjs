// Usage: node --test work-events.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  appendEvent,
  briefIssue,
  cachedMilestone,
  eventFile,
  eventLine,
  takeHandOff,
  textIssue,
  textPr,
  writeHandOff,
} from './work-events.mjs'

const dir = () => {
  mkdirSync('.superpowers', { recursive: true })
  return mkdtempSync(join('.superpowers', 'events-test-'))
}
const NOW = new Date('2026-12-09T17:40:03.456Z')

test('eventFile names the file by the UTC date', () => {
  assert.equal(eventFile('/s', new Date('2026-12-09T23:59:59Z')), '/s/work/events-2026-12-09.jsonl')
  assert.equal(eventFile('/s', new Date('2026-12-10T00:00:00Z')), '/s/work/events-2026-12-10.jsonl')
})

test('eventLine takes the time from the clock and keeps the fields in order', () => {
  const line = eventLine({ ev: 'dispatched', issue: 1556, by: 'flow-hook', role: 'implementer', pr: undefined }, NOW)
  assert.deepEqual(line, {
    t: '2026-12-09T17:40:03Z',
    ev: 'dispatched',
    issue: 1556,
    by: 'flow-hook',
    role: 'implementer',
  })
  assert.deepEqual(Object.keys(line), ['t', 'ev', 'issue', 'role', 'by'])
})

test('eventLine refuses a bad event', () => {
  assert.throws(() => eventLine({ by: 'x', issue: 1 }, NOW), /ev/)
  assert.throws(() => eventLine({ ev: 'dispatched', issue: 1 }, NOW), /by/)
  assert.throws(() => eventLine({ ev: 'dispatch-refused', by: 'x' }, NOW), /issue/)
  assert.throws(() => eventLine({ ev: 'dispatched', by: 'x', issue: 'abc' }, NOW), /issue/)
  assert.throws(() => eventLine({ ev: 'dispatched', by: 'x', issue: 1, color: 'red' }, NOW), /color/)
  assert.throws(() => eventLine({ ev: 'dispatched', by: 'x', issue: 1, t: 'now' }, NOW), /t/)
})

test('eventLine needs no issue for a returned event with an agent', () => {
  assert.deepEqual(eventLine({ ev: 'returned', agent: 'aa70fd89', by: 'subagent-stop-hook' }, NOW), {
    t: '2026-12-09T17:40:03Z',
    ev: 'returned',
    agent: 'aa70fd89',
    by: 'subagent-stop-hook',
  })
  assert.throws(() => eventLine({ ev: 'returned', by: 'x' }, NOW), /agent/)
  assert.equal(eventLine({ ev: 'returned', tool_use_id: 'tu1', by: 'reconcile' }, NOW).tool_use_id, 'tu1')
})

test('eventLine cuts a long text so that the line has at most 1 KB', () => {
  const line = eventLine({ ev: 'dispatch-refused', issue: 1, by: 'flow-hook', why: 'é'.repeat(3000) }, NOW)
  assert.ok(Buffer.byteLength(JSON.stringify(line)) <= 1000)
  assert.match(line.why, /^é+…$/)
})

test('appendEvent adds one line to the file of the day, and makes the folder', () => {
  const state = dir()
  appendEvent(state, { ev: 'dispatched', issue: 7, by: 'flow-hook' }, NOW)
  appendEvent(state, { ev: 'returned', agent: 'a1', by: 'subagent-stop-hook' }, NOW)
  const text = readFileSync(join(state, 'work/events-2026-12-09.jsonl'), 'utf8')
  assert.equal(text.endsWith('\n'), true)
  assert.deepEqual(
    text
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l).ev),
    ['dispatched', 'returned'],
  )
})

test('a new UTC day starts a new file', () => {
  const state = dir()
  appendEvent(state, { ev: 'dispatched', issue: 7, by: 'x' }, new Date('2026-12-09T23:59:59Z'))
  appendEvent(state, { ev: 'dispatched', issue: 7, by: 'x' }, new Date('2026-12-10T00:00:01Z'))
  assert.deepEqual(readdirSync(join(state, 'work')).sort(), ['events-2026-12-09.jsonl', 'events-2026-12-10.jsonl'])
})

test('briefIssue reads the line `Issue: #<n>`', () => {
  assert.equal(briefIssue('Role: implementer\nIssue: #1805\nText'), 1805)
  assert.equal(briefIssue('Role: fixer\n  Issue:  #12  \n'), 12)
  assert.equal(briefIssue('Role: fixer\nSee Issue: #12\n'), undefined)
  assert.equal(briefIssue('Role: fixer\nIssue: 12\n'), undefined)
  assert.equal(briefIssue('Role: fixer\n'), undefined)
})

test('writers in several processes at one time lose no line and mix no line', async () => {
  const state = dir()
  const writers = 8
  const each = 150
  const code = `import { appendEvent } from ${JSON.stringify(new URL('./work-events.mjs', import.meta.url).href)}
for (let i = 0; i < ${each}; i++) appendEvent(${JSON.stringify(state)}, { ev: 'dispatched', issue: Number(process.argv[1]), by: 'w' + process.argv[1], why: 'x'.repeat(600) + i })`
  const children = []
  try {
    await Promise.all(
      Array.from({ length: writers }, (_, n) => {
        const child = spawn(process.execPath, ['--input-type=module', '-e', code, String(n + 1)], { stdio: 'inherit' })
        children.push(child)
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`writer ${n} timed out`)), 60_000)
          child.on('exit', (status) => {
            clearTimeout(timer)
            status === 0 ? resolve() : reject(new Error(`writer ${n} exit ${status}`))
          })
        })
      }),
    )
  } finally {
    for (const child of children) child.kill('SIGKILL')
  }
  const lines = readFileSync(eventFile(state), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  assert.equal(lines.length, writers * each)
  for (let n = 1; n <= writers; n++) assert.equal(lines.filter((l) => l.issue === n).length, each)
})

test('eventLine keeps tool_use_id after agent, and refuses a line that stays longer than 1 KB', () => {
  const line = eventLine({ ev: 'dispatched', issue: 1, tool_use_id: 'toolu_1', agent: 'a1', by: 'flow-hook' }, NOW)
  assert.deepEqual(Object.keys(line), ['t', 'ev', 'issue', 'agent', 'tool_use_id', 'by'])
  assert.throws(() => eventLine({ ev: 'dispatched', issue: 1, by: 'flow-hook', role: 'r'.repeat(1200) }, NOW), /1 KB/)
})

const withState = (body) => {
  const state = mkdtempSync(join(tmpdir(), 'hand-off-test-'))
  try {
    body(state)
  } finally {
    rmSync(state, { recursive: true, force: true })
  }
}
const HAND = { issue: 51, role: 'implementer', next: 'a1 | run' }

test('takeHandOff gives the next text one time and deletes the file', () =>
  withState((state) => {
    writeHandOff(state, HAND, NOW)
    assert.equal(takeHandOff(state, 51, 'implementer', new Date(NOW.getTime() + 60_000)), 'a1 | run')
    assert.ok(!existsSync(join(state, 'work/next/51-implementer.json')))
    assert.equal(takeHandOff(state, 51, 'implementer', NOW), undefined)
  }))
test('takeHandOff ignores a file that is older than 15 minutes', () =>
  withState((state) => {
    writeHandOff(state, HAND, NOW)
    assert.equal(takeHandOff(state, 51, 'implementer', new Date(NOW.getTime() + 15 * 60_000 + 1)), undefined)
    writeHandOff(state, HAND, NOW)
    assert.equal(takeHandOff(state, 51, 'implementer', new Date(NOW.getTime() + 15 * 60_000)), 'a1 | run')
  }))
test('takeHandOff gives nothing for another role or issue, and keeps their file', () =>
  withState((state) => {
    writeHandOff(state, HAND, NOW)
    assert.equal(takeHandOff(state, 51, 'fixer', NOW), undefined)
    assert.equal(takeHandOff(state, 52, 'implementer', NOW), undefined)
    assert.ok(existsSync(join(state, 'work/next/51-implementer.json')))
  }))
test('takeHandOff throws for a file that is not valid JSON', () =>
  withState((state) => {
    mkdirSync(join(state, 'work/next'), { recursive: true })
    writeFileSync(join(state, 'work/next/51-implementer.json'), '{')
    assert.throws(() => takeHandOff(state, 51, 'implementer', NOW))
  }))

test('eventLine keeps the slot record fields in order, and parent can be null', () => {
  const line = eventLine(
    {
      ev: 'dispatched',
      by: 'flow-hook',
      session: '96f18be3',
      parent: null,
      agent: 'a31ebe72',
      slot: 'implementation',
      milestone: 30,
      issue: 1775,
      role: 'implementer',
    },
    NOW,
  )
  assert.deepEqual(Object.keys(line), [
    't',
    'ev',
    'issue',
    'milestone',
    'slot',
    'agent',
    'parent',
    'session',
    'role',
    'by',
  ])
  assert.equal(line.parent, null)
})
test('eventLine refuses a wrong slot, milestone, parent, or session', () => {
  const base = { ev: 'dispatched', by: 'flow-hook', issue: 1 }
  assert.throws(() => eventLine({ ...base, slot: 'big' }, NOW), /slot/)
  assert.throws(() => eventLine({ ...base, milestone: 0 }, NOW), /milestone/)
  assert.throws(() => eventLine({ ...base, parent: 5 }, NOW), /parent/)
  assert.throws(() => eventLine({ ...base, session: '' }, NOW), /session/)
})
test('a dispatched event needs no issue, and a dispatch-refused event needs one', () => {
  assert.equal(eventLine({ ev: 'dispatched', by: 'flow-hook', slot: 'none' }, NOW).slot, 'none')
  assert.throws(() => eventLine({ ev: 'dispatch-refused', by: 'flow-hook' }, NOW), /issue/)
})

test('textIssue and textPr: a PR number is not the issue', () => {
  assert.deepEqual([textIssue('PR #1826'), textPr('PR #1826')], [undefined, 1826])
  assert.deepEqual([textIssue('PR #1826 for #1805'), textPr('PR #1826 for #1805')], [1805, 1826])
  assert.deepEqual([textIssue('#1805 fix of PR 1826'), textPr('#1805 fix of PR 1826')], [1805, 1826])
  assert.deepEqual([textIssue('pull request #1826'), textPr('pull request #1826')], [undefined, 1826])
  assert.deepEqual([textIssue('PRs #1826'), textPr('PRs #1826')], [undefined, 1826])
  assert.deepEqual([textIssue('PR: #1826'), textPr('PR: 1826')], [undefined, 1826])
})

test('cachedMilestone: a github.json with a field that is not an array does not throw', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wishem-cache-'))
  try {
    mkdirSync(join(dir, 'work'))
    writeFileSync(
      join(dir, 'work/github.json'),
      JSON.stringify({ data: { openIssues: { a: 1 }, closedIssues: 5, milestones: 'x' } }),
    )
    assert.equal(cachedMilestone(dir, 1805, true), undefined)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
