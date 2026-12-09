// Usage: node --test due.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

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
