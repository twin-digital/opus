// Usage: node --test due.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ENV, fresh, run } from './control-fixture.mjs'

const due = (dir, ...args) => run(dir, 'due.mjs', args)
const item = (dir, id, when, on, body) =>
  writeFileSync(join(dir, `control/due/${id}.md`), `---\nid: ${id}\n${when}\non: ${on}\n---\n${body}\n`)

test('an item is due until it is done, and the hook line shows one time in 30 minutes', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h', true, 'Measure the pace.')
  item(dir, 'off', 'every: 1h', false, 'Nothing.')
  item(dir, 'later', 'at: 2999-01-01T00:00Z', true, 'Much later.')
  assert.match(due(dir, 'lines', '--mark').out, /^DUE pace \(never done\): .*pace\.md$/)
  assert.equal(due(dir, 'lines', '--mark').out, '')
  assert.match(due(dir, 'lines').out, /^DUE pace/)
  assert.equal(due(dir, 'done', 'pace', '--by', 'lead').out, 'pace done')
  assert.equal(due(dir, 'lines').out, '')
  assert.equal(due(dir, 'done', 'nothing').code, 1)
  assert.match(due(dir, 'list').out, /ok {2}later: at 2999[\s\S]*off off: every 1h[\s\S]*ok {2}pace: every 4h/)
})

test('an item with a time is due one time', () => {
  const dir = fresh()
  item(dir, 'week', 'at: 2020-01-01T00:00Z', true, 'The week ends.')
  assert.match(due(dir, 'lines').out, /^DUE week/)
  due(dir, 'done', 'week')
  assert.equal(due(dir, 'lines').out, '')
})

test('a done item with a time moves to due/done/; an item with every stays', () => {
  const dir = fresh()
  item(dir, 'week', 'at: 2020-01-01T00:00Z', true, 'The week ends.')
  item(dir, 'pace', 'every: 4h', true, 'Measure the pace.')
  due(dir, 'done', 'week')
  due(dir, 'done', 'pace')
  assert.equal(existsSync(join(dir, 'control/due/week.md')), false)
  assert.match(readFileSync(join(dir, 'control/due/done/week.md'), 'utf8'), /The week ends\./)
  assert.equal(existsSync(join(dir, 'control/due/pace.md')), true)
  assert.doesNotMatch(due(dir, 'list').out, /week/)
  assert.match(readFileSync(join(dir, 'control/due-log.jsonl'), 'utf8'), /"id":"week","event":"done"/)
})

test('a later done item with the same id does not overwrite the older file in due/done/', () => {
  const dir = fresh()
  item(dir, 'week', 'at: 2020-01-01T00:00Z', true, 'First.')
  due(dir, 'done', 'week')
  item(dir, 'week', 'at: 2020-02-01T00:00Z', true, 'Second.')
  due(dir, 'done', 'week')
  assert.match(readFileSync(join(dir, 'control/due/done/week.md'), 'utf8'), /First\./)
  const names = readdirSync(join(dir, 'control/due/done')).filter((name) => name !== 'week.md')
  assert.equal(names.length, 1)
  assert.match(readFileSync(join(dir, 'control/due/done', names[0]), 'utf8'), /Second\./)
})

test('each stamp is one JSON line with the id, the event, the time, and the writer', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h', true, 'Measure the pace.')
  due(dir, 'lines', '--mark')
  due(dir, 'done', 'pace', '--by', 'concierge')
  const events = readFileSync(join(dir, 'control/due-log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.deepEqual(
    events.map(({ id, event, by }) => [id, event, by]),
    [
      ['pace', 'shown', 'hook'],
      ['pace', 'done', 'concierge'],
    ],
  )
  for (const event of events) assert.match(event.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
})

test('a call with no command prints the usage', () => {
  const result = due(fresh())
  assert.equal(result.code, 1)
  assert.match(result.err, /^usage: node due\.mjs/)
})

const lib = (dir, code) =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import * as l from ${JSON.stringify(join(import.meta.dirname, 'control-lib.mjs'))}; ${code}`,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, ...ENV, WISHEM_STATE_DIR: dir },
      timeout: 10000,
    },
  )
const events = (dir) =>
  readFileSync(join(dir, 'control/due-log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
const SINCE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/

test('saveDue gives a new item since and keeps the since of a changed item', () => {
  const dir = fresh()
  const save = (every) => lib(dir, `l.saveDue({ id: 'sync', every: '${every}', on: 'true' }, 'Sync.')`)
  assert.equal(save('4h').status, 0)
  const file = join(dir, 'control/due/sync.md')
  const since = /^since: (.+)$/m.exec(readFileSync(file, 'utf8'))?.[1]
  assert.match(since, SINCE)
  writeFileSync(file, readFileSync(file, 'utf8').replace(since, '2020-01-01T00:00:00Z'))
  assert.equal(save('8h').status, 0)
  const text = readFileSync(file, 'utf8')
  assert.match(text, /^since: 2020-01-01T00:00:00Z$/m)
  assert.match(text, /^every: 8h$/m)
})

test('done and lines --mark write since in each event', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h\nsince: 2026-01-01T00:00:00Z', true, 'Measure.')
  due(dir, 'lines', '--mark')
  due(dir, 'done', 'pace')
  assert.deepEqual(
    events(dir).map((e) => e.since),
    ['2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'],
  )
})

test('an event with since counts only for the item with the same since', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h\nsince: 2026-02-01T00:00:00Z', true, 'Measure.')
  writeFileSync(
    join(dir, 'control/due-log.jsonl'),
    `${JSON.stringify({ id: 'pace', event: 'done', at: new Date().toISOString(), by: 'x', since: '2026-01-01T00:00:00Z' })}\n`,
  )
  assert.match(due(dir, 'lines').out, /^DUE pace \(never done\)/)
  due(dir, 'done', 'pace')
  assert.equal(due(dir, 'lines').out, '')
})

test('an event with no since counts only when it is not older than the item', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h\nsince: 2026-02-01T00:00:00Z', true, 'Measure.')
  const log = (at) =>
    writeFileSync(join(dir, 'control/due-log.jsonl'), `${JSON.stringify({ id: 'pace', event: 'done', at, by: 'x' })}\n`)
  log(new Date().toISOString().replace(/\.\d+Z$/, 'Z'))
  assert.equal(due(dir, 'lines').out, '')
  log('2026-01-15T00:00:00Z')
  assert.match(due(dir, 'lines').out, /^DUE pace \(never done\)/)
})

test('an item with no since takes the birth time of its file, so an older event with no since does not count', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h', true, 'Measure.')
  writeFileSync(
    join(dir, 'control/due-log.jsonl'),
    `${JSON.stringify({ id: 'pace', event: 'done', at: '2020-01-01T00:00:00Z', by: 'x' })}\n`,
  )
  assert.match(due(dir, 'lines').out, /^DUE pace \(never done\)/)
})

test('a bad since is a check fault', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 4h\nsince: yesterday', true, 'Measure.')
  const result = run(dir, 'control.mjs', ['check'])
  assert.notEqual(result.code, 0)
  assert.match(result.out + result.err, /since is not a time/)
})

test('saveDue keeps an input since', () => {
  const dir = fresh()
  assert.equal(
    lib(dir, `l.saveDue({ id: 'sync', every: '4h', on: 'true', since: '2025-05-05T00:00:00Z' }, 'Sync.')`).status,
    0,
  )
  assert.match(readFileSync(join(dir, 'control/due/sync.md'), 'utf8'), /^since: 2025-05-05T00:00:00Z$/m)
})

test('an event with no since is for an item by its since, not by the birth of its file', () => {
  const dir = fresh()
  item(dir, 'pace', 'every: 999d\nsince: 2026-02-01T00:00:00Z', true, 'Measure.')
  writeFileSync(
    join(dir, 'control/due-log.jsonl'),
    `${JSON.stringify({ id: 'pace', event: 'done', at: '2026-03-01T00:00:00Z', by: 'x' })}\n`,
  )
  assert.equal(due(dir, 'lines').out, '')
})

test('a change of an item with no since keeps its done stamp', () => {
  const dir = fresh()
  item(dir, 'sync', 'every: 8h', true, 'Sync.')
  due(dir, 'done', 'sync')
  assert.equal(due(dir, 'lines').out, '')
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100) // the next second
  assert.equal(lib(dir, `l.saveDue({ id: 'sync', every: '6h', on: 'true' }, 'Sync.')`).status, 0)
  assert.equal(due(dir, 'lines').out, '')
})

test('done board-sync needs the step-2 result and records it', () => {
  const dir = fresh()
  item(dir, 'board-sync', 'every: 4h', true, 'Sync the board.')
  item(dir, 'pace', 'every: 4h', true, 'Measure the pace.')
  const missing = due(dir, 'done', 'board-sync')
  assert.equal(missing.code, 1)
  assert.match(missing.err, /board-sync needs the step-2 result: --step2 <text>/)
  assert.equal(due(dir, 'done', 'board-sync', '--step2', '  ').code, 1)
  assert.equal(due(dir, 'done', 'board-sync', '--step2', '--by', 'lead').code, 1)
  assert.match(due(dir, 'lines').out, /^DUE board-sync/m)
  assert.equal(due(dir, 'done', 'pace').code, 0)
  assert.equal(due(dir, 'done', 'board-sync', '--step2', 'no stale item', '--by', 'lead').out, 'board-sync done')
  const events = readFileSync(join(dir, 'control/due-log.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(events.find((event) => event.id === 'board-sync').step2, 'no stale item')
})

test('start records one stamp with the since of the item; an unknown id exits 1', () => {
  const dir = fresh()
  writeFileSync(
    join(dir, 'control/due/retro.md'),
    '---\nid: retro\nevery: 8h\non: true\nsince: 2026-01-01T00:00Z\n---\nDo it.\n',
  )
  assert.equal(due(dir, 'start', 'nothing').code, 1)
  assert.equal(due(dir, 'start', 'retro', '--by', 'lead').out, 'retro started')
  const stamps = readFileSync(join(dir, 'control/due-log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(stamps.length, 1)
  assert.deepEqual(
    [stamps[0].id, stamps[0].event, stamps[0].by, stamps[0].since],
    ['retro', 'start', 'lead', '2026-01-01T00:00Z'],
  )
  assert.match(due(dir, 'lines').out, /^DUE retro/)
})

test('sweepBugLines shows each open UI sweep bug as the first work', async () => {
  const { sweepBugLines } = await import('./due.mjs')
  const calls = []
  const lines = sweepBugLines((args) => {
    calls.push(args.join(' '))
    return '2500\tUI sweep fails on main at abc1234\n'
  })
  assert.equal(lines.length, 1)
  assert.match(lines[0], /^FIRST WORK.*#2500 UI sweep fails on main at abc1234.*fixer/)
  assert.match(calls[0], /state=open.*labels=app:wishem/)
})

test('sweepBugLines gives no line with no bug, and names a failed read', async () => {
  const { sweepBugLines } = await import('./due.mjs')
  assert.deepEqual(
    sweepBugLines(() => ''),
    [],
  )
  const failed = sweepBugLines(() => {
    throw new Error('gh: no credentials')
  })
  assert.match(failed[0], /^unknown: the read of the UI sweep bugs failed \(gh: no credentials\)/)
})
