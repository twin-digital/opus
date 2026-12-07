// Usage: node --test token-log.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, 'token-log.mjs')
const call = (id) =>
  JSON.stringify({
    type: 'assistant',
    timestamp: '2026-11-30T10:00:00Z',
    message: { id, model: 'claude-sonnet-5-5', usage: { input_tokens: 10, output_tokens: 20 } },
  })

const home = () => {
  mkdirSync('.superpowers', { recursive: true })
  const root = mkdtempSync(join(process.cwd(), '.superpowers', 'token-test-'))
  const sub = join(root, '.claude', 'projects', 'proj', 'session-1', 'subagents')
  mkdirSync(sub, { recursive: true })
  writeFileSync(join(root, '.claude', 'projects', 'proj', 'session-1.jsonl'), `${call('m0')}\n`)
  writeFileSync(join(sub, 'agent-aaa.jsonl'), `${call('m1')}\n`)
  writeFileSync(join(sub, 'agent-aaa.meta.json'), JSON.stringify({ description: '#9 sublead', spawnDepth: 1 }))
  writeFileSync(join(sub, 'agent-bbb.jsonl'), `${call('m2')}\n`)
  writeFileSync(
    join(sub, 'agent-bbb.meta.json'),
    JSON.stringify({ description: '#9 T1 implementer', parentAgentId: 'aaa', spawnDepth: 2 }),
  )
  return root
}
const run = (...args) => {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, HOME: home() },
  })
  return { status: result.status, out: result.stdout, lines: result.stdout.split('\n').filter(Boolean) }
}

test('by agent keeps the present columns and ends with the parent column', () => {
  const { status, lines } = run('--by', 'agent')
  assert.equal(status, 0)
  assert.equal(lines[1], 'calls\tinput\tcache_write\tcache_read\toutput\tweighted\tkey\tparent')
})
test('a nested agent shows its parent', () => {
  const row = run('--by', 'agent').lines.find((l) => l.includes('bbb'))
  assert.match(row, /\taaa$/)
})
test('a first level agent and the lead agent show no parent', () => {
  const { lines } = run('--by', 'agent')
  assert.match(lines.find((l) => l.includes(' aaa ')) ?? '', /\t-$/)
  assert.match(lines.find((l) => l.includes('lead agent')) ?? '', /\t-$/)
})
test('the description of a nested agent comes from its meta file', () =>
  assert.ok(run('--by', 'agent').lines.some((l) => l.includes('bbb #9 T1 implementer'))))
test('other groupings keep their columns', () =>
  assert.equal(run('--by', 'model').lines[1], 'calls\tinput\tcache_write\tcache_read\toutput\tweighted\tkey'))
test('json rows give the time of the first call and of the last call', () => {
  const row = JSON.parse(run('--by', 'agent', '--json').out).rows.find((r) => r.key.includes('bbb'))
  assert.equal(row.first, '2026-11-30T10:00:00.000Z')
  assert.equal(row.last, '2026-11-30T10:00:00.000Z')
})
test('json rows of by agent have a parent field', () => {
  const rows = JSON.parse(run('--by', 'agent', '--json').out).rows
  assert.equal(rows.find((r) => r.key.includes('bbb')).parent, 'aaa')
})
