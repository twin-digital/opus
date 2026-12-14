import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fresh } from './control-fixture.mjs'
import { classify, loadRules, mergeResults, scriptPath, selectRules } from './hook-dispatch.mjs'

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

const result = (extra) => ({
  rule: row({ timeout: 7 }),
  code: 0,
  signal: null,
  stdout: '',
  stderr: '',
  timedOut: false,
  ...extra,
})

describe('classify', () => {
  const kind = (extra) => classify(result(extra)).kind
  const message = (extra) => {
    const item = classify(result(extra))
    assert.equal(item.kind, 'fault')
    return item.message
  }

  it('gives none for exit 0 with no output, also with standard error', () => {
    assert.equal(kind({}), 'none')
    assert.equal(kind({ stdout: ' \n\t\n', stderr: 'note' }), 'none')
  })

  it('gives json with the parsed object', () => {
    const input = result({ stdout: '\n {"decision":"block"}\n' })
    assert.deepEqual(classify(input), { kind: 'json', result: input, value: { decision: 'block' } })
  })

  it('gives text for other output', () => {
    const input = result({ stdout: 'UTC now: {x}\n' })
    assert.deepEqual(classify(input), { kind: 'text', result: input })
    assert.equal(kind({ stdout: '[1]' }), 'text')
  })

  it('gives block for exit 2, with any standard output', () => {
    const input = result({ code: 2, stdout: '{', stderr: 'no' })
    assert.deepEqual(classify(input), { kind: 'block', result: input })
  })

  it('gives a fault for another exit code, with the first line of standard error', () => {
    assert.equal(message({ code: 1, stderr: 'TypeError: x\n    at a\n' }), 'exit 1: TypeError: x')
    assert.equal(message({ code: 3, stdout: '{"decision":"block"}' }), 'exit 3')
    assert.equal(message({ code: 1, stderr: '\nlater' }), 'exit 1')
  })

  it('gives the error line of a thrown error', () => {
    const stderr = [
      'file:///x/container-kill-hook.mjs:1',
      'throw new TypeError("x is not a function")',
      '^',
      '',
      'TypeError: x is not a function',
      '    at file:///x/container-kill-hook.mjs:1:7',
      '',
      'Node.js v26.13.1',
      '',
    ].join('\n')
    assert.equal(message({ code: 1, stderr }), 'exit 1: TypeError: x is not a function')
  })

  it('gives the first line when no line is an error line', () => {
    assert.equal(message({ code: 1, stderr: 'boom\nmore' }), 'exit 1: boom')
  })

  it('gives a fault for a signal', () => {
    assert.equal(message({ code: null, signal: 'SIGKILL' }), 'signal SIGKILL')
  })

  it('gives a fault for a timeout, also with a signal or exit 0', () => {
    assert.equal(message({ code: null, signal: 'SIGKILL', timedOut: true }), 'timeout 7 s')
    assert.equal(message({ timedOut: true, stderr: 'slow' }), 'timeout 7 s: slow')
  })

  it('gives a fault for a spawn error', () => {
    assert.equal(message({ code: null, error: new Error('spawn ENOENT') }), 'spawn spawn ENOENT')
  })

  it('gives a fault for bad JSON', () => {
    assert.equal(message({ stdout: '{"a":' }), 'bad JSON')
    assert.equal(message({ stdout: '{} more', stderr: 'why\nmore' }), 'bad JSON: why')
  })

  it('limits the message to 200 characters', () => {
    const text = message({ code: 1, stderr: 'x'.repeat(500) })
    assert.equal(text, `exit 1: ${'x'.repeat(192)}`)
  })
})

describe('mergeResults', () => {
  const none = () => classify(result({}))
  const text = (stdout) => classify(result({ stdout }))
  const json = (value) => classify(result({ stdout: JSON.stringify(value) }))
  const block = (stderr) => classify(result({ code: 2, stderr }))
  const tool = (permissionDecision, extra) => ({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, ...extra },
  })
  const merged = (event, items) => {
    const output = mergeResults(event, items)
    assert.equal(output.code, 0)
    assert.equal(output.stderr, '')
    return JSON.parse(output.stdout)
  }
  const EMPTY = { stdout: '', stderr: '', code: 0 }

  it('gives no output for no results and for only none results', () => {
    assert.deepEqual(mergeResults('PreToolUse', []), EMPTY)
    assert.deepEqual(mergeResults('PreToolUse', [none(), classify(result({ stderr: 'note' }))]), EMPTY)
  })

  it('passes one JSON output with no change', () => {
    const stdout = '  { "decision" : "block",  "reason": "r  " }\n\n'
    const items = [none(), classify(result({ stdout, stderr: 'warn\n' })), none()]
    assert.deepEqual(mergeResults('Stop', items), { stdout, stderr: 'warn\n', code: 0 })
  })

  it('passes one text output with no change, also for another event', () => {
    const items = [text('UTC now: test\n'), none()]
    assert.deepEqual(mergeResults('Stop', items), { stdout: 'UTC now: test\n', stderr: '', code: 0 })
  })

  it('passes one block with no change and exit 2', () => {
    const items = [none(), classify(result({ code: 2, stdout: 'out\n', stderr: 'no  \n' }))]
    assert.deepEqual(mergeResults('PreCompact', items), { stdout: 'out\n', stderr: 'no  \n', code: 2 })
  })

  it('gives the reasons of a block and of the JSON refusals on standard error', () => {
    const items = [
      json(tool('deny', { permissionDecisionReason: 'deny one\n' })),
      block('block one\n'),
      json({ decision: 'block', reason: 'stop one' }),
      json(tool('allow', { permissionDecisionReason: 'allow one', additionalContext: 'context' })),
      text('a text'),
      block('block two'),
    ]
    assert.deepEqual(mergeResults('PreToolUse', items), {
      stdout: '',
      stderr: 'block one\nblock two\ndeny one\nstop one',
      code: 2,
    })
  })

  it('gives the deny over the allow, with the context of the allow', () => {
    const items = [
      json(tool('allow', { permissionDecisionReason: 'fine', additionalContext: 'context\n' })),
      json(tool('deny', { permissionDecisionReason: 'no\n' })),
    ]
    assert.deepEqual(
      merged('PreToolUse', items),
      tool('deny', { permissionDecisionReason: 'no', additionalContext: 'context' }),
    )
  })

  it('gives no reason of a weaker decision', () => {
    const items = [json(tool('allow', { permissionDecisionReason: 'fine' })), json(tool('deny'))]
    assert.deepEqual(merged('PreToolUse', items), tool('deny'))
  })

  it('gives the ask over the allow, and joins the reasons of the winner', () => {
    const items = [
      json(tool('ask', { permissionDecisionReason: 'first' })),
      json(tool('allow', { permissionDecisionReason: 'fine' })),
      json(tool('ask', { permissionDecisionReason: 'second' })),
    ]
    assert.deepEqual(merged('PreToolUse', items), tool('ask', { permissionDecisionReason: 'first\nsecond' }))
  })

  it('joins two block decisions and adds no hookSpecificOutput', () => {
    const items = [json({ decision: 'block', reason: 'one\n' }), json({ decision: 'block', reason: 'two' })]
    assert.deepEqual(merged('Stop', items), { decision: 'block', reason: 'one\ntwo' })
  })

  it('gives continue false with the first stopReason', () => {
    const items = [
      json({ continue: true }),
      json({ continue: false, stopReason: 'first' }),
      json({ continue: false, stopReason: 'second' }),
    ]
    assert.deepEqual(merged('Stop', items), { continue: false, stopReason: 'first' })
  })

  it('joins each systemMessage and keeps the first value of another key', () => {
    const items = [
      json({ systemMessage: 'one\n', other: 1, hookSpecificOutput: { updatedInput: { a: 1 } } }),
      json({ systemMessage: 'two', other: 2, more: 3, hookSpecificOutput: { updatedInput: { a: 2 } } }),
    ]
    assert.deepEqual(merged('PreToolUse', items), {
      systemMessage: 'one\ntwo',
      other: 1,
      more: 3,
      hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: { a: 1 } },
    })
  })

  it('gives suppressOutput true only when each result that has it has true', () => {
    const on = json({ suppressOutput: true })
    assert.deepEqual(merged('Stop', [on, json({})]), { suppressOutput: true })
    assert.deepEqual(merged('Stop', [on, json({ suppressOutput: false })]), { suppressOutput: false })
  })

  for (const event of ['SessionStart', 'UserPromptSubmit']) {
    it(`puts each text at the end of additionalContext for ${event}`, () => {
      const items = [
        text('clock one\n'),
        json({ hookSpecificOutput: { hookEventName: event, additionalContext: 'resume' } }),
        text('clock two'),
      ]
      assert.deepEqual(merged(event, items), {
        hookSpecificOutput: { hookEventName: event, additionalContext: 'resume\nclock one\nclock two' },
      })
    })
  }

  it('makes hookSpecificOutput for a text when no JSON result has one', () => {
    assert.deepEqual(merged('SessionStart', [json({ systemMessage: 'm' }), text('t')]), {
      systemMessage: 'm',
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 't' },
    })
  })

  it('drops a text next to JSON for Stop', () => {
    const items = [text('clock'), json({ decision: 'block', reason: 'r' })]
    assert.deepEqual(merged('Stop', items), { decision: 'block', reason: 'r' })
  })

  it('joins two texts', () => {
    const items = [text('one\n\n'), none(), text('two\n')]
    assert.deepEqual(mergeResults('Stop', items), { stdout: 'one\ntwo', stderr: '', code: 0 })
  })
})
