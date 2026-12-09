// Usage: node --test flow-hook.test.mjs
import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

const RULE = ['--source', 'owner', '--by', 'owner']
/** A state folder with one rule for each role (R-001) and one rule for the fixer and the implementer (R-002). */
const state = () => {
  const dir = fresh()
  for (const [title, roles, text] of [
    ['ports of the owner', 'all', 'Use no port from 4771 to 4773.'],
    ['the scope of a task', 'fixer, implementer', 'Do only the task.'],
  ]) {
    const add = run(dir, 'control.mjs', [
      'rule-add',
      '--title',
      title,
      '--to',
      'brief',
      '--roles',
      roles,
      ...RULE,
      text,
    ])
    assert.equal(add.code, 0, add.err)
  }
  return dir
}
/** Runs the hook with one `Agent` call. Returns `{ code, out, decision, reason, input, context }`. */
const hook = (dir, call, extra = {}) => {
  const result = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: 'Agent', tool_input: call, ...extra }))
  const output = result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  return {
    ...result,
    event: output.hookEventName,
    decision: output.permissionDecision,
    reason: output.permissionDecisionReason,
    input: output.updatedInput,
    context: output.additionalContext,
  }
}
const errors = (dir) => join(dir, 'control/hook-errors.log')
const BLOCK_ALL =
  'Rules of the owner (they apply to this task):\n- R-001 ports of the owner: Use no port from 4771 to 4773.'

test('it adds the rules of the role to the end of the prompt and keeps each other field', () => {
  const dir = state()
  const call = { subagent_type: 'fixer', description: '#897 T3 fixer', prompt: 'Fix T3-I1.\n', run_in_background: true }
  const result = hook(dir, call)
  assert.equal(result.code, 0)
  assert.equal(result.event, 'PreToolUse')
  assert.equal(result.decision, 'allow')
  assert.deepEqual(result.input, {
    ...call,
    prompt: `Fix T3-I1.\n\n${BLOCK_ALL}\n- R-002 the scope of a task: Do only the task.\n`,
  })
  assert.match(result.context, /^rules added for the role fixer: R-001 R-002 \(\d+ bytes\)$/)
  assert.ok(!existsSync(errors(dir)))
})
test('a role gets only its rules: the Role line gives the role of a general-purpose dispatch', () => {
  const dir = state()
  const result = hook(dir, { model: 'sonnet', prompt: 'Role: diagnosis\nFind the cause.' })
  assert.equal(result.input.prompt, `Role: diagnosis\nFind the cause.\n\n${BLOCK_ALL}\n`)
  assert.equal(result.input.model, 'sonnet')
  assert.match(result.context, /^rules added for the role diagnosis: R-001 \(/)
  const other = hook(dir, { subagent_type: 'general-purpose', model: 'haiku', prompt: 'Count the files.' })
  assert.match(other.context, /^rules added for the role other: R-001 \(/)
})
test('it does not add the rules two times, and it changes no prompt when the role has no rule', () => {
  const dir = state()
  const first = hook(dir, { subagent_type: 'fixer', prompt: 'Fix T3-I1.' })
  assert.equal(hook(dir, first.input).input.prompt, first.input.prompt)
  const empty = fresh()
  const result = hook(empty, { subagent_type: 'fixer', prompt: 'Fix T3-I1.' })
  assert.equal(result.decision, 'allow')
  assert.equal(result.input.prompt, 'Fix T3-I1.')
  assert.equal(result.context, 'rules added for the role fixer: none')
})

test('it refuses a model that the role does not permit', () => {
  const dir = state()
  const result = hook(dir, { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' })
  assert.equal(result.decision, 'deny')
  assert.equal(
    result.reason,
    'flow-hook: dispatch refused: model opus is not permitted for the role sublead (permitted: sonnet)',
  )
  assert.equal(result.input, undefined)
  assert.equal(hook(dir, { model: 'opus', prompt: 'Role: diagnosis\nFind it.' }).decision, 'deny')
  assert.equal(hook(dir, { model: 'opus', prompt: 'Count the files.' }).decision, 'deny')
  assert.equal(hook(dir, { subagent_type: 'sublead', model: 'sonnet', prompt: 'Run #897.' }).decision, 'allow')
  assert.equal(hook(dir, { subagent_type: 'ruling', model: 'claude-opus-5-5', prompt: 'R1: ...' }).decision, 'allow')
})
test('an Owner-rule line of the brief permits the models of that owner rule only', () => {
  const dir = state()
  const brief = 'Role: diagnosis\nOwner-rule: 2026-12-07\nFind the cause.'
  assert.equal(hook(dir, { model: 'fable', prompt: brief }).decision, 'allow')
  assert.match(hook(dir, { model: 'opus', prompt: brief }).reason, /the owner rule 2026-12-07 does not permit/)
  assert.equal(hook(dir, { model: 'fable', prompt: 'Role: diagnosis\nFind the cause.' }).decision, 'deny')
})
test('it refuses a call with no model, but not for a custom agent of a role', () => {
  const dir = state()
  const result = hook(dir, { prompt: 'Role: diagnosis\nFind it.' })
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /the call gives no model\. Give `model` on the Agent call \(role diagnosis: sonnet\)/)
  assert.equal(hook(dir, { subagent_type: 'general-purpose', prompt: 'Count.' }).decision, 'deny')
  assert.equal(hook(dir, { subagent_type: 'planner', prompt: 'Plan #9.' }).decision, 'deny')
  assert.equal(hook(dir, { subagent_type: 'implementer', prompt: 'Do task 2.' }).decision, 'allow')
})
test('it refuses an agent and a Role line that disagree, and a general-purpose dispatch with the role of a custom agent', () => {
  const dir = state()
  const disagree = hook(dir, { subagent_type: 'fixer', prompt: 'Role: implementer\nDo task 2.' })
  assert.equal(disagree.decision, 'deny')
  assert.match(disagree.reason, /the agent fixer and the line "Role: implementer" disagree/)
  const general = hook(dir, { subagent_type: 'general-purpose', model: 'sonnet', prompt: 'Role: fixer\nFix it.' })
  assert.equal(general.decision, 'deny')
  assert.match(general.reason, /the role fixer has a custom agent: start the agent fixer/)
  assert.match(hook(dir, { model: 'sonnet', prompt: 'Role: implementor' }).reason, /names no role/)
  const extra = hook(dir, { model: 'sonnet', prompt: 'Role: diagnosis (sonnet)\nFind it.' })
  assert.equal(extra.decision, 'deny')
  assert.match(extra.reason, /the first line "Role: diagnosis \(sonnet\)" is not "Role: <name>"/)
  const quoted = hook(dir, { model: 'sonnet', prompt: 'Read this brief:\nRole: fixer\nFix it.' })
  assert.equal(quoted.decision, 'allow')
  assert.match(quoted.context, /^rules added for the role other: /)
  assert.equal(hook(dir, { subagent_type: 'fixer', prompt: 'Role: fixer\nFix it.' }).decision, 'allow')
})

test('it refuses each dispatch while the file hold exists', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/hold'), 'owner\n')
  const result = hook(dir, { subagent_type: 'fixer', prompt: 'Fix it.' })
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /the file control\/hold exists/)
  rmSync(join(dir, 'control/hold'))
  assert.equal(hook(dir, { subagent_type: 'fixer', prompt: 'Fix it.' }).decision, 'allow')
})
test('the file hook-off makes it do nothing, also with a hold and with a call that it refuses', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/hook-off'), 'owner\n')
  writeFileSync(join(dir, 'control/hold'), 'owner\n')
  for (const call of [
    { subagent_type: 'fixer', prompt: 'Fix it.' },
    { subagent_type: 'sublead', model: 'opus' },
  ]) {
    const result = hook(dir, call)
    assert.equal(result.code, 0)
    assert.equal(result.out, '')
  }
  assert.ok(!existsSync(errors(dir)))
})
test('it does nothing for a tool that is not Agent', () => {
  const dir = state()
  const result = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }))
  assert.deepEqual([result.code, result.out], [0, ''])
  assert.ok(!existsSync(errors(dir)))
})

test('the context of the lead has the due lines, at most one time in 30 minutes for each item, and the mail line', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/due/retrospective.md'), '---\nid: retrospective\nevery: 8h\non: true\n---\nDo it.\n')
  const send = ['send', '--from', 'concierge', '--to', 'lead', '--kind', 'rule', '--priority', 'now', 'Read R-001.']
  assert.equal(run(dir, 'mail.mjs', send).code, 0)
  const call = { subagent_type: 'fixer', prompt: 'Fix it.' }
  const [rules, due, mail, ...rest] = hook(dir, call).context.split('\n')
  assert.match(rules, /^rules added for the role fixer: R-001 R-002/)
  assert.match(due, /^DUE retrospective \(never done\): .*retrospective\.md$/)
  assert.match(mail, /^MAIL 1 for the lead, 1 now /)
  assert.deepEqual(rest, [])
  const second = hook(dir, call).context.split('\n')
  assert.equal(second.length, 2)
  assert.match(second[1], /^MAIL 1 for the lead/)
})
test('a subagent that starts an agent gets the rules, but no due line and no mail line', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/due/retrospective.md'), '---\nid: retrospective\nevery: 8h\non: true\n---\nDo it.\n')
  const call = { subagent_type: 'implementer', prompt: 'Do task 2.' }
  const child = hook(dir, call, { agent_id: 'a1', agent_type: 'sublead' })
  assert.match(child.input.prompt, /R-002 the scope of a task/)
  assert.match(child.context, /^rules added for the role implementer: R-001 R-002 \(\d+ bytes\)$/)
  assert.match(hook(dir, call).context, /\nDUE retrospective/)
})

test('on a crash it permits the call and writes one line to hook-errors.log', () => {
  const dir = state()
  const cases = [
    'not JSON',
    JSON.stringify({ tool_name: 'Agent' }),
    JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'fixer', prompt: 7 } }),
  ]
  for (const input of cases) {
    const result = run(dir, 'flow-hook.mjs', [], input)
    assert.deepEqual([result.code, result.out, result.err], [0, '', ''])
  }
  const lines = readFileSync(errors(dir), 'utf8').trimEnd().split('\n')
  assert.equal(lines.length, 3)
  assert.match(lines[1], /^\d{4}-\d\d-\d\dT[\d:.]+Z flow-hook: the tool input has no prompt$/)
})
test('a crash in the read of the rules permits the call', { skip: process.getuid?.() === 0 }, () => {
  const dir = state()
  chmodSync(join(dir, 'control/rules'), 0o000)
  try {
    const result = hook(dir, { subagent_type: 'fixer', prompt: 'Fix it.' })
    assert.deepEqual([result.code, result.out], [0, ''])
    assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: .*EACCES/)
  } finally {
    chmodSync(join(dir, 'control/rules'), 0o755)
  }
})
