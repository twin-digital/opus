import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { ENV, fresh } from './control-fixture.mjs'
import { classify, loadRules, mergeResults, scriptPath, selectRules } from './hook-dispatch.mjs'

const TABLE = join(import.meta.dirname, 'hook-rules.json')

const EDITS = 'Edit|Write|MultiEdit|NotebookEdit'
const ROWS = [
  ['resume', 'SessionStart', 'startup|clear|compact|resume', 'state:resume-hook.mjs', 10],
  ['no-subagent-compact', 'PreCompact', 'auto', 'state:no-subagent-compact.mjs', 10],
  ['dispatch', 'PreToolUse', 'Agent', 'flow:flow-hook.mjs', 10],
  ['control-write', 'PreToolUse', EDITS, 'flow:flow-hook.mjs', 10],
  ['send-message', 'PreToolUse', 'SendMessage', 'flow:send-message-hook.mjs', 10],
  ['bash-rules', 'PreToolUse', 'Bash', 'flow:bash-hook.mjs', 10],
  ['container-kill', 'PreToolUse', 'Bash', 'state:tools/container-kill-hook.mjs', 10],
  ['designer-guard', 'PreToolUse', 'Read|Grep|Bash', 'flow:designer-guard.mjs', 10],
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
  it('reads the twelve rows of the table, in order', () => {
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
    assert.deepEqual(ids(real(), input), ['bash-rules', 'container-kill', 'designer-guard'])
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

const DISPATCH = join(import.meta.dirname, 'hook-dispatch.mjs')
const RUN_MS = 8000
const WAIT_MS = 5000
const SLOW = { timeout: 20_000 }

// Each folder that a script reads is in the state folder of the test.
const envOf = (state, extra) => ({
  ...process.env,
  ...ENV,
  WISHEM_STATE_DIR: state,
  WISHEM_REPO_DIR: join(state, 'no-repo'),
  WISHEM_PROJECTS_DIR: join(state, 'projects'),
  WISHEM_PROC_DIR: join(state, 'no-proc'),
  WISHEM_HOOK_RULES: undefined,
  ...extra,
})

const start = (script, state, input, { env, cwd } = {}) => {
  const raw = typeof input === 'string' ? input : JSON.stringify(input)
  const options = { env: envOf(state, env), cwd, input: raw, encoding: 'utf8', timeout: RUN_MS, killSignal: 'SIGKILL' }
  const run = spawnSync(process.execPath, [script], options)
  if (run.error?.code === 'ETIMEDOUT') throw new Error(`${script} did not end in ${RUN_MS} ms`)
  return { code: run.status, out: run.stdout, err: run.stderr }
}

const put = (state, path, source) => {
  mkdirSync(join(state, path, '..'), { recursive: true })
  writeFileSync(join(state, path), source)
}

const rule = (id, extra) => ({
  id,
  event: 'PreToolUse',
  match: 'Bash',
  script: `state:${id}.mjs`,
  timeout: 10,
  ...extra,
})

/** A state folder with a temporary table of one stub rule for each entry of `stubs`. */
const stubbed = (stubs, extra = {}) => {
  const state = fresh()
  for (const [id, source] of Object.entries(stubs)) put(state, `${id}.mjs`, source)
  put(state, 'rules.json', JSON.stringify(Object.keys(stubs).map((id) => rule(id, extra[id]))))
  return state
}

const stubEnv = (state) => ({ WISHEM_HOOK_RULES: join(state, 'rules.json') })
const dispatchStubs = (state, input = BASH, opts = {}) =>
  start(DISPATCH, state, input, { env: stubEnv(state), ...opts })

const BASH = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }
const DENY_TEXT = JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'no' },
})
const DENY = `console.log(${JSON.stringify(DENY_TEXT)})`
const DENIED = { code: 0, out: `${DENY_TEXT}\n`, err: '' }
const SILENT = { code: 0, out: '', err: '' }

const lines = (state, file) =>
  existsSync(join(state, file)) ? readFileSync(join(state, file), 'utf8').split('\n').filter(Boolean) : []
const rows = (state) => lines(state, 'hook-faults.csv').slice(1)
const logged = (state) => lines(state, 'control/hook-errors.log')
const TIME = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z`

/** One fault row and one log line for each reason, in order. */
const assertFaults = (state, reasons) => {
  const csv = rows(state)
  const log = logged(state)
  assert.equal(csv.length, reasons.length, csv.join('\n'))
  assert.equal(log.length, reasons.length, log.join('\n'))
  reasons.forEach((reason, i) => {
    assert.match(csv[i], new RegExp(`^${TIME},hook-dispatch,crash,"`))
    assert.ok(csv[i].includes(`,"${reason}`), csv[i])
    assert.match(log[i], new RegExp(`^${TIME} hook-dispatch: `))
    assert.ok(log[i].includes(` hook-dispatch: ${reason}`), log[i])
  })
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const killGroup = (pid) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {}
}

const pidOf = (state, file) => (existsSync(join(state, file)) ? Number(readFileSync(join(state, file), 'utf8')) : 0)

const until = async (done, what) => {
  const end = Date.now() + WAIT_MS
  while (!done()) {
    assert.ok(Date.now() < end, `${what} did not occur in ${WAIT_MS} ms`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

// A stub rule that records its PID as the hold point, then waits.
const HOLD = `import { renameSync, writeFileSync } from 'node:fs'
const dir = process.env.WISHEM_STATE_DIR
writeFileSync(dir + '/rule.tmp', String(process.pid))
renameSync(dir + '/rule.tmp', dir + '/rule.pid')
setTimeout(() => {}, 20000)
`

describe('the dispatcher process', () => {
  it('gives the deny, and records a fault for each rule that fails', SLOW, () => {
    const state = stubbed({
      crash: "process.stderr.write('boom\\nmore\\n'); process.exit(1)",
      deny: DENY,
      throws: 'throw new TypeError("x is not a function")',
    })
    assert.deepEqual(dispatchStubs(state), DENIED)
    assertFaults(state, ['crash: exit 1: boom', 'throws: exit 1: TypeError: x is not a function'])
  })

  it('records a missing script and bad JSON output', SLOW, () => {
    const state = stubbed({ gone: '', bad: "console.log('{bad')", deny: DENY })
    rmSync(join(state, 'gone.mjs'))
    assert.deepEqual(dispatchStubs(state), DENIED)
    assertFaults(state, ['gone: exit 1: Error', 'bad: bad JSON'])
    assert.match(rows(state)[0], /Cannot find module/)
  })

  it('gives the block of one rule with exit code 2', SLOW, () => {
    const state = stubbed({ stop: "process.stderr.write('stop\\n'); process.exit(2)", quiet: '' })
    assert.deepEqual(dispatchStubs(state), { code: 2, out: '', err: 'stop\n' })
    assert.deepEqual(rows(state), [])
  })

  it('kills the group of a rule at its timeout and gives the other results', SLOW, async () => {
    const child = `import { spawn } from 'node:child_process'
const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: 'inherit' })
writeFileSync(process.env.WISHEM_STATE_DIR + '/child.pid', String(child.pid))
`
    const state = stubbed({ slow: `${child}${HOLD}`, deny: DENY }, { slow: { timeout: 1 } })
    try {
      const begin = Date.now()
      assert.deepEqual(dispatchStubs(state), DENIED)
      assert.ok(Date.now() - begin < 5000, `${Date.now() - begin} ms`)
      assertFaults(state, ['slow: timeout 1 s'])
      await until(() => !alive(pidOf(state, 'child.pid')), 'the end of the child of the rule')
    } finally {
      const pid = pidOf(state, 'rule.pid')
      if (pid) killGroup(pid)
    }
  })

  it('does not wait for a detached child that keeps the pipes open', SLOW, () => {
    const holder = `import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { detached: true, stdio: 'inherit' })
writeFileSync(process.env.WISHEM_STATE_DIR + '/holder.pid', String(child.pid))
child.unref()
console.log('{"systemMessage":"m"}')
`
    const state = stubbed({ holder })
    try {
      const begin = Date.now()
      assert.deepEqual(dispatchStubs(state), { code: 0, out: '{"systemMessage":"m"}\n', err: '' })
      assert.ok(Date.now() - begin < 5000, `${Date.now() - begin} ms`)
      assert.ok(alive(pidOf(state, 'holder.pid')), 'the detached child stays')
      assert.deepEqual(rows(state), [])
    } finally {
      const pid = pidOf(state, 'holder.pid')
      if (pid) killGroup(pid)
    }
  })

  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    it(`kills the group of each running rule on ${signal} and exits 0`, SLOW, async () => {
      const state = stubbed({ hold: HOLD })
      const env = envOf(state, stubEnv(state))
      const dispatcher = spawn(process.execPath, [DISPATCH], { env, stdio: ['pipe', 'ignore', 'ignore'] })
      try {
        dispatcher.stdin.end(JSON.stringify(BASH))
        await until(() => existsSync(join(state, 'rule.pid')), 'the hold point of the rule')
        dispatcher.kill(signal)
        await until(() => dispatcher.exitCode !== null || dispatcher.signalCode !== null, 'the end of the dispatcher')
        assert.deepEqual([dispatcher.exitCode, dispatcher.signalCode], [0, null])
        await until(() => !alive(pidOf(state, 'rule.pid')), 'the end of the rule')
        assert.throws(() => process.kill(pidOf(state, 'rule.pid'), 0), { code: 'ESRCH' })
      } finally {
        dispatcher.kill('SIGKILL')
        const pid = pidOf(state, 'rule.pid')
        if (pid) killGroup(pid)
      }
    })
  }

  it('runs the selected rules at the same time', SLOW, () => {
    const meet = (me, other) => `import { existsSync, writeFileSync } from 'node:fs'
const dir = process.env.WISHEM_STATE_DIR
writeFileSync(dir + '/${me}.ready', '')
const end = Date.now() + 5000
const wait = () => {
  if (existsSync(dir + '/${other}.ready')) console.log('${me}')
  else if (Date.now() < end) setTimeout(wait, 10)
  else process.exit(1)
}
wait()
`
    const state = stubbed({ a: meet('a', 'b'), b: meet('b', 'a') })
    assert.deepEqual(dispatchStubs(state), { code: 0, out: 'a\nb', err: '' })
  })

  it('gives each rule the input, the working folder, and the environment of the dispatcher', SLOW, () => {
    const state = stubbed({
      echo: `import { readFileSync } from 'node:fs'
console.log(JSON.stringify({ stdin: readFileSync(0, 'utf8'), cwd: process.cwd(), probe: process.env.WISHEM_PROBE }))
`,
    })
    const raw = '{"hook_event_name":"PreToolUse",  "tool_name":"Bash", "note":"\u00e9\u20ac"}\n'
    const cwd = join(state, 'control')
    const result = dispatchStubs(state, raw, { env: { ...stubEnv(state), WISHEM_PROBE: 'seen' }, cwd })
    assert.equal(result.code, 0)
    assert.deepEqual(JSON.parse(result.out), { stdin: raw, cwd, probe: 'seen' })
  })

  it('permits a rule that ends before it reads a large input', SLOW, () => {
    const state = stubbed({ early: 'process.exit(0)' })
    assert.deepEqual(dispatchStubs(state, { ...BASH, big: 'x'.repeat(4_000_000) }), SILENT)
    assert.deepEqual(logged(state), [])
  })

  it('runs a new row of the table at the next call', SLOW, () => {
    const state = stubbed({})
    const grep = { hook_event_name: 'PreToolUse', tool_name: 'Grep' }
    assert.deepEqual(dispatchStubs(state, grep), SILENT)
    put(state, 'new.mjs', "console.log('new')")
    put(state, 'rules.json', JSON.stringify([rule('new', { match: 'Grep' })]))
    assert.deepEqual(dispatchStubs(state, grep), { code: 0, out: 'new\n', err: '' })
  })

  it('gives no output and no record when no rule applies', SLOW, () => {
    const state = fresh()
    assert.deepEqual(start(DISPATCH, state, { hook_event_name: 'Notification' }), SILENT)
    assert.deepEqual(logged(state), [])
    assert.deepEqual(rows(state), [])
  })

  const badInputs = {
    'input that is not JSON': ['not\njson', /is not valid JSON/],
    'input with no hook_event_name': ['{"tool_name":"Bash"}', /hook_event_name is missing$/],
    'input that is null': ['null', /hook_event_name is missing$/],
  }
  for (const [name, [input, message]] of Object.entries(badInputs)) {
    it(`permits the call and logs one line for ${name}`, SLOW, () => {
      const state = fresh()
      assert.deepEqual(start(DISPATCH, state, input), SILENT)
      const log = logged(state)
      assert.equal(log.length, 1, log.join('\n'))
      assert.match(log[0], new RegExp(`^${TIME} hook-dispatch: `))
      assert.match(log[0], message)
      assert.deepEqual(rows(state), [])
    })
  }

  it('permits the call, runs no rule, and logs one line for a bad table', SLOW, () => {
    const state = stubbed({ deny: DENY })
    put(state, 'rules.json', '{}')
    assert.deepEqual(dispatchStubs(state), SILENT)
    const log = logged(state)
    assert.equal(log.length, 1, log.join('\n'))
    assert.match(log[0], new RegExp(`^${TIME} hook-dispatch: hook rules: the table is not an array$`))
  })

  it('ignores a write fault of the log', SLOW, () => {
    const state = stubbed({ crash: 'process.exit(1)', deny: DENY })
    rmSync(join(state, 'control'), { recursive: true })
    writeFileSync(join(state, 'control'), 'a file')
    assert.deepEqual(dispatchStubs(state), DENIED)
    assert.deepEqual(start(DISPATCH, state, 'not json'), SILENT)
    assert.equal(rows(state).length, 1)
  })

  it('gives a spawn error as the result of the rule', SLOW, async () => {
    const { runRule } = await import('./hook-dispatch.mjs')
    // One variable over the size limit of the kernel makes the spawn fail.
    process.env.WISHEM_PROBE = 'x'.repeat(200_000)
    try {
      const run = await runRule(rule('a'), join(fresh(), 'a.mjs'), '{}')
      assert.match(classify(run).message, /^spawn .*E2BIG/)
    } finally {
      delete process.env.WISHEM_PROBE
    }
  })
})

const scripts = import.meta.dirname
const events = (state) =>
  readdirSync(join(state, 'work'))
    .filter((name) => name.endsWith('.jsonl'))
    .flatMap((name) => lines(state, `work/${name}`))
    .map((line) => JSON.parse(line).ev)

/** Replaces the state folder and each time with one token. */
const neutral = (state, { code, out, err }) => {
  const plain = (text) =>
    text.replaceAll(state, '<state>').replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?Z/g, '<time>')
  return { code, out: plain(out), err: plain(err) }
}

/** Runs the script directly and the dispatcher, each with its own state folder made by `setup`. */
const both = (script, input, setup = () => {}, rootOf = () => scripts) => {
  const [direct, dispatched] = [undefined, undefined].map(() => {
    const state = fresh()
    setup(state)
    return state
  })
  const inputOf = typeof input === 'function' ? input : () => input
  const a = neutral(direct, start(join(rootOf(direct), script), direct, inputOf(direct)))
  const b = neutral(dispatched, start(DISPATCH, dispatched, inputOf(dispatched)))
  assert.deepEqual(b, a)
  assert.deepEqual(logged(dispatched), logged(direct))
  return { output: a, direct, dispatched }
}

// The real table has a second rule for Bash and for SubagentStop, in the state folder.
const silentKill = (state) => put(state, 'tools/container-kill-hook.mjs', '')

// Stubs of the hooks that only the state folder holds, with their input, output, and exit code.
const STUBS = {
  'no-subagent-compact.mjs': `import { readFileSync } from 'node:fs'
process.exit(JSON.parse(readFileSync(0, 'utf8')).agent_id === undefined ? 0 : 2)
`,
  'clock-hook.mjs': 'console.log(`UTC now: ${new Date().toISOString()}. Use this time.`)\n',
  'tools/container-kill-hook.mjs': `import { readFileSync } from 'node:fs'
if ((JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '').includes('sleep infinity')) {
  console.error('Blocked: test')
  process.exit(2)
}
`,
}

/** Runs a stub of the state folder directly and through the dispatcher. */
const bothStub = (path, input) => {
  const stubs = (state) => Object.entries(STUBS).forEach(([file, source]) => put(state, file, source))
  return both(path, input, stubs, (state) => state).output
}

describe('the dispatcher gives the output of each hook of the real table', () => {
  it('flow-hook refuses an Agent call', SLOW, () => {
    const call = { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' }
    const { output } = both('flow-hook.mjs', { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: call })
    assert.match(output.out, /"permissionDecision":"deny"/)
  })

  it('flow-hook refuses a Write into the control folder', SLOW, () => {
    const input = (state) => ({
      hook_event_name: 'PreToolUse',
      tool_name: 'Write',
      tool_input: { file_path: join(state, 'control/limits.json'), content: '{}' },
    })
    assert.match(both('flow-hook.mjs', input).output.out, /gate G4/)
  })

  const pkill = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'pkill node' } }

  it('bash-hook refuses pkill of a subagent', SLOW, () => {
    const { output } = both('bash-hook.mjs', { ...pkill, agent_id: 'a1' }, silentKill)
    assert.match(output.out, /"permissionDecision":"deny"/)
  })

  it('bash-hook gives no output for pkill of the lead', SLOW, () => {
    assert.deepEqual(both('bash-hook.mjs', pkill, silentKill).output, { code: 0, out: '', err: '' })
  })

  it('send-message-hook refuses a message to a returned agent', SLOW, () => {
    const returned = (state) =>
      put(
        state,
        `work/events-${new Date().toISOString().slice(0, 10)}.jsonl`,
        `${JSON.stringify({ ev: 'returned', agent: 'a1' })}\n`,
      )
    const input = { hook_event_name: 'PreToolUse', tool_name: 'SendMessage', tool_input: { to: 'a1' } }
    assert.match(both('send-message-hook.mjs', input, returned).output.out, /"permissionDecision":"deny"/)
  })

  it('flow-hook records the dispatch on PostToolUse', SLOW, () => {
    const { output, direct, dispatched } = both('flow-hook.mjs', {
      hook_event_name: 'PostToolUse',
      tool_name: 'Agent',
      tool_input: { subagent_type: 'fixer', description: '#5 fixer', prompt: 'Issue: #5\nFix it.' },
      tool_response: { agentId: 'abc123' },
    })
    assert.deepEqual(output, { code: 0, out: '', err: '' })
    assert.deepEqual(events(direct), ['dispatched'])
    assert.deepEqual(events(dispatched), ['dispatched'])
  })

  it('subagent-stop-hook records the return, and the reap rule runs', SLOW, () => {
    const reap = (state) =>
      put(
        state,
        'subagent-reap-hook.mjs',
        "import { writeFileSync } from 'node:fs'\nwriteFileSync(process.env.WISHEM_STATE_DIR + '/reap.ran', '')\n",
      )
    const input = { hook_event_name: 'SubagentStop', agent_id: 'aa70fd89' }
    const { output, direct, dispatched } = both('subagent-stop-hook.mjs', input, reap)
    assert.deepEqual(output, { code: 0, out: '', err: '' })
    assert.deepEqual(events(direct), ['returned'])
    assert.deepEqual(events(dispatched), ['returned'])
    assert.ok(existsSync(join(dispatched, 'reap.ran')))
  })

  it('lead-slot-hook blocks a stop with a free slot', SLOW, () => {
    const agents = (state) =>
      put(
        state,
        'tools/agents-lib.mjs',
        'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:2})',
      )
    const { output } = both('lead-slot-hook.mjs', { hook_event_name: 'Stop' }, agents)
    assert.match(output.out, /"decision":"block"/)
  })

  const compact = { hook_event_name: 'PreCompact', trigger: 'auto' }

  it('no-subagent-compact stops the compact of a subagent', SLOW, () => {
    const output = bothStub('no-subagent-compact.mjs', { ...compact, agent_id: 'a1' })
    assert.deepEqual(output, { code: 2, out: '', err: '' })
  })

  it('no-subagent-compact permits the compact of the lead', SLOW, () => {
    assert.deepEqual(bothStub('no-subagent-compact.mjs', compact), { code: 0, out: '', err: '' })
  })

  it('clock gives its line for UserPromptSubmit', SLOW, () => {
    const output = bothStub('clock-hook.mjs', { hook_event_name: 'UserPromptSubmit', prompt: 'hi' })
    assert.deepEqual(output, { code: 0, out: 'UTC now: <time>. Use this time.\n', err: '' })
  })

  const bash = (command) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } })

  it('container-kill blocks a command of the lead', SLOW, () => {
    const output = bothStub('tools/container-kill-hook.mjs', bash('pkill -f "sleep infinity"'))
    assert.deepEqual(output, { code: 2, out: '', err: 'Blocked: test\n' })
  })

  it('container-kill gives no output for ls of the lead', SLOW, () => {
    assert.deepEqual(bothStub('tools/container-kill-hook.mjs', bash('ls')), { code: 0, out: '', err: '' })
  })

  it('gives the context of a stub resume hook for SessionStart after a compact', SLOW, () => {
    const state = fresh()
    const out = JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'card' } })
    put(state, 'resume-hook.mjs', `process.stdout.write(${JSON.stringify(out)})`)
    const result = start(DISPATCH, state, { hook_event_name: 'SessionStart', source: 'compact' })
    assert.deepEqual(result, { code: 0, out, err: '' })
  })
})
