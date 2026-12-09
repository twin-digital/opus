// Usage: node --test subagent-stop-hook.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ENV, fresh, run } from './control-fixture.mjs'

const stop = (dir, input) =>
  run(dir, 'subagent-stop-hook.mjs', [], typeof input === 'string' ? input : JSON.stringify(input))
const bare = ({ t: _t, ...rest }) => rest
const events = (dir) =>
  readFileSync(join(dir, 'work', readdirSync(join(dir, 'work'))[0]), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))

test('a SubagentStop input writes a returned event with the agent id', () => {
  const dir = fresh()
  const result = stop(dir, { hook_event_name: 'SubagentStop', agent_id: 'aa70fd89', agent_type: 'general-purpose' })
  assert.equal(result.code, 0)
  assert.equal(result.out, '')
  const [event, ...rest] = events(dir)
  assert.deepEqual(rest, [])
  assert.deepEqual(bare(event), { ev: 'returned', agent: 'aa70fd89', by: 'subagent-stop-hook' })
})

test('an input with no agent id writes no event, logs the fault, and exits 0', () => {
  const dir = fresh()
  const result = stop(dir, { hook_event_name: 'SubagentStop' })
  assert.equal(result.code, 0)
  assert.ok(!existsSync(join(dir, 'work')))
  assert.match(readFileSync(join(dir, 'control/hook-errors.log'), 'utf8'), /subagent-stop-hook: .*no agent id/)
})

test('an input that is not JSON fails open', () => {
  const dir = fresh()
  const result = stop(dir, 'not json')
  assert.equal(result.code, 0)
  assert.match(readFileSync(join(dir, 'control/hook-errors.log'), 'utf8'), /subagent-stop-hook:/)
})

test('a failure of the event write fails open', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'work'), 'a file')
  assert.equal(stop(dir, { agent_id: 'aa70fd89' }).code, 0)
  assert.match(readFileSync(join(dir, 'control/hook-errors.log'), 'utf8'), /subagent-stop-hook:/)
})

test('the file control/hook-off stops it', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'control/hook-off'), '')
  stop(dir, { agent_id: 'aa70fd89' })
  assert.ok(!existsSync(join(dir, 'work')))
})

/** Starts the script as a process with `input` on stdin. Resolves with the exit code. Kills the process after 60 s. */
const start = (dir, script, input, children) =>
  new Promise((resolve, reject) => {
    const env = { ...process.env, ...ENV, WISHEM_STATE_DIR: dir, WISHEM_REPO_DIR: join(dir, 'no-repo') }
    const child = spawn(process.execPath, [join(import.meta.dirname, script)], {
      env,
      stdio: ['pipe', 'ignore', 'ignore'],
    })
    children.push(child)
    const timer = setTimeout(() => reject(new Error(`${script} timed out`)), 60_000)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
    child.stdin.end(JSON.stringify(input))
  })

test('the stop hook and the dispatch hook at one time lose no line and mix no line', async () => {
  const dir = fresh()
  // flow-hook-check.test.mjs tests the dispatch check of the hook.
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ gates: { hookCheck: false } }))
  const children = []
  const call = {
    subagent_type: 'implementer',
    description: '#1805 t',
    prompt: 'Role: implementer\nIssue: #1805\n',
    model: 'sonnet',
  }
  const jobs = Array.from({ length: 12 }, (_, n) => [
    start(dir, 'subagent-stop-hook.mjs', { agent_id: `a${n}` }, children),
    start(dir, 'flow-hook.mjs', { tool_name: 'Agent', tool_input: call }, children),
  ]).flat()
  try {
    assert.deepEqual(
      await Promise.all(jobs),
      jobs.map(() => 0),
    )
  } finally {
    for (const child of children) child.kill('SIGKILL')
  }
  const lines = events(dir)
  assert.equal(lines.filter((l) => l.ev === 'returned').length, 12)
  assert.equal(lines.filter((l) => l.ev === 'dispatched').length, 12)
})

test('a SubagentStop input with a tool_use_id writes it in the returned event', () => {
  const dir = fresh()
  stop(dir, { hook_event_name: 'SubagentStop', agent_id: 'aa70fd89', tool_use_id: 'toolu_01AB' })
  assert.deepEqual(bare(events(dir)[0]), {
    ev: 'returned',
    agent: 'aa70fd89',
    tool_use_id: 'toolu_01AB',
    by: 'subagent-stop-hook',
  })
})
