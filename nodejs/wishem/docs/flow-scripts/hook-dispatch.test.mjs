import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fresh } from './control-fixture.mjs'
import { loadRules, scriptPath, selectRules } from './hook-dispatch.mjs'

const TABLE = join(import.meta.dirname, 'hook-rules.json')

const EDITS = 'Edit|Write|MultiEdit|NotebookEdit'
const ROWS = [
  ['resume', 'SessionStart', 'startup|clear|compact|resume', 'state:resume-hook.mjs', 10],
  ['no-subagent-compact', 'PreCompact', 'auto', 'state:no-subagent-compact.mjs', 10],
  ['dispatch', 'PreToolUse', 'Agent', 'flow:flow-hook.mjs', 10],
  ['control-write', 'PreToolUse', EDITS, 'flow:flow-hook.mjs', 10],
  ['bash-rules', 'PreToolUse', 'Bash', 'flow:bash-hook.mjs', 10],
  ['container-kill', 'PreToolUse', 'Bash', 'state:tools/container-kill-hook.mjs', 10],
  ['dispatched', 'PostToolUse', 'Agent', 'flow:flow-hook.mjs', 10],
  ['returned', 'SubagentStop', undefined, 'flow:subagent-stop-hook.mjs', 10],
  ['reap', 'SubagentStop', undefined, 'state:subagent-reap-hook.mjs', 10],
  ['slots', 'Stop', undefined, 'flow:lead-slot-hook.mjs', 10],
  ['clock', 'UserPromptSubmit', undefined, 'state:clock-hook.mjs', 5],
]

const tableFile = (text) => {
  const file = join(fresh(), 'rules.json')
  writeFileSync(file, text)
  return file
}

const row = (extra) => ({ id: 'a', event: 'PreToolUse', script: 'flow:a.mjs', timeout: 5, ...extra })

describe('loadRules', () => {
  it('reads the eleven rows of the table, in order', () => {
    const rows = loadRules(TABLE).map((r) => [r.id, r.event, r.match, r.script, r.timeout])
    assert.deepEqual(rows, ROWS)
  })

  it('accepts the limits of the timeout', () => {
    const table = [row({ timeout: 1 }), row({ id: 'b', timeout: 25 })]
    assert.deepEqual(loadRules(tableFile(JSON.stringify(table))), table)
  })

  it('throws for a table that is not an array', () => {
    assert.throws(() => loadRules(tableFile('{}')), /not an array/)
  })

  it('throws for a table that is not JSON', () => {
    assert.throws(() => loadRules(tableFile('[')), SyntaxError)
  })

  const faults = {
    'a row that is not an object': [null, /row 2: not an object/],
    'a missing id': [row({ id: undefined }), /row 2: missing id/],
    'a duplicate id': [row(), /row 2: duplicate id/],
    'a missing event': [row({ id: 'b', event: undefined }), /row 2: missing event/],
    'a script with no prefix': [row({ id: 'b', script: 'a.mjs' }), /row 2: script/],
    'a missing script': [row({ id: 'b', script: undefined }), /row 2: script/],
    'a match that does not compile': [row({ id: 'b', match: '(' }), /row 2: match/],
    'a match that is not a string': [row({ id: 'b', match: 5 }), /row 2: match/],
    'a match that compiles only with the anchors': [row({ id: 'b', match: 'a)|(b' }), /row 2: match/],
    'a match on an event with no key field': [row({ id: 'b', event: 'Stop', match: 'x' }), /row 2: match/],
    'a timeout of 0': [row({ id: 'b', timeout: 0 }), /row 2: timeout/],
    'a timeout of 26': [row({ id: 'b', timeout: 26 }), /row 2: timeout/],
    'a timeout that is not an integer': [row({ id: 'b', timeout: 1.5 }), /row 2: timeout/],
    'a timeout that is not a number': [row({ id: 'b', timeout: '5' }), /row 2: timeout/],
    'a missing timeout': [row({ id: 'b', timeout: undefined }), /row 2: timeout/],
  }
  for (const [name, [bad, message]] of Object.entries(faults)) {
    it(`throws with the row number for ${name}`, () => {
      const file = tableFile(JSON.stringify([row(), bad]))
      assert.throws(() => loadRules(file), message)
    })
  }
})

describe('selectRules', () => {
  const ids = (rules, input) => selectRules(rules, input).map((r) => r.id)
  const real = () => loadRules(TABLE)

  it('matches the full value of tool_name', () => {
    const rules = [row({ match: 'Bash' })]
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'Bash' }), ['a'])
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'BashOutput' }), [])
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'MyBash' }), [])
  })

  it('anchors each branch of the match', () => {
    const rules = [row({ match: 'Edit|Write' })]
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'Write' }), ['a'])
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'EditX' }), [])
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse', tool_name: 'XWrite' }), [])
  })

  it('gives the rows of the tool in table order', () => {
    const input = { hook_event_name: 'PreToolUse', tool_name: 'Bash' }
    assert.deepEqual(ids(real(), input), ['bash-rules', 'container-kill'])
  })

  it('gives each row with no match for its event', () => {
    assert.deepEqual(ids(real(), { hook_event_name: 'SubagentStop' }), ['returned', 'reap'])
  })

  it('gives no row of another event', () => {
    assert.deepEqual(ids(real(), { hook_event_name: 'PostToolUse', tool_name: 'Bash' }), [])
    assert.deepEqual(ids(real(), { hook_event_name: 'Notification' }), [])
  })

  it('matches SessionStart by source', () => {
    assert.deepEqual(ids(real(), { hook_event_name: 'SessionStart', source: 'compact' }), ['resume'])
    assert.deepEqual(ids(real(), { hook_event_name: 'SessionStart', source: 'other', trigger: 'startup' }), [])
  })

  it('matches PreCompact by trigger', () => {
    assert.deepEqual(ids(real(), { hook_event_name: 'PreCompact', trigger: 'auto' }), ['no-subagent-compact'])
    assert.deepEqual(ids(real(), { hook_event_name: 'PreCompact', trigger: 'manual', source: 'auto' }), [])
  })

  it('gives no row with a match when the input has no key field', () => {
    const rules = [row({ match: '.*' })]
    assert.deepEqual(ids(rules, { hook_event_name: 'PreToolUse' }), [])
  })
})

describe('scriptPath', () => {
  const dirs = { table: '/t/scripts', state: '/s/state' }

  it('joins a relative flow: path with the table folder', () => {
    assert.equal(scriptPath(row({ script: 'flow:a.mjs' }), dirs), '/t/scripts/a.mjs')
  })

  it('keeps an absolute flow: path', () => {
    assert.equal(scriptPath(row({ script: 'flow:/x/a.mjs' }), dirs), '/x/a.mjs')
  })

  it('joins a state: path with the state folder', () => {
    assert.equal(scriptPath(row({ script: 'state:tools/a.mjs' }), dirs), '/s/state/tools/a.mjs')
  })
})
