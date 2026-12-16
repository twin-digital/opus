// Usage: node --test flow-hook.test.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { test } from 'node:test'
import { fresh, mainRepo, run } from './control-fixture.mjs'
import { appendEvent } from './work-events.mjs'
import { testFolder } from './test-folders.mjs'

// The dispatch check reads origin/main of this empty repository, not of the checkout.
process.env.GIT_DIR = join(mainRepo(join(fresh(), 'repo')), '.git')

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
/** Turns the dispatch check of the hook off in a `limits.json` that parses. flow-hook-check.test.mjs tests the check. */
const noCheck = (dir) => {
  const file = join(dir, 'control/limits.json')
  let limits
  try {
    limits = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return
  }
  if (limits.gates?.hookCheck === false) return
  writeFileSync(file, JSON.stringify({ ...limits, gates: { ...limits.gates, hookCheck: false } }))
}
/** Runs the hook with one `Agent` call and no dispatch check. Returns `{ code, out, decision, reason, input, context }`. */
const hook = (dir, call, extra = {}) => {
  noCheck(dir)
  const result = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: 'Agent', tool_input: call, ...extra }))
  const output = result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  return {
    ...result,
    event: output.hookEventName,
    decision: output.permissionDecision,
    reason: output.permissionDecisionReason,
    input: output.updatedInput,
    context: output.additionalContext?.replace(/\nwarning: the brief has no line .*$/s, ''),
    warning: /warning: the brief has no line/.test(output.additionalContext ?? ''),
  }
}
const errors = (dir) => join(dir, 'control/hook-errors.log')
const BLOCK_ALL =
  'Rules of the owner (they apply to this task):\n- R-001 ports of the owner: Use no port from 4771 to 4773.'

test('it adds the rules of the role to the end of the prompt and keeps each other field', () => {
  const dir = state()
  const call = { subagent_type: 'fixer', description: '#897 T3 fixer', prompt: 'Fix T3-M1.\n', run_in_background: true }
  const result = hook(dir, call)
  assert.equal(result.code, 0)
  assert.equal(result.event, 'PreToolUse')
  assert.equal(result.decision, 'allow')
  assert.deepEqual(result.input, {
    ...call,
    prompt: `Fix T3-M1.\n\n${BLOCK_ALL}\n- R-002 the scope of a task: Do only the task.\n`,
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
  const first = hook(dir, { subagent_type: 'fixer', prompt: 'Fix T3-M1.' })
  assert.equal(hook(dir, first.input).input.prompt, first.input.prompt)
  const empty = fresh()
  const result = hook(empty, { subagent_type: 'fixer', prompt: 'Fix T3-M1.' })
  assert.equal(result.decision, 'allow')
  assert.equal(result.input.prompt, 'Fix T3-M1.')
  assert.equal(result.context, 'rules added for the role fixer: none')
})

test('it refuses a model that the role does not permit', () => {
  const dir = state()
  const result = hook(dir, { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' })
  assert.equal(result.decision, 'deny')
  assert.equal(
    result.reason,
    'flow-hook: dispatch refused: the role sublead (from the agent sublead) uses the model sonnet, not opus. Give model "sonnet" on the Agent call.',
  )
  assert.equal(result.input, undefined)
  assert.match(
    hook(dir, { model: 'opus', prompt: 'Role: diagnosis\nFind it.' }).reason,
    /the role diagnosis \(from the line "Role: diagnosis"\) uses the model sonnet, not opus\. Give model "sonnet"/,
  )
  assert.match(
    hook(dir, { model: 'opus', prompt: 'Count the files.' }).reason,
    /the role other \(the brief has no Role line, so the role is other\) uses the model sonnet or haiku, not opus\. Give model "sonnet" on the Agent call\./,
  )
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
  assert.match(
    hook(dir, { model: 'sonnet', prompt: 'Role: implementor' }).reason,
    /write the first line as exactly "Role: <name>" with one role \(roles: planner, .*\)\. The first line is "Role: implementor"\./,
  )
  const extra = hook(dir, { model: 'sonnet', prompt: 'Role: diagnosis (sonnet)\nFind it.' })
  assert.equal(extra.decision, 'deny')
  assert.match(
    extra.reason,
    /write the first line as exactly "Role: diagnosis", with no other text\. Put the other text on the next lines\. The first line is "Role: diagnosis \(sonnet\)"\./,
  )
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
    JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'task-review', prompt: 7 } }),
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

// The gates G1, G2, and G4.
const limit = (dir, path, value) =>
  assert.equal(run(dir, 'control.mjs', ['limit', path, value, '--by', 'owner']).code, 0)
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
/** Makes a git repository with one commit in the state folder. Returns `{ worktree, head }`. */
const repo = (dir) => {
  const worktree = join(dir, 'worktree')
  mkdirSync(worktree)
  git(worktree, 'init', '-q')
  git(worktree, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'one')
  return { worktree, head: git(worktree, 'rev-parse', 'HEAD') }
}
const record = (dir, change, content) => {
  mkdirSync(join(dir, 'reports', change), { recursive: true })
  const text = typeof content === 'string' ? content : JSON.stringify(content)
  writeFileSync(join(dir, 'reports', change, 'gate.json'), text)
}
const FINAL = { subagent_type: 'final-review', description: '#9 final review', prompt: 'Review the change 9-x.' }

test('G1: a final-review dispatch needs a gate record "pass" for the head commit of the worktree', () => {
  const dir = state()
  const { worktree, head } = repo(dir)
  const none = hook(dir, FINAL)
  assert.equal(none.decision, 'deny')
  assert.match(
    none.reason,
    /^flow-hook: dispatch refused: gate G1: #9 has no gate record \(.*reports\/9\/gate\.json\)\. Run review-gate\.mjs/,
  )
  record(dir, '9', { change: '9-x', commit: head, result: 'fail', failed: 2, worktree })
  assert.match(hook(dir, FINAL).reason, /gate G1: the newest gate record of #9 is "fail" \(2 failed checks\)/)
  record(dir, '9', { change: '9-x', commit: head, result: 'pass', failed: 0, worktree })
  const pass = hook(dir, FINAL)
  assert.equal(pass.decision, 'allow')
  assert.match(pass.context, /^rules added for the role final-review/)
  git(worktree, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'two')
  const moved = hook(dir, FINAL)
  assert.equal(moved.decision, 'deny')
  assert.match(
    moved.reason,
    new RegExp(
      `gate G1: the gate record of #9 is for the commit ${head.slice(0, 8)}, and the head commit of .*worktree is `,
    ),
  )
  assert.ok(!existsSync(errors(dir)))
})
test('G1: a general-purpose dispatch with the line Role: final-review cannot go around it', () => {
  // role.mjs refuses it before the gate: the role has a custom agent.
  const result = hook(state(), { model: 'opus', description: '#9 final', prompt: 'Role: final-review\nReview.' })
  assert.equal(result.decision, 'deny')
})
test('G1 refuses when it cannot decide', () => {
  const dir = state()
  const { worktree, head } = repo(dir)
  const good = { change: '9-x', commit: head, result: 'pass', failed: 0, worktree }
  const noChange = hook(dir, { ...FINAL, description: 'final review' })
  assert.match(noChange.reason, /gate G1 cannot decide: the description of the call names no change\. Give `#<change>`/)
  assert.match(hook(dir, { ...FINAL, description: undefined }).reason, /gate G1 cannot decide/)
  record(dir, '9', '{ not JSON')
  assert.match(hook(dir, FINAL).reason, /gate G1 cannot decide: /)
  record(dir, '9', { ...good, worktree: join(dir, 'gone') })
  assert.match(hook(dir, FINAL).reason, /gate G1 cannot decide: git gives no head commit for /)
  record(dir, '9', { ...good, worktree: undefined })
  assert.match(hook(dir, FINAL).reason, /gate G1 cannot decide: /)
  record(dir, '9', good)
  assert.equal(hook(dir, FINAL).decision, 'allow')
})
test('G1: the switch gates.G1 turns it off, and the file hook-off turns off each gate', () => {
  const dir = state()
  limit(dir, 'gates.G1', 'false')
  assert.equal(hook(dir, FINAL).decision, 'allow')
  const off = state()
  writeFileSync(join(off, 'control/hook-off'), 'owner\n')
  assert.equal(hook(off, FINAL).out, '')
  assert.equal(hook(off, { subagent_type: 'fixer', description: '#9 fixer', prompt: 'Fix T3-I1.' }).out, '')
  const write = { tool_name: 'Write', tool_input: { file_path: join(off, 'control/hold'), content: '' } }
  assert.equal(run(off, 'flow-hook.mjs', [], JSON.stringify(write)).out, '')
})

const FIXER = { subagent_type: 'fixer', description: '#9 T3 fixer', prompt: 'Fix T3-I1 and T3-M2.' }
const MTIME = Date.now() - 60_000
const workEvent = (dir, fields, ms) => {
  mkdirSync(join(dir, 'work'), { recursive: true })
  const t = new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')
  appendFileSync(
    join(dir, 'work', `events-${t.slice(0, 10)}.jsonl`),
    `${JSON.stringify({ t, by: 'test', ...fields })}\n`,
  )
}
/** Writes a rulings file with mtime MTIME. `ruling` gives the ruling agent events: the offsets (ms) of its dispatch and return, or `null`. */
const rulings = (dir, name, text, ruling = { dispatch: -10_000, back: 10_000 }, issue = 9) => {
  mkdirSync(join(dir, 'reports/9'), { recursive: true })
  const file = join(dir, 'reports/9', name)
  writeFileSync(file, text)
  utimesSync(file, MTIME / 1000, MTIME / 1000)
  if (ruling === null) return
  const agent = `ruling-${name}`
  workEvent(dir, { ev: 'dispatched', agent, issue, role: 'ruling' }, MTIME + ruling.dispatch)
  workEvent(dir, { ev: 'returned', agent }, MTIME + ruling.back)
}

test('G2: a fixer dispatch that names a Critical or Important finding needs the id of a ruling report', () => {
  const dir = state()
  const refused = hook(dir, FIXER)
  assert.equal(refused.decision, 'deny')
  assert.match(
    refused.reason,
    /^flow-hook: dispatch refused: gate G2: the brief names T3-I1, and gives no ruling report\. .*`Ruling-report: <file name>`/,
  )
  rulings(dir, '9-t3-rulings.txt', 'Ruling R1: fix it\nReason: x\nDo: y\n')
  // A rulings file with no id in the brief does not count.
  assert.equal(hook(dir, FIXER).decision, 'deny')
  const named = (id) => hook(dir, { ...FIXER, prompt: `Fix T3-I1.\nRuling-report: ${id}\n` })
  assert.equal(named('9-t3-rulings.txt').decision, 'allow')
  assert.equal(
    hook(dir, { ...FIXER, prompt: 'Fix I1.\nRuling-report: 9-t3-rulings.txt' }, { agent_id: 'a1' }).decision,
    'allow',
  )
  // An id with no file, a file with no `Ruling ` line, a file of another change, and a path do not count.
  rulings(dir, '9-final-rulings.txt', '')
  rulings(dir, '10-t3-rulings.txt', 'Ruling R1: fix it\n')
  for (const id of ['9-t4-rulings.txt', '9-final-rulings.txt', '10-t3-rulings.txt', '../9/9-t3-rulings.txt', '']) {
    const result = named(id)
    assert.equal(result.decision, 'deny', id)
    assert.match(result.reason, /gate G2: the brief names T3-I1, and gives (no|the) ruling report/)
  }
  // The line No-ruling does not permit a dispatch.
  const old = hook(dir, { ...FIXER, prompt: 'Fix T3-I1.\nNo-ruling: the review gives the correction\n' })
  assert.equal(old.decision, 'deny')
  assert.ok(!existsSync(join(dir, 'control/ruling-skips.csv')))
})
test('G2 needs a ruling agent of the change that wrote the file before it returned (work events)', () => {
  const REASON =
    /gate G2: 9-t3-rulings\.txt was not written by a ruling agent of #9 before it returned \(work events\)\. The mtime of the file must be inside the run of the ruling agent: the ruling agent writes the file during its run, and a copy fails \(flow\/rulings\.md\)/
  const brief = { ...FIXER, prompt: 'Fix T3-I1.\nRuling-report: 9-t3-rulings.txt\n' }
  const text = 'Ruling R1: fix it\n'
  // A file with no ruling dispatch.
  const none = state()
  rulings(none, '9-t3-rulings.txt', text, null)
  workEvent(none, { ev: 'dispatched', agent: 'x', issue: 9, role: 'fixer' }, MTIME - 5000)
  assert.match(hook(none, brief).reason, REASON)
  // A file that a copy wrote after the return.
  const copy = state()
  rulings(copy, '9-t3-rulings.txt', text, { dispatch: -60_000, back: -10_000 })
  assert.match(hook(copy, brief).reason, REASON)
  // A ruling dispatch of another change.
  const other = state()
  rulings(other, '9-t3-rulings.txt', text, { dispatch: -10_000, back: 10_000 }, 10)
  assert.match(hook(other, brief).reason, REASON)
  // A dispatch after the file.
  const late = state()
  rulings(late, '9-t3-rulings.txt', text, { dispatch: 5000, back: 10_000 })
  assert.match(hook(late, brief).reason, REASON)
  // No file of work events.
  const blind = state()
  rulings(blind, '9-t3-rulings.txt', text, null)
  assert.match(hook(blind, brief).reason, /gate G2 cannot decide: no file of work events can be read/)
  // A file between the dispatch and the return.
  const good = state()
  rulings(good, '9-t3-rulings.txt', text)
  assert.equal(hook(good, brief).decision, 'allow')
})
test('G2 gates the roles implementer and plan-fix, and not a brief with no finding', () => {
  const dir = state()
  const implementer = { subagent_type: 'implementer', description: '#9 T3 implementer', prompt: 'Fix T3-I1.' }
  assert.match(hook(dir, implementer).reason, /gate G2: the brief names T3-I1, and gives no ruling report/)
  assert.equal(hook(dir, { ...implementer, prompt: 'Build the task T3.' }).decision, 'allow')
  const planFix = { model: 'opus', description: '#9 plan-fix', prompt: 'Role: plan-fix\nFix I-2 of the plan review.' }
  const refused = hook(dir, planFix)
  assert.equal(refused.decision, 'deny')
  assert.match(refused.reason, /gate G2: the brief names I-2, and gives no ruling report/)
  rulings(dir, '9-plan-rulings.txt', 'Ruling R1: fix it\n')
  const named = hook(dir, { ...planFix, prompt: `${planFix.prompt}\nRuling-report: 9-plan-rulings.txt\n` })
  assert.equal(named.decision, 'allow')
})
test('G2: each form of a Critical or Important finding counts, and a Minor finding does not', () => {
  const dir = state()
  const named = (prompt) => hook(dir, { ...FIXER, prompt })
  for (const [prompt, ids] of [
    ['Fix T3-C1.', 'T3-C1'],
    ['Fix I1 (test fix) and the 8 Minor findings.', 'I1'],
    ['Fix the findings C-1, I-1, I-2 of the review.', 'C-1, I-1, I-2'],
    ['Fix F-I12 and P-C3, and I3-I1.', 'F-I12, P-C3, I3-I1'],
    ['Fix the one Critical finding of the review.', 'a Critical finding'],
    ['Fix the Important findings.', 'an Important finding'],
    ['Fix C4 of the review.', 'C4'],
    ['Fix C4, the diagram fault.', 'C4'],
  ]) {
    const result = named(prompt)
    assert.equal(result.decision, 'deny', prompt)
    assert.ok(result.reason.includes(`the brief names ${ids}, and`), result.reason)
  }
  for (const prompt of [
    'Fix T3-M1 and M-2.',
    'Fix the text. Important: run no UI test.',
    'Use I2C, AI-1, R-001, and UTF-8.',
    'Fix F-M1: the C4 diagram label.',
    'Fix M2: the level of the C4 model, and the C4-level text.',
  ]) {
    assert.equal(named(prompt).decision, 'allow', prompt)
  }
  // A brief with no such finding needs no change in the description.
  assert.equal(hook(dir, { subagent_type: 'fixer', prompt: 'Fix T3-M1.' }).decision, 'allow')
})
test('G2 reads each brief file of the state folder that the prompt names', () => {
  const dir = state()
  mkdirSync(join(dir, 'briefs'))
  const file = join(dir, 'briefs/fixer-9.md')
  const call = { ...FIXER, prompt: `Read and follow the brief ${file}.` }
  writeFileSync(file, 'Fix the final review: I1 and the Minor findings.\n')
  assert.match(hook(dir, call).reason, /gate G2: the brief names I1, and gives no ruling report/)
  rulings(dir, '9-final-rulings.txt', 'Ruling R1: fix it\n')
  writeFileSync(file, 'Fix the final review: I1.\nRuling-report: 9-final-rulings.txt\n')
  assert.equal(hook(dir, call).decision, 'allow')
  rmSync(file)
  const gone = hook(dir, call)
  assert.equal(gone.decision, 'deny')
  assert.match(gone.reason, /gate G2 cannot decide: .*ENOENT/)
})
test('G2 refuses when it cannot decide, and the switch gates.G2 turns it off', () => {
  const dir = state()
  const noChange = hook(dir, { ...FIXER, description: 'T3 fixer' })
  assert.match(noChange.reason, /gate G2 cannot decide: the description of the call names no change\. Give `#<change>`/)
  const input = JSON.stringify({ tool_name: 'Agent', tool_input: { subagent_type: 'fixer', prompt: 7 } })
  const crash = JSON.parse(run(dir, 'flow-hook.mjs', [], input).out).hookSpecificOutput
  assert.equal(crash.permissionDecision, 'deny')
  assert.equal(
    crash.permissionDecisionReason,
    'flow-hook: dispatch refused: gate G2 cannot decide: the tool input has no prompt',
  )
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: the tool input has no prompt\n$/)
  limit(dir, 'gates.G2', 'false')
  assert.equal(hook(dir, FIXER).decision, 'allow')
  assert.equal(hook(dir, { ...FIXER, description: 'T3 fixer' }).decision, 'allow')
  assert.equal(run(dir, 'flow-hook.mjs', [], input).out, '')
})

/** Runs the hook with one call of a write tool. Returns `{ out, decision, reason }`. */
const write = (dir, tool, input, extra = {}) => {
  const result = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: tool, tool_input: input, ...extra }))
  const output = result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  return { ...result, decision: output.permissionDecision, reason: output.permissionDecisionReason }
}
test('G4 refuses an Edit and a Write in the control folder, of the lead agent and of a subagent', () => {
  const dir = state()
  const file = join(dir, 'control/limits.json')
  const refused = write(dir, 'Write', { file_path: file, content: '{}' })
  assert.equal(refused.decision, 'deny')
  assert.match(
    refused.reason,
    /^flow-hook: write refused: gate G4: .*control\/limits\.json is in the control folder\. The owner and the concierge write it\./,
  )
  assert.equal(
    write(dir, 'Edit', { file_path: join(dir, 'control/rules/new.md'), old_string: 'a', new_string: 'b' }).decision,
    'deny',
  )
  assert.equal(write(dir, 'Edit', { file_path: file }, { agent_id: 'a1' }).decision, 'deny')
  assert.equal(write(dir, 'MultiEdit', { file_path: file }).decision, 'deny')
  assert.equal(write(dir, 'NotebookEdit', { notebook_path: join(dir, 'control/a.ipynb') }).decision, 'deny')
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'control') }).decision, 'deny')
  assert.equal(write(dir, 'Write', { file_path: 'control/x/../hold' }, { cwd: dir }).decision, 'deny')
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'control/..hidden') }).decision, 'deny')
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'control/..x/a.md') }).decision, 'deny')
  symlinkSync(join(dir, 'control'), join(dir, 'link'))
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'link/due/new.md') }).decision, 'deny')
  assert.ok(!existsSync(errors(dir)))
})
test('G4 permits a write in each other place, and the switch gates.G4 turns it off', () => {
  const dir = state()
  for (const path of [
    join(dir, 'lead.md'),
    join(dir, 'mail/to-lead/a.md'),
    join(dir, 'control-2/a.md'),
    join(dir, '..control'),
    join(dir, 'control/../lead.md'),
    '/x/control/a',
  ]) {
    assert.equal(write(dir, 'Write', { file_path: path }).out, '', path)
  }
  assert.equal(write(dir, 'Read', { file_path: join(dir, 'control/limits.json') }).out, '')
  limit(dir, 'gates.G4', 'false')
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'control/limits.json') }).out, '')
})
/** A state folder and a repository with one linked worktree. `write` runs the hook for one write of a subagent. */
const places = () => {
  const dir = fresh()
  const main = mainRepo(join(dir, 'repo'))
  const tree = join(main, '.claude/worktrees/w1')
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  execFileSync('git', ['-C', main, 'worktree', 'add', '-q', '-b', 'w1', tree], { env, timeout: 10_000 })
  const write = (path, extra = {}, tool = 'Write') => {
    const input = { tool_name: tool, tool_input: { file_path: path }, cwd: tree, agent_id: 'a1', ...extra }
    const result = run(dir, 'flow-hook.mjs', [], JSON.stringify(input))
    return result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  }
  return { dir, main, tree, write }
}
const OUTSIDE = '/nonexistent-wishem/a.txt'
const TREE_PATHS = ['nodejs/wishem/new/a.ts', '.github/workflows/ci.yaml', 'docs/CICD.md', '.superpowers/1-review.txt']

test('a subagent writes each path of a linked worktree, and the reports and tools folders of the state folder', () => {
  const { dir, main, tree, write } = places()
  const state = [join(dir, 'reports/7/impl.md'), join(dir, 'tools/x.mjs')]
  for (const path of [...TREE_PATHS.map((path) => join(tree, path)), ...state]) assert.deepEqual(write(path), {}, path)
  assert.deepEqual(write('nodejs/wishem/a.ts'), {})
  assert.deepEqual(write(join(tree, 'nodejs/wishem/a.ts'), { cwd: main }), {})
})

test('a subagent is refused each other path, with the allowed places in one line', () => {
  const { dir, main, tree, write } = places()
  const other = mainRepo(join(dir, 'other'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  const foreign = join(other, 'w2')
  execFileSync('git', ['-C', other, 'worktree', 'add', '-q', '-b', 'w2', foreign], { env, timeout: 10_000 })
  mkdirSync(join(tree, 'nodejs/wishem'), { recursive: true })
  symlinkSync(resolve(main), join(tree, 'nodejs/wishem/out'))
  for (const path of [
    OUTSIDE,
    join(tree, 'nodejs/wishem/out/a.ts'),
    join(main, 'nodejs/wishem/x.ts'),
    join(main, '.superpowers/a.txt'),
    join(foreign, 'nodejs/wishem/a.ts'),
    join(dir, 'briefs/a.md'),
  ])
    assert.equal(write(path).permissionDecision, 'deny', path)
  for (const tool of ['Edit', 'MultiEdit']) assert.equal(write(OUTSIDE, {}, tool).permissionDecision, 'deny', tool)
  const book = write(undefined, { tool_name: 'NotebookEdit', tool_input: { notebook_path: OUTSIDE } })
  assert.equal(book.permissionDecision, 'deny')
  const reason = write(OUTSIDE).permissionDecisionReason
  assert.match(reason, /^flow-hook: write refused: /)
  assert.doesNotMatch(reason, /\n/)
  for (const place of ['linked worktree', `${join(dir, 'reports')}/`, `${join(dir, 'tools')}/`])
    assert.ok(reason.includes(place), place)
  assert.match(readFileSync(join(dir, 'hook-faults.csv'), 'utf8'), /,flow-hook,correct,/)
  assert.match(write(join(dir, 'control/x.json')).permissionDecisionReason, /^flow-hook: write refused: gate G4: /)
})

test('the path rule permits the lead session, and a call that it cannot decide', () => {
  const { dir, tree, write } = places()
  assert.deepEqual(write(OUTSIDE, { agent_id: undefined }), {})
  assert.deepEqual(write(OUTSIDE, { agent_id: '' }), {})
  const broken = join(dir, 'broken')
  mkdirSync(broken)
  writeFileSync(join(broken, '.git'), 'junk')
  assert.deepEqual(write(join(broken, 'a.txt')), {})
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: /)
  writeFileSync(join(dir, 'control/hook-off'), '')
  assert.deepEqual(write(OUTSIDE), {})
})

test('G4 refuses when it cannot decide', () => {
  const dir = state()
  const none = write(dir, 'Write', { content: 'x' })
  assert.equal(none.decision, 'deny')
  assert.equal(none.reason, 'flow-hook: write refused: gate G4 cannot decide: the tool input has no file path')
  // A limits.json that does not parse leaves the gate on.
  writeFileSync(join(dir, 'control/limits.json'), '{')
  assert.equal(write(dir, 'Write', { file_path: join(dir, 'control/limits.json') }).decision, 'deny')
})

// --- work events (#1805) ---
const events = (dir) => {
  const file = join(dir, 'work', readdirSync(join(dir, 'work')).find((name) => name.startsWith('events-')) ?? 'none')
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}
const post = (dir, call, response, extra = {}) =>
  run(
    dir,
    'flow-hook.mjs',
    [],
    JSON.stringify({
      hook_event_name: 'PostToolUse',
      tool_name: 'Agent',
      tool_input: call,
      tool_response: response,
      ...extra,
    }),
  )
const bare = ({ t: _t, ...rest }) => rest
const BRIEF = 'Role: implementer\nIssue: #1805\nDo the work.\n'

test('an allowed dispatch writes a dispatched event with the issue, the role, and the model', () => {
  const dir = state()
  const result = hook(dir, { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' })
  assert.equal(result.decision, 'allow')
  const [event, ...rest] = events(dir)
  assert.deepEqual(rest, [])
  assert.match(event.t, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.deepEqual(bare(event), {
    ev: 'dispatched',
    issue: 1805,
    slot: 'implementation',
    parent: null,
    role: 'implementer',
    model: 'sonnet',
    by: 'flow-hook',
  })
  assert.equal(result.warning, false)
})

const handOff = (dir, role, next, t = new Date()) => {
  mkdirSync(join(dir, 'work/next'), { recursive: true })
  writeFileSync(join(dir, 'work/next', `1805-${role}.json`), `${JSON.stringify({ t: t.toISOString(), next })}\n`)
}
const CALL = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }

test('an allowed dispatch gives the hand-off text as next, one time, and deletes the file', () => {
  const dir = state()
  handOff(dir, 'implementer', 'a1 | run [implementer sonnet]')
  handOff(dir, 'fixer', 'other row')
  hook(dir, CALL)
  hook(dir, CALL)
  const [first, second] = events(dir)
  assert.equal(first.next, 'a1 | run [implementer sonnet]')
  assert.equal(second.next, undefined)
  assert.ok(!existsSync(join(dir, 'work/next/1805-implementer.json')))
  assert.ok(existsSync(join(dir, 'work/next/1805-fixer.json')))
})

test('a hand-off file older than 15 minutes gives no next', () => {
  const dir = state()
  handOff(dir, 'implementer', 'old row', new Date(Date.now() - 16 * 60_000))
  const result = hook(dir, CALL)
  assert.equal(result.decision, 'allow')
  assert.equal(events(dir)[0].next, undefined)
})

test('a refused dispatch and a PostToolUse input leave the hand-off file and give no next', () => {
  const dir = state()
  handOff(dir, 'implementer', 'a1 | run')
  hook(dir, { ...CALL, model: 'opus' })
  post(dir, CALL, { agentId: 'cc33dd44' })
  assert.deepEqual(
    events(dir).map((event) => event.next),
    [undefined, undefined],
  )
  assert.ok(existsSync(join(dir, 'work/next/1805-implementer.json')))
})

test('a hand-off file that is not valid does not change the answer or the event', () => {
  const dir = state()
  mkdirSync(join(dir, 'work/next'), { recursive: true })
  writeFileSync(join(dir, 'work/next/1805-implementer.json'), '{')
  const result = hook(dir, CALL)
  assert.equal(result.decision, 'allow')
  assert.equal(events(dir)[0].ev, 'dispatched')
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: /)
})

test('the issue comes from a brief file that the prompt names', () => {
  const dir = state()
  mkdirSync(join(dir, 'briefs'))
  writeFileSync(join(dir, 'briefs/impl.md'), 'Role: implementer\nIssue: #77\n')
  hook(dir, {
    subagent_type: 'implementer',
    description: 'task',
    prompt: `Role: implementer\nRead ${join(dir, 'briefs/impl.md')}.`,
    model: 'sonnet',
  })
  assert.equal(events(dir)[0].issue, 77)
})

test('a refused dispatch writes a dispatch-refused event with the reason', () => {
  const dir = state()
  const result = hook(dir, { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'opus' })
  assert.equal(result.decision, 'deny')
  const [event] = events(dir)
  assert.equal(event.ev, 'dispatch-refused')
  assert.equal(event.issue, 1805)
  assert.equal(event.role, 'implementer')
  assert.equal(event.by, 'flow-hook')
  assert.match(event.why, /^flow-hook: dispatch refused: /)
})

test('a brief with no Issue line gives a warning, and the issue of the description names the event', () => {
  const dir = state()
  const result = hook(dir, {
    subagent_type: 'implementer',
    description: '#1805 task',
    prompt: 'Role: implementer\nText',
    model: 'sonnet',
  })
  assert.equal(result.decision, 'allow')
  assert.equal(result.warning, true)
  assert.equal(events(dir)[0].issue, 1805)
})

test('with no issue in the brief and in the description, it writes an event with no issue and warns', () => {
  const dir = state()
  const result = hook(dir, {
    subagent_type: 'implementer',
    description: 'task',
    prompt: 'Role: implementer\nText',
    model: 'sonnet',
  })
  assert.equal(result.decision, 'allow')
  assert.equal(result.warning, true)
  assert.equal(events(dir)[0].issue, undefined)
})

test('a failure of the event write does not change the answer', () => {
  const dir = state()
  writeFileSync(join(dir, 'work'), 'a file, not a folder')
  const result = hook(dir, { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' })
  assert.equal(result.decision, 'allow')
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: .*work/)
})

test('the file control/hook-off stops the events', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/hook-off'), '')
  hook(dir, { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' })
  assert.ok(!existsSync(join(dir, 'work')))
})

test('a PostToolUse input adds the agent id in a dispatched event, and prints nothing', () => {
  const dir = state()
  const call = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }
  const result = post(dir, call, { content: [{ type: 'text', text: 'Async agent launched.\nagentId: aa70fd89 (x)' }] })
  assert.equal(result.code, 0)
  assert.equal(result.out, '')
  assert.deepEqual(bare(events(dir)[0]), {
    ev: 'dispatched',
    issue: 1805,
    slot: 'implementation',
    agent: 'aa70fd89',
    parent: null,
    role: 'implementer',
    model: 'sonnet',
    by: 'flow-hook',
  })
})

test('a PostToolUse input takes the agent id from the field agentId of the response', () => {
  const dir = state()
  post(
    dir,
    { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' },
    { agentId: 'bb11cc22' },
  )
  assert.equal(events(dir)[0].agent, 'bb11cc22')
})

test('a PostToolUse input with no agent id writes no event and logs the fault', () => {
  const dir = state()
  const result = post(
    dir,
    { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' },
    { content: 'done' },
  )
  assert.equal(result.code, 0)
  assert.ok(!existsSync(join(dir, 'work')))
  assert.match(readFileSync(errors(dir), 'utf8'), /no agent id/)
})

test('a PostToolUse input with the real foreground shape takes the agent id of the field, not of the prompt text', () => {
  const dir = state()
  const call = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }
  // Shape of a foreground result: the field `prompt` comes before `agentId`.
  const response = {
    status: 'completed',
    prompt: 'Role: fixer\nRead the field agentId: of the tool_response and the line agentId: of the text.',
    agentId: 'aecaea079ac2df99c',
    agentType: 'general-purpose',
    content: [{ type: 'text', text: 'Done.' }],
  }
  assert.equal(post(dir, call, response).code, 0)
  assert.equal(events(dir)[0].agent, 'aecaea079ac2df99c')
})

test('a PostToolUse input takes the agent id only from a line that starts with agentId:', () => {
  const dir = state()
  const call = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }
  const text = 'The brief says agentId: wrong1 in a line.\nagentId: cc33dd44 (use SendMessage)'
  assert.equal(post(dir, call, { content: [{ type: 'text', text }] }).code, 0)
  assert.equal(events(dir)[0].agent, 'cc33dd44')
})

test('a dispatched event has the tool_use_id of the PreToolUse and the PostToolUse inputs', () => {
  const dir = state()
  const call = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }
  hook(dir, call, { tool_use_id: 'toolu_01AB' })
  post(dir, call, { agentId: 'dd44ee55' }, { tool_use_id: 'toolu_01AB' })
  const [pre, after] = events(dir).map(bare)
  assert.equal(pre.tool_use_id, 'toolu_01AB')
  assert.equal(pre.agent, undefined)
  assert.equal(after.tool_use_id, 'toolu_01AB')
  assert.equal(after.agent, 'dd44ee55')
})

test('a PostToolUse input with control/hook-off writes no event', () => {
  const dir = state()
  writeFileSync(join(dir, 'control/hook-off'), '')
  const call = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }
  assert.equal(post(dir, call, { agentId: 'dd44ee55' }).code, 0)
  assert.ok(!existsSync(join(dir, 'work')))
})

const snapshotOf = (dir, current) => {
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(join(dir, 'work/state.json'), JSON.stringify({ at: Date.now(), current }))
}

test('an allowed dispatch for a paused issue, a merged issue, or an issue with a running agent adds one context line', () => {
  const dir = state()
  snapshotOf(dir, [{ number: 1805, stage: 'paused', agents: [{ role: 'implementer' }], paused: { why: 'owner' } }])
  const result = hook(dir, CALL)
  assert.equal(result.decision, 'allow')
  assert.match(result.context, /Work snapshot: #1805 has 1 running agent: implementer; is paused: owner\./)
  snapshotOf(dir, [{ number: 1805, stage: 'build', agents: [], paused: null }])
  assert.doesNotMatch(hook(dir, CALL).context, /Work snapshot/)
})

test('a missing or broken snapshot adds no line and does not change the answer', () => {
  const dir = state()
  assert.equal(hook(dir, CALL).decision, 'allow')
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(join(dir, 'work/state.json'), 'not json')
  const result = hook(dir, CALL)
  assert.equal(result.decision, 'allow')
  assert.doesNotMatch(result.context, /Work snapshot/)
})

// --- slot record (#1835) ---
const github = (dir, issues, milestones = []) => {
  mkdirSync(join(dir, 'work'), { recursive: true })
  writeFileSync(
    join(dir, 'work/github.json'),
    JSON.stringify({ at: Date.now(), data: { openIssues: issues, closedIssues: [], milestones } }),
  )
}
const CALL2 = { subagent_type: 'implementer', description: '#1805 task', prompt: BRIEF, model: 'sonnet' }

test('a dispatched event has slot, parent, session, and the milestone of the issue', () => {
  const dir = state()
  github(dir, [{ number: 1805, milestone: { number: 45, title: 'x' } }])
  hook(dir, CALL2, { session_id: 's-lead' })
  post(dir, CALL2, { agentId: 'aa11' }, { session_id: 's-lead' })
  for (const event of events(dir).map(bare)) {
    assert.equal(event.slot, 'implementation')
    assert.equal(event.milestone, 45)
    assert.equal(event.parent, null)
    assert.equal(event.session, 's-lead')
  }
})
test('an issue with no milestone in the cache gives an event with no milestone', () => {
  const dir = state()
  github(dir, [{ number: 1805, milestone: null }])
  hook(dir, CALL2, { session_id: 's' })
  assert.ok(!('milestone' in events(dir)[0]))
})
test('a call of a sublead gives parent and the slot none', () => {
  const dir = state()
  hook(dir, CALL2, { session_id: 's', agent_id: 'asub1' })
  assert.deepEqual([events(dir)[0].parent, events(dir)[0].slot], ['asub1', 'none'])
})
test('the Check line decides the slot: Token use is milestone, delegation is none', () => {
  const dir = state()
  github(dir, [], [{ number: 33, title: '[WSH] Token use' }])
  const brief = (check) => `Role: implementer\nIssue: #1805\n${check}\n`
  hook(dir, { ...CALL2, prompt: brief('Check: --for-token-use --milestone-slot 0') })
  hook(dir, { ...CALL2, prompt: brief('Check: --delegation --total 1') })
  const [token, delegation] = events(dir)
  assert.equal(token.slot, 'milestone')
  assert.equal(token.milestone, 33)
  assert.equal(delegation.slot, 'none')
})
test('a call with no issue writes a dispatched event with no issue, also from PostToolUse', () => {
  const dir = state()
  const call = { subagent_type: 'implementer', description: 'task', prompt: 'Role: implementer\nText', model: 'sonnet' }
  hook(dir, call, { session_id: 's' })
  post(dir, call, { agentId: 'aa22' }, { session_id: 's' })
  const [pre, after] = events(dir)
  assert.deepEqual([pre.ev, pre.issue, pre.slot, pre.agent], ['dispatched', undefined, 'implementation', undefined])
  assert.deepEqual([after.ev, after.issue, after.agent], ['dispatched', undefined, 'aa22'])
  assert.ok(!('milestone' in pre))
})
test('the number after PR in the description is pr, and it is not the issue', () => {
  const dir = state()
  const call = { ...CALL2, description: 're-review of PR 1826', prompt: 'Role: implementer\nText' }
  hook(dir, call)
  hook(dir, { ...call, description: '#1805 fix of PR #1826', prompt: 'Role: implementer\nText' })
  const [first, second] = events(dir)
  assert.deepEqual([first.issue, first.pr], [undefined, 1826])
  assert.deepEqual([second.issue, second.pr], [1805, 1826])
})

test('an issue that the cache does not know gets its milestone from one REST call', () => {
  const dir = state()
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> "${join(dir, 'gh-calls.txt')}"\necho 77\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  noCheck(dir)
  const env = { WISHEM_NO_GITHUB: '', PATH: `${bin}:${process.env.PATH}` }
  const pre = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: 'Agent', tool_input: CALL2 }), env)
  assert.equal(pre.code, 0)
  assert.ok(!('milestone' in events(dir)[0]))
  assert.ok(!existsSync(join(dir, 'gh-calls.txt')))
  const input = JSON.stringify({
    hook_event_name: 'PostToolUse',
    tool_name: 'Agent',
    tool_input: CALL2,
    tool_response: { agentId: 'aa33' },
  })
  assert.equal(run(dir, 'flow-hook.mjs', [], input, env).code, 0)
  assert.equal(events(dir)[1].milestone, 77)
  assert.match(readFileSync(join(dir, 'gh-calls.txt'), 'utf8'), /^api repos\/twin-digital\/opus\/issues\/1805 /)
})
test('a PR number after "PR #" in the description is never the issue', () => {
  const dir = state()
  hook(dir, { ...CALL2, description: 'fix of PR #1826', prompt: 'Role: implementer\nText' })
  const [event] = events(dir)
  assert.deepEqual([event.issue, event.pr], [undefined, 1826])
})
test('the Token use slot with no issue and no # takes the milestone of Token use', () => {
  const dir = state()
  github(dir, [], [{ number: 33, title: '[WSH] Token use' }])
  const prompt = 'Role: implementer\nCheck: --for-token-use --milestone-slot 0\n'
  hook(dir, { ...CALL2, description: 'token use', prompt })
  const [event] = events(dir)
  assert.deepEqual([event.slot, event.milestone, event.issue], ['milestone', 33, undefined])
})

// --- fault rows (#1956) ---
/** Checks that the state folder has the header and exactly one fault row of the class `kind` with the reason of `result`. */
const oneRow = (dir, kind, result) => {
  const lines = readFileSync(join(dir, 'hook-faults.csv'), 'utf8').trimEnd().split('\n')
  assert.deepEqual(lines.length, 2, lines.join('\n'))
  assert.equal(lines[0], 'time,hook,class,reason')
  const found = /^(\d{4}-\d\d-\d\dT[\d:.]+Z),flow-hook,(\w+),"(.*)"$/.exec(lines[1])
  assert.ok(found, lines[1])
  assert.equal(found[2], kind)
  const text = result.reason.replace(/^flow-hook: \w+ refused: /, '')
  assert.equal(found[3], text.replaceAll(/\s+/g, ' ').trim().slice(0, 160).replaceAll('"', '""'))
}
const GENERAL = { subagent_type: 'general-purpose', model: 'sonnet', prompt: 'Role: diagnosis\nFind it.' }
const ROWS = [
  [
    'control/hold exists',
    'correct',
    (dir) => {
      writeFileSync(join(dir, 'control/hold'), 'owner\n')
      return hook(dir, { subagent_type: 'fixer', prompt: 'Fix it.' })
    },
  ],
  ['roleFault', 'usage', (dir) => hook(dir, { subagent_type: 'fixer', prompt: 'Role: implementer\nDo task 2.' })],
  ['no model', 'usage', (dir) => hook(dir, { prompt: 'Role: diagnosis\nFind it.' })],
  ['modelFault', 'usage', (dir) => hook(dir, { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' })],
  ['G1 with no change in the description', 'usage', (dir) => hook(dir, { ...FINAL, description: 'final review' })],
  ['G1 with no gate record', 'gate', (dir) => hook(dir, FINAL)],
  [
    'G1 cannot decide',
    'crash',
    (dir) => {
      record(dir, '9', '{ not JSON')
      return hook(dir, FINAL)
    },
  ],
  ['G2 with no change in the description', 'usage', (dir) => hook(dir, { ...FIXER, description: 'T3 fixer' })],
  ['G2 with no ruling report', 'gate', (dir) => hook(dir, FIXER)],
  ['G4', 'gate', (dir) => write(dir, 'Write', { file_path: join(dir, 'control/limits.json'), content: '{}' })],
  ['the catch block', 'crash', (dir) => write(dir, 'Agent', { subagent_type: 'fixer', prompt: 7 })],
]
for (const [name, kind, make] of ROWS) {
  test(`a refusal of ${name} adds one row of the class ${kind}`, () => {
    const dir = state()
    const result = make(dir)
    assert.equal(result.decision, 'deny')
    assert.equal(result.code, 0)
    oneRow(dir, kind, result)
  })
}
test('an allowed dispatch, a PostToolUse input, and a call with hook-off add no fault row', () => {
  const dir = state()
  assert.equal(hook(dir, GENERAL).decision, 'allow')
  const response = { agentId: 'a1' }
  assert.equal(post(dir, GENERAL, response).code, 0)
  writeFileSync(join(dir, 'control/hook-off'), 'owner\n')
  assert.equal(hook(dir, { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' }).out, '')
  assert.ok(!existsSync(join(dir, 'hook-faults.csv')))
})
test('a refusal adds a row with no second header to a file that has rows', () => {
  const dir = state()
  hook(dir, { prompt: 'Role: diagnosis\nFind it.' })
  hook(dir, { prompt: 'Role: diagnosis\nFind it.' })
  const lines = readFileSync(join(dir, 'hook-faults.csv'), 'utf8').trimEnd().split('\n')
  assert.deepEqual([lines.length, lines[0]], [3, 'time,hook,class,reason'])
})
test('a hook-faults.csv that is a folder gives the same deny and one line in hook-errors.log', () => {
  const dir = state()
  const plain = hook(state(), { prompt: 'Role: diagnosis\nFind it.' })
  mkdirSync(join(dir, 'hook-faults.csv'))
  const result = hook(dir, { prompt: 'Role: diagnosis\nFind it.' })
  assert.equal(result.code, 0)
  assert.equal(result.out, plain.out)
  const lines = readFileSync(errors(dir), 'utf8').trimEnd().split('\n')
  assert.equal(lines.length, 1)
  assert.match(lines[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z flow-hook: hook-faults: /)
})

// --- the lead handover: the process record (D2) and the dispatch rules of a drain (D5) ---
const PROCS = resolve(testFolder('drain-proc-'))
const DRAIN_PROJECTS = join(PROCS, 'projects')
process.env.WISHEM_PROC_DIR = join(PROCS, 'empty')
process.env.WISHEM_PROJECTS_DIR = DRAIN_PROJECTS
const addProc = (proc, pid, name, ppid, started, cmdline) => {
  mkdirSync(join(proc, String(pid)), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? String(started) : '0'))
  writeFileSync(join(proc, String(pid), 'stat'), `${pid} (${name}) S ${ppid} ${rest.join(' ')} 0 0\n`)
  if (cmdline) writeFileSync(join(proc, String(pid), 'cmdline'), `${cmdline.join('\0')}\0`)
}
/** A fake `/proc`: the hook (its parent is this process) runs under a shell under `claude` 100. Sets `WISHEM_PROC_DIR`. */
const fakeProc = () => {
  const proc = resolve(mkdtempSync(join(PROCS, 'proc-')))
  addProc(proc, 100, 'claude', 1, 5000)
  addProc(proc, process.pid, 'sh', 100, 6000)
  process.env.WISHEM_PROC_DIR = proc
  return proc
}
const pids = (dir) => JSON.parse(readFileSync(join(dir, 'control/lead-pids.json'), 'utf8'))
const AGENT = {
  subagent_type: 'implementer',
  description: '#500 task',
  prompt: 'Role: implementer\nIssue: #500\nDo it.\n',
  model: 'sonnet',
}
const issueBrief = (n) => ({ ...AGENT, description: `#${n} task`, prompt: `Role: implementer\nIssue: #${n}\nDo it.\n` })
/** A live drain of session `S1`. `alive` false gives a process record with another start time. Returns the fake `/proc`. */
const drain = (dir, { alive = true, until = '2999-01-01T00:00:00Z', raw } = {}) => {
  const proc = fakeProc()
  writeFileSync(
    join(dir, 'control/drain.json'),
    raw ?? JSON.stringify({ session: 'S1', since: '2026-12-12T10:00:00Z', until, by: 'owner' }),
  )
  writeFileSync(
    join(dir, 'control/lead-pids.json'),
    JSON.stringify({ S1: { pid: 100, started: alive ? '5000' : '4999', at: 'x' } }),
  )
  const transcript = join(DRAIN_PROJECTS, '-workspace-opus', 'S1.jsonl')
  mkdirSync(join(transcript, '..'), { recursive: true })
  writeFileSync(transcript, '{}\n')
  return proc
}
const owner = (dir, issue, extra = {}) =>
  appendEvent(dir, {
    ev: 'dispatched',
    issue,
    agent: 'ag1',
    session: 'S1',
    slot: 'implementation',
    role: 'implementer',
    parent: null,
    by: 'test',
    ...extra,
  })

test('a main-thread Agent call records the claude process of its session', () => {
  const dir = state()
  fakeProc()
  assert.equal(hook(dir, AGENT, { session_id: 'S9' }).decision, 'allow')
  const record = pids(dir).S9
  assert.deepEqual([record.pid, record.started], [100, '5000'])
  assert.match(record.at, /^\d{4}-\d\d-\d\dT/)
})
test('a subagent call, a call with no session, and a PostToolUse input record nothing', () => {
  const dir = state()
  fakeProc()
  hook(dir, AGENT, { session_id: 'S9', agent_id: 'asub1' })
  hook(dir, AGENT)
  post(dir, AGENT, { agentId: 'aa11' }, { session_id: 'S9' })
  assert.ok(!existsSync(join(dir, 'control/lead-pids.json')))
})
test('a fault of the record does not change the answer, and goes to hook-errors.log', () => {
  const dir = state()
  fakeProc()
  const plain = hook(state(), AGENT, { session_id: 'S9' })
  mkdirSync(join(dir, 'control/lead-pids.json'))
  const result = hook(dir, AGENT, { session_id: 'S9' })
  assert.equal(result.decision, 'allow')
  assert.equal(result.out, plain.out)
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: /)
})

test('drain rule 2: the main thread of the drain session starts no agent', () => {
  const dir = state()
  drain(dir)
  const result = hook(dir, AGENT, { session_id: 'S1' })
  assert.equal(result.decision, 'deny')
  assert.match(
    result.reason,
    /^flow-hook: dispatch refused: drain: this session \(S1\) is the outgoing lead\. It starts no agent\. Follow the drain card: .*drain-card\.md\.$/,
  )
  oneRow(dir, 'correct', result)
})
test('drain rule 2 comes before the role checks', () => {
  const dir = state()
  drain(dir)
  const result = hook(dir, { subagent_type: 'sublead', model: 'opus', prompt: 'Run #897.' }, { session_id: 'S1' })
  assert.match(result.reason, /drain: this session \(S1\)/)
})
test('drain rule 2 applies in the state past-limit too', () => {
  const dir = state()
  drain(dir, { until: '2020-01-01T00:00:00Z' })
  assert.match(hook(dir, AGENT, { session_id: 'S1' }).reason, /drain: this session/)
})
test('drain rule 3: a subagent of the drain session dispatches as with no drain', () => {
  const dir = state()
  drain(dir)
  owner(dir, 500)
  assert.equal(hook(dir, AGENT, { session_id: 'S1', agent_id: 'asub1' }).decision, 'allow')
})
test('drain rule 4: a different session does not take an issue of a live agent of the drain session', () => {
  const dir = state()
  drain(dir)
  owner(dir, 500)
  const result = hook(dir, AGENT, { session_id: 'S2' })
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /drain: #500 is owned by the outgoing lead \(agent ag1\)\. Wait for its handover mail\./)
  assert.equal(hook(dir, issueBrief(501), { session_id: 'S2' }).decision, 'allow')
  assert.match(hook(dir, issueBrief(500), { session_id: 'S2', agent_id: 'asub2' }).reason, /#500 is owned/)
})
test('a refusal of drain rule 4 adds one row of the class correct', () => {
  const dir = state()
  drain(dir)
  owner(dir, 500)
  oneRow(dir, 'correct', hook(dir, AGENT, { session_id: 'S2' }))
})
test('drain rule 4 takes the issue of the description when the brief has no Issue line', () => {
  const dir = state()
  drain(dir)
  owner(dir, 500)
  assert.match(
    hook(dir, { ...AGENT, prompt: 'Role: implementer\nDo it.\n' }, { session_id: 'S2' }).reason,
    /#500 is owned/,
  )
})
test('drain rule 4: the dispatch is permitted after the agent returned', () => {
  const dir = state()
  drain(dir)
  owner(dir, 500)
  appendEvent(dir, { ev: 'returned', issue: 500, agent: 'ag1', by: 'test' })
  assert.equal(hook(dir, AGENT, { session_id: 'S2' }).decision, 'allow')
})
test('drain rule 4: a land run of the drain process owns its issue', () => {
  const dir = state()
  const proc = drain(dir)
  addProc(proc, 200, 'node', 100, 7, ['node', '/w/land.mjs', '55', '--issue', '500'])
  const result = hook(dir, AGENT, { session_id: 'S2' })
  assert.match(result.reason, /#500 is owned by the outgoing lead \(land run\)\./)
  addProc(proc, 300, 'claude', 1, 9000)
  addProc(proc, 301, 'node', 300, 8, ['node', '/w/land.mjs', '56', '--issue', '501'])
  assert.equal(hook(dir, issueBrief(501), { session_id: 'S2' }).decision, 'allow')
})
test('drain rule 1: a dead drain, a done drain, and no drain give no rule', () => {
  const dir = state()
  drain(dir, { alive: false })
  owner(dir, 500)
  assert.equal(hook(dir, AGENT, { session_id: 'S1' }).decision, 'allow')
  assert.equal(hook(dir, AGENT, { session_id: 'S2' }).decision, 'allow')
  const idle = state()
  drain(idle)
  const old = new Date(Date.now() - 30 * 60_000)
  utimesSync(join(DRAIN_PROJECTS, '-workspace-opus', 'S1.jsonl'), old, old)
  assert.equal(hook(idle, AGENT, { session_id: 'S1' }).decision, 'allow')
  assert.equal(hook(state(), AGENT, { session_id: 'S1' }).decision, 'allow')
})
test('drain rule 2: the main thread of a session of drain-done with a live process starts no agent', () => {
  const dir = state()
  drain(dir)
  mkdirSync(join(dir, 'control/drain-done'), { recursive: true })
  renameSync(join(dir, 'control/drain.json'), join(dir, 'control/drain-done/2026-12-12T10:00:00Z.json'))
  const result = hook(dir, AGENT, { session_id: 'S1' })
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /drain: this session \(S1\) is the outgoing lead/)
  assert.equal(hook(dir, AGENT, { session_id: 'S1', agent_id: 'asub1' }).decision, 'allow')
  assert.equal(hook(dir, AGENT, { session_id: 'S2' }).decision, 'allow')
})
test('drain rule 2: a session of drain-done whose process is gone starts agents as with no drain', () => {
  const dir = state()
  rmSync(join(drain(dir), '100'), { recursive: true })
  mkdirSync(join(dir, 'control/drain-done'), { recursive: true })
  renameSync(join(dir, 'control/drain.json'), join(dir, 'control/drain-done/2026-12-12T10:00:00Z.json'))
  assert.equal(hook(dir, AGENT, { session_id: 'S1' }).decision, 'allow')
})
test('a bad drain file applies no rule and goes to hook-errors.log', () => {
  const dir = state()
  drain(dir, { raw: '{nope' })
  owner(dir, 500)
  assert.equal(hook(dir, AGENT, { session_id: 'S1' }).decision, 'allow')
  assert.equal(hook(dir, AGENT, { session_id: 'S2' }).decision, 'allow')
  assert.match(readFileSync(errors(dir), 'utf8'), /flow-hook: .*JSON/)
})
// --- the caps count the agents of the outgoing lead (D6) ---
const holders = []
/** A state folder with the dispatch check on, caps `caps`, a fresh resource log, and a running logger holder. */
const capped = (caps) => {
  const dir = state()
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ caps: { total: 9, ...caps }, stops: { minFreeGb: 0 }, gates: { hookCheck: true } }),
  )
  writeFileSync(
    join(dir, 'resources.csv'),
    `time,anon_mb,mem_max_mb,mem_psi_some60\n${new Date().toISOString()},100,1000,0\n`,
  )
  writeFileSync(join(dir, 'lead.md'), 'Updated: 2026-12-09T00:00Z\n\n| Agent | Work |\n| --- | --- |\n')
  mkdirSync(join(dir, 'holder'))
  const script = join(dir, 'holder/resource-log.mjs')
  writeFileSync(script, 'setTimeout(() => {}, 60_000)\n')
  holders.push(spawn(process.execPath, [script], { env: { ...process.env, WISHEM_STATE_DIR: dir }, stdio: 'ignore' }))
  return dir
}
/** A fake `gh` that gives the labels `labels` for each issue. Returns the environment for the hook. */
const labelled = (dir, labels) => {
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho '{"labels":${JSON.stringify(labels)},"milestone":45}'\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  return { PATH: `${bin}${delimiter}${process.env.PATH}`, WISHEM_NO_GITHUB: '', WISHEM_LOGGER_SCRIPT: '/nonexistent' }
}
const checked = (dir, call, extra, env) => {
  const result = run(dir, 'flow-hook.mjs', [], JSON.stringify({ tool_name: 'Agent', tool_input: call, ...extra }), env)
  const output = result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  return {
    decision: output.permissionDecision,
    // dispatch-check.test.mjs tests the stamp of the script.
    reason: output.permissionDecisionReason?.replace(/ \[script [^\]]*\]/, ''),
    context: output.additionalContext?.replace(/ \[script [^\]]*\]/, ''),
  }
}
const withCheck = (check, n = 500) => ({
  ...issueBrief(n),
  prompt: `Role: implementer\nIssue: #${n}\nCheck: ${check}\nDo it.\n`,
})
const FABLE = (check) => ({
  subagent_type: 'fable-slot',
  model: 'fable',
  description: '#700 task',
  prompt: `Role: fable-slot\nIssue: #700\nCheck: ${check}\nDo it.\n`,
})
const LINE = /drain: added the agents of the outgoing lead: implementers \+(\d+), fable \+(\d+), total \+(\d+)/

test('a cap with agents of two sessions: 2 implementers of the outgoing lead and --implementers 2 refuse at cap 4', () => {
  const dir = capped({ implementers: 4 })
  drain(dir)
  owner(dir, 600)
  owner(dir, 601, { agent: 'ag2' })
  const env = labelled(dir, [])
  const result = checked(dir, withCheck('--implementers 2 --total 2 --stability'), { session_id: 'S2' }, env)
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: implementers 4 \(cap 4\)$/)
  const fewer = checked(dir, withCheck('--implementers 1 --total 1 --stability'), { session_id: 'S2' }, env)
  assert.equal(fewer.decision, 'allow')
  assert.match(fewer.context, LINE)
  assert.deepEqual(LINE.exec(fewer.context).slice(1), ['2', '0', '2'])
})
test('the total of the outgoing lead is added to --total', () => {
  const dir = capped({ implementers: 8 })
  drain(dir)
  owner(dir, 600)
  owner(dir, 601, { agent: 'ag2', slot: 'fable', role: 'fable-slot' })
  const env = labelled(dir, [])
  const result = checked(dir, withCheck('--implementers 0 --total 7 --stability'), { session_id: 'S2' }, env)
  assert.match(result.reason, /DISPATCH no: total 9 \(cap 9\)$/)
  const ok = checked(dir, withCheck('--implementers 0 --total 6 --stability'), { session_id: 'S2' }, env)
  assert.deepEqual(LINE.exec(ok.context).slice(1), ['1', '1', '2'])
})
test('a Fable agent of the outgoing lead is added to --fable-running', () => {
  const dir = capped({ fableSlots: 2 })
  drain(dir)
  owner(dir, 601, { agent: 'ag2', slot: 'fable', role: 'fable-slot' })
  const env = labelled(dir, ['agent:fable'])
  const result = checked(dir, FABLE('--total 0 --fable-running 1 --stability'), { session_id: 'S2' }, env)
  assert.match(result.reason, /DISPATCH no: fable slots 2 \(cap 2\)$/)
  const ok = checked(dir, FABLE('--total 0 --fable-running 0 --stability'), { session_id: 'S2' }, env)
  assert.equal(ok.decision, 'allow')
})
test('a count that the line does not give is not added', () => {
  const dir = capped({ implementers: 4 })
  drain(dir)
  owner(dir, 600)
  const env = labelled(dir, [])
  const result = checked(dir, withCheck('--delegation --total 8'), { session_id: 'S2' }, env)
  assert.match(result.reason, /DISPATCH no: total 9 \(cap 9\)$/)
})
test('the drain session (a subagent), no drain, and a dead drain add no count', () => {
  const dir = capped({ implementers: 4 })
  drain(dir)
  owner(dir, 600)
  owner(dir, 601, { agent: 'ag2' })
  const env = labelled(dir, [])
  const line = withCheck('--implementers 2 --total 2 --stability')
  const same = checked(dir, line, { session_id: 'S1', agent_id: 'asub1' }, env)
  assert.equal(same.decision, 'allow')
  assert.doesNotMatch(same.context, /drain: added/)
  const none = capped({ implementers: 4 })
  owner(none, 600)
  owner(none, 601, { agent: 'ag2' })
  const noDrain = checked(none, line, { session_id: 'S2' }, labelled(none, []))
  assert.equal(noDrain.decision, 'allow')
  assert.doesNotMatch(noDrain.context, /drain: added/)
  const dead = capped({ implementers: 4 })
  drain(dead, { alive: false })
  owner(dead, 600)
  owner(dead, 601, { agent: 'ag2' })
  const gone = checked(dead, line, { session_id: 'S2' }, labelled(dead, []))
  assert.equal(gone.decision, 'allow')
  assert.doesNotMatch(gone.context, /drain: added/)
})
// --- the hook counts the running agents itself (#2028) ---
/** Puts a stub `tools/agents-lib.mjs` in the state folder. `agents` are the running agents: `{ role, issues?, model? }`. */
const agentsLib = (dir, agents) => {
  mkdirSync(join(dir, 'tools'), { recursive: true })
  const list = JSON.stringify(agents.map((agent, at) => ({ id: `a${at}`, status: 'running', depth: 1, ...agent })))
  writeFileSync(
    join(dir, 'tools/agents-lib.mjs'),
    `export const scanAgents = () => ({ agents: ${list}, error: null })
export const slotView = (agents) => ({
  work: agents.filter((agent) => agent.role === 'implementer'),
  fable: agents.filter((agent) => agent.role === 'fable-slot'),
  other: agents.filter((agent) => !['implementer', 'fable-slot'].includes(agent.role)),
})
`,
  )
}
const COUNTED = /counted: implementers (\d+), total (\d+), fable (\d+), milestone slot (\d+)/

test('the counts of the line Check are ignored: the count of the running agents refuses at the cap', () => {
  const dir = capped({ implementers: 2 })
  agentsLib(dir, [{ role: 'implementer' }, { role: 'implementer' }, { role: 'task-review' }])
  const result = checked(dir, withCheck('--implementers 0 --total 0 --stability'), {}, labelled(dir, []))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: implementers 2 \(cap 2\)/)
  assert.deepEqual(COUNTED.exec(result.reason).slice(1), ['2', '3', '0', '0'])
})
test('a count of the line that is too high does not refuse, and the answer names the real count', () => {
  const dir = capped({ implementers: 2 })
  agentsLib(dir, [{ role: 'implementer' }])
  const result = checked(dir, withCheck('--implementers 9 --total 9 --stability'), {}, labelled(dir, []))
  assert.equal(result.decision, 'allow', result.reason)
  assert.deepEqual(COUNTED.exec(result.context).slice(1), ['1', '1', '0', '0'])
})
test('the agents of #1072 count only in the milestone slot, and the Fable agents in --fable-running', () => {
  const dir = capped({ implementers: 2, fableSlots: 2 })
  agentsLib(dir, [{ role: 'implementer', issues: [1072] }, { role: 'implementer' }, { role: 'fable-slot' }])
  const result = checked(dir, withCheck('--implementers 0 --total 0 --stability'), {}, labelled(dir, []))
  assert.equal(result.decision, 'allow', result.reason)
  assert.deepEqual(COUNTED.exec(result.context).slice(1), ['1', '2', '1', '1'])
})
test('a line Check with no count of the running agents is valid and gets the real count', () => {
  const dir = capped({ implementers: 2 })
  agentsLib(dir, [{ role: 'implementer' }, { role: 'implementer' }])
  const env = labelled(dir, ['agent:fable'])
  const result = checked(dir, withCheck('--stability'), {}, env)
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: implementers 2 \(cap 2\)/)
  const fable = checked(dir, FABLE(''), {}, env)
  assert.equal(fable.decision, 'allow', fable.reason)
})
test('a library that fails gives back the counts of the line', () => {
  const dir = capped({ implementers: 2 })
  mkdirSync(join(dir, 'tools'))
  writeFileSync(join(dir, 'tools/agents-lib.mjs'), 'throw new Error("broken")\n')
  const result = checked(dir, withCheck('--implementers 2 --total 2 --stability'), {}, labelled(dir, []))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: implementers 2 \(cap 2\)$/)
})
test('a missing library says so, gives the count form, and logs the fault', () => {
  const dir = capped({ implementers: 2 })
  const env = labelled(dir, [])
  const result = checked(dir, withCheck('--stability'), {}, env)
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /no count of the running agents \(tools\/agents-lib\.mjs: /)
  assert.match(result.reason, /give --implementers and --total in the line/)
  assert.match(
    result.reason,
    /Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row/,
  )
  assert.match(readFileSync(errors(dir), 'utf8'), /agents-lib/)
  const full = checked(dir, withCheck('--implementers 0 --total 0 --stability'), {}, env)
  assert.equal(full.decision, 'allow', full.reason)
  assert.doesNotMatch(full.context, /no count of the running agents/)
})
test('the line Check refuses --for-token-use unless the issue of the brief is #1072', () => {
  const dir = capped({ implementers: 2 })
  agentsLib(dir, [{ role: 'implementer' }, { role: 'implementer' }])
  const line = '--for-token-use --milestone-slot 0'
  const env = labelled(dir, [])
  const other = checked(dir, withCheck(line), {}, env)
  assert.equal(other.decision, 'deny')
  assert.match(other.reason, /--for-token-use is only for the issue #1072/)
  const milestone = checked(dir, withCheck(line, 1072), {}, env)
  assert.doesNotMatch(milestone.reason ?? '', /--for-token-use is only/)
})
test('the holders of the logger end', () => holders.forEach((child) => child.kill('SIGKILL')))
test('cleanup of the drain fixtures', () => rmSync(PROCS, { recursive: true, force: true }))

// --- the plan on origin/main (#2392) ---
test('the hook gives the line Change of the brief to the dispatch check', () => {
  const dir = capped({ implementers: 3 })
  const plan = 'openspec/changes/500-add-thing'
  mainRepo(join(dir, 'repo'), { files: [`${plan}/tasks.md`] })
  // No GIT_DIR: the check finds the repository by the cwd of the input.
  const env = { ...labelled(dir, []), GIT_DIR: undefined }
  const input = { cwd: join(dir, 'repo') }
  const check = '--implementers 0 --total 1 --stability'
  const refused = checked(dir, withCheck(check), input, env)
  assert.equal(refused.decision, 'deny', refused.context)
  assert.ok(refused.reason.includes(`origin/main has ${plan} and the brief has no line Change`), refused.reason)
  const named = withCheck(check)
  const result = checked(dir, { ...named, prompt: `${named.prompt}Change: ${plan}\n` }, input, env)
  assert.equal(result.decision, 'allow', result.reason)
})

test('it refuses the role break-test while breakTest.enabled is not true, and permits it when it is true', () => {
  const BT = { model: 'sonnet', prompt: 'Role: break-test\nBreak-test the package.' }
  for (const limits of [undefined, { breakTest: {} }, { breakTest: { enabled: false } }]) {
    const dir = state()
    if (limits !== undefined) writeFileSync(join(dir, 'control/limits.json'), JSON.stringify(limits))
    const refused = hook(dir, BT)
    assert.equal(refused.decision, 'deny')
    assert.match(
      refused.reason,
      /^flow-hook: dispatch refused: .*break-test.*`breakTest\.enabled` of control\/limits\.json/,
    )
  }
  const dir = state()
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ breakTest: { enabled: true } }))
  assert.equal(hook(dir, BT).decision, 'allow')
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ breakTest: { enabled: 'yes' } }))
  assert.equal(hook(dir, BT).decision, 'deny')
  writeFileSync(join(dir, 'control/limits.json'), 'not json')
  const unreadable = hook(dir, {
    ...BT,
    prompt:
      'Role: break-test\nIssue: #1\nCheck: --implementers 0 --total 1 --row "#1 break-test 1"\nBreak-test the package.',
  })
  assert.equal(unreadable.decision, 'deny')
  assert.match(unreadable.reason, /the role break-test is off/)
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ breakTest: { enabled: true } }))
  assert.equal(hook(dir, BT).decision, 'allow')
  assert.equal(hook(state(), { model: 'sonnet', prompt: 'Role: diagnosis\nFind it.' }).decision, 'allow')
})
