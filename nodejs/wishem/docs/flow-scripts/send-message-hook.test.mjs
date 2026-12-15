// Usage: node --test send-message-hook.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'
import { appendEvent } from './work-events.mjs'

const DAY_MS = 24 * 60 * 60 * 1000
const send = (dir, to) =>
  run(
    dir,
    'send-message-hook.mjs',
    [],
    JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'SendMessage', tool_input: { to, message: 'go on' } }),
  )
const returned = (dir, agent, now) => appendEvent(dir, { ev: 'returned', agent, by: 'subagent-stop-hook' }, now)
const allowed = (result) => {
  assert.equal(result.code, 0)
  assert.equal(result.out, '')
}
const denied = (result, agent) => {
  assert.equal(result.code, 0)
  assert.deepEqual(JSON.parse(result.out), {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `Agent ${agent} returned. Start a new agent with a short brief and its report file (flow/subagents.md)`,
    },
  })
}
const errors = (dir) => readFileSync(join(dir, 'control/hook-errors.log'), 'utf8')

test('a message to a returned agent is refused', () => {
  const dir = fresh()
  returned(dir, 'aa70fd89')
  denied(send(dir, 'aa70fd89'), 'aa70fd89')
})

test('a message to an agent that returned the day before is refused', () => {
  const dir = fresh()
  returned(dir, 'aa70fd89', new Date(Date.now() - DAY_MS))
  denied(send(dir, 'aa70fd89'), 'aa70fd89')
})

test('a message to a running agent passes', () => {
  const dir = fresh()
  appendEvent(dir, { ev: 'dispatched', agent: 'bb11', by: 'flow-hook' })
  returned(dir, 'aa70fd89')
  allowed(send(dir, 'bb11'))
  assert.ok(!existsSync(join(dir, 'control/hook-errors.log')))
})

test('a message with no event file passes', () => {
  const dir = fresh()
  allowed(send(dir, 'aa70fd89'))
  assert.ok(!existsSync(join(dir, 'control/hook-errors.log')))
})

test('the file control/hook-off makes the message pass', () => {
  const dir = fresh()
  returned(dir, 'aa70fd89')
  writeFileSync(join(dir, 'control/hook-off'), '')
  allowed(send(dir, 'aa70fd89'))
})

test('an input that is not JSON passes and logs the fault', () => {
  const dir = fresh()
  allowed(run(dir, 'send-message-hook.mjs', [], 'not json'))
  assert.match(errors(dir), /send-message-hook:/)
})

test('an event file that cannot be read passes and logs the fault', () => {
  const dir = fresh()
  mkdirSync(join(dir, 'work', `events-${new Date().toISOString().slice(0, 10)}.jsonl`), { recursive: true })
  allowed(send(dir, 'aa70fd89'))
  assert.match(errors(dir), /send-message-hook:/)
})
