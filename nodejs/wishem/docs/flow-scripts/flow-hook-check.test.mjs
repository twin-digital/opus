// Usage: node --test flow-hook-check.test.mjs
// The dispatch check of the hook: the hook runs dispatch-check.mjs with the `Check:` line of the brief.
import assert from 'node:assert/strict'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { after, test } from 'node:test'
import { fresh, mainRepo, run } from './control-fixture.mjs'

// The dispatch check reads origin/main of this empty repository, not of the checkout.
process.env.GIT_DIR = join(mainRepo(join(fresh(), 'repo')), '.git')

const holders = []
after(() => holders.forEach((child) => child.kill('SIGKILL')))
const noop = join(mkdtempSync(join(tmpdir(), 'flow-hook-check-')), 'logger.mjs')
writeFileSync(noop, '')

const SHEET = 'Updated: 2026-12-09T00:00Z\n\n| Agent | Work |\n| --- | --- |\n'
/** A state folder with a new line in the resource log, no disk stop, and a lead sheet. `gates` sets the switches. */
const state = (gates = {}) => {
  const dir = fresh()
  writeFileSync(
    join(dir, 'control/limits.json'),
    JSON.stringify({ caps: { total: 9 }, stops: { minFreeGb: 0 }, gates }),
  )
  writeFileSync(
    join(dir, 'resources.csv'),
    `time,anon_mb,mem_max_mb,mem_psi_some60\n${new Date().toISOString()},100,1000,0\n`,
  )
  writeFileSync(join(dir, 'lead.md'), SHEET)
  // A running holder of the logger of this state folder: the hook starts no logger.
  mkdirSync(join(dir, 'holder'))
  const script = join(dir, 'holder/resource-log.mjs')
  writeFileSync(script, 'setTimeout(() => {}, 120_000)\n')
  holders.push(spawn(process.execPath, [script], { env: { ...process.env, WISHEM_STATE_DIR: dir }, stdio: 'ignore' }))
  return dir
}
// dispatch-check.test.mjs tests the stamp of the script.
const bare = (text) => text?.replace(/ \[script [^\]]*\]/, '')
/** Runs the hook with one `Agent` call. Returns `{ decision, reason, context, out }`. */
const hook = (dir, call, extra = {}, env = {}) => {
  const input = JSON.stringify({ tool_name: 'Agent', tool_input: call, ...extra })
  const result = run(dir, 'flow-hook.mjs', [], input, { WISHEM_LOGGER_SCRIPT: noop, ...env })
  const output = result.out === '' ? {} : JSON.parse(result.out).hookSpecificOutput
  return {
    ...result,
    decision: output.permissionDecision,
    rawReason: output.permissionDecisionReason,
    reason: bare(output.permissionDecisionReason),
    context: bare(output.additionalContext),
  }
}
/** Puts a library of the state folder that counts no running agent. */
const emptyLib = (dir) => {
  mkdirSync(join(dir, 'tools'), { recursive: true })
  writeFileSync(
    join(dir, 'tools/agents-lib.mjs'),
    'export const scanAgents = () => ({ agents: [], error: null })\nexport const slotView = () => ({ work: [], fable: [], other: [] })\n',
  )
  return dir
}
const NO_LIB =
  / \(no count of the running agents \(tools\/agents-lib\.mjs: [^)]*\); give --implementers and --total in the line\)$/
const events = (dir) => {
  const file = join(dir, 'work', readdirSync(join(dir, 'work')).find((name) => name.startsWith('events-')) ?? 'none')
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}
/** A call of a task review of #1805 with the given `Check:` line. `check` `null` gives a brief with no such line. */
const review = (check, fields = {}) => ({
  subagent_type: 're-review',
  model: 'sonnet',
  description: '#1805 T1 review',
  prompt: `Role: re-review\nIssue: #1805\n${check === null ? '' : `Check: ${check}\n`}\nReview task 1.\n`,
  ...fields,
})

test('the hook runs the check with the Check line of the brief, and permits the dispatch on DISPATCH yes', () => {
  const dir = emptyLib(state())
  const result = hook(dir, review('--delegation --total 8'))
  assert.equal(result.decision, 'allow')
  assert.match(result.context, /^dispatch check: DISPATCH yes \(counted: implementers 0, total 0/m)
  assert.equal(
    readFileSync(join(dir, 'lead.md'), 'utf8').split('\n').slice(2).join('\n'),
    SHEET.split('\n').slice(2).join('\n'),
  )
  assert.ok(!existsSync(join(dir, 'control/hook-errors.log')))
})

test('the hook adds one mismatch line for one dispatch, and the output does not change', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 8'))
  assert.equal(result.decision, 'allow')
  const lines = readFileSync(join(dir, 'control/count-mismatch.log'), 'utf8').trimEnd().split('\n')
  assert.equal(lines.length, 1)
  assert.match(lines[0], /\tlead=\{"total":8\}\trecord=\{"total":0\}\t/)
})

test('it refuses the dispatch on DISPATCH no, with the reasons', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 9'))
  assert.equal(result.decision, 'deny')
  assert.equal(result.reason, 'flow-hook: dispatch refused: dispatch check: DISPATCH no: total 9 (cap 9)')
  assert.equal(events(dir)[0].ev, 'dispatch-refused')
  assert.ok(events(dir)[0].why.endsWith(`, limits ${join(dir, 'control', 'limits.json')}]`), events(dir)[0].why)
})

test('the check uses the limits and the resource log of the state folder', () => {
  const dir = state()
  writeFileSync(join(dir, 'resources.csv'), 'time,anon_mb,mem_max_mb,mem_psi_some60\n2026-12-01T00:00:00Z,950,1000,0\n')
  const result = hook(dir, review('--delegation --total 0'))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: log is \d+ min old; anon memory 95 %\n/)
  assert.match(result.reason, /capacity\.mjs` and read the line AGENT START/)
})

test('a refusal by the cap names no capacity script', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 9'))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: total 9 \(cap 9\)/)
  assert.doesNotMatch(result.reason, /capacity\.mjs/)
})

test('the Check line gives the sheet row: the check adds it, and the dispatched event has it as next', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 2 --row "| a7 | #1805 T1 review, \\"quick\\" |"'))
  assert.equal(result.decision, 'allow')
  assert.match(
    readFileSync(join(dir, 'lead.md'), 'utf8'),
    /^\| a7 \| #1805 T1 review, "quick" \[re-review sonnet\] \|$/m,
  )
  const [event] = events(dir)
  assert.equal(event.ev, 'dispatched')
  assert.equal(event.next, '| a7 | #1805 T1 review, "quick" [re-review sonnet] |')
})

test('a refused dispatch adds no sheet row', () => {
  const dir = state()
  hook(dir, review('--delegation --total 9 --row "| a7 | #1805 T1 review |"'))
  assert.equal(readFileSync(join(dir, 'lead.md'), 'utf8'), SHEET)
})

test('it refuses a dispatch of the lead agent whose brief has no Check line', () => {
  const dir = state()
  const result = hook(dir, review(null))
  assert.equal(result.decision, 'deny')
  const lines = result.reason.split('\n')
  assert.equal(
    lines[0],
    'flow-hook: dispatch refused: dispatch check: the brief has no line Check. Start the brief with these lines:',
  )
  assert.deepEqual(lines.slice(1), ['Role: re-review', 'Issue: #1805', 'Check: --delegation --row "<row>"'])
})
test('the text for no Check line shows the delegation form for a review role, and <n> when the brief has no issue', () => {
  const dir = state()
  const call = {
    subagent_type: 'general-purpose',
    model: 'sonnet',
    description: 'ask',
    prompt: 'Role: diagnosis\nFind it.\n',
  }
  const lines = hook(dir, call).reason.split('\n')
  assert.deepEqual(lines.slice(1), ['Role: diagnosis', 'Issue: #<n>', 'Check: --delegation --row "<row>"'])
})

test('the Check line can be in a brief file that the prompt names', () => {
  const dir = state()
  mkdirSync(join(dir, 'briefs'))
  writeFileSync(join(dir, 'briefs/review-1805.md'), 'Check: --delegation --total 9\nReview task 1.\n')
  const prompt = `Role: re-review\nIssue: #1805\nRead ${join(dir, 'briefs/review-1805.md')}.\n`
  assert.match(hook(dir, review(null, { prompt })).reason, /DISPATCH no: total 9 \(cap 9\)$/)
})

test('it refuses a Check line with an option that the hook gives, and a line that is not valid', () => {
  const dir = state()
  for (const option of ['--role fixer', '--model opus', '--issue-number 3', '--issue 3', '--owner-rule 2026-12-07']) {
    const name = option.split(' ')[0]
    const result = hook(dir, review(`--delegation --total 0 ${option}`))
    assert.equal(result.decision, 'deny', option)
    assert.match(
      result.reason.split('\n')[0],
      new RegExp(
        `dispatch check: the line Check is not valid: ${name} is an option that the hook gives or that the line must not have\\.$`,
      ),
    )
  }
  const agent = hook(dir, review('--delegation --total 0 --agent fixer'))
  assert.match(agent.reason.split('\n')[0], /not valid: --agent is an option that the line must not have\.$/)
  const open = hook(dir, review('--delegation --total 0 --row "| a7'))
  assert.match(open.reason, /dispatch check: the line Check has a `"` with no end/)
  const usage = hook(dir, review('--delegation'))
  assert.equal(usage.decision, 'deny')
  assert.equal(
    usage.reason.replace(NO_LIB, ''),
    'flow-hook: dispatch refused: dispatch check: the line Check is not valid: --total is missing.\n' +
      'A valid line for the role re-review: Check: --delegation --total <n> --row "<row>"',
  )
})
test('a Check line with faults of both kinds names each fault and shows a valid line', () => {
  const dir = state()
  const call = {
    subagent_type: 'implementer',
    description: '#1956 x',
    prompt: 'Role: implementer\nIssue: #1956\nCheck: --total x --issue-number 5\n',
  }
  const result = hook(dir, call)
  assert.equal(result.decision, 'deny')
  assert.equal(
    result.reason.replace(NO_LIB, ''),
    'flow-hook: dispatch refused: dispatch check: the line Check is not valid: --issue-number is an option that the hook gives or that the line must not have; --implementers is missing; --total needs a number; --stability-running is missing; --stability-ready is missing.\n' +
      'A valid line for the role implementer: Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row "<row>"',
  )
  oneRow(dir, 'usage', result)
})
test('with no issue in the brief and the description, the fault shows the line Issue to add', () => {
  const dir = state()
  const call = {
    subagent_type: 'implementer',
    description: 'implement the task',
    prompt: 'Role: implementer\nCheck: --implementers 0 --total 0 --stability-running 0 --stability-ready 0\n',
  }
  const result = hook(dir, call)
  assert.equal(result.decision, 'deny')
  assert.equal(
    result.reason.replace(NO_LIB, ''),
    'flow-hook: dispatch refused: dispatch check: the line Check is not valid: the brief has no line Issue: add the line "Issue: #<issue>" as the second line of the brief.\n' +
      'A valid line for the role implementer: Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row "<row>"',
  )
})
test('it refuses a brief that names the number of another issue than its line Issue', () => {
  const dir = state()
  const call = review('--delegation --total 0 --row "| a7 | #1805 T1 review |"', {
    prompt:
      'Role: re-review\nIssue: #1805\nCheck: --delegation --total 0 --row "| a7 | #1805 T1 review |"\n\nDo gh api repos/twin-digital/opus/issues/1661.\n',
  })
  const result = hook(dir, call)
  assert.equal(result.decision, 'deny')
  assert.match(
    result.reason,
    /^flow-hook: dispatch refused: dispatch check: the brief has the line "Issue: #1805" and also names another issue: #1661 in "issues\/1661"\. Write the brief again with the lines of the brief head of the lead card, and do not copy an old brief\. When the brief names another issue on purpose, put it on the line "Also: #<m>"\./,
  )
  assert.equal(readFileSync(join(dir, 'lead.md'), 'utf8'), SHEET)
})
test('the valid line of a delegation role is the delegation form', () => {
  const dir = state()
  const call = {
    subagent_type: 'general-purpose',
    model: 'sonnet',
    description: '#1956 x',
    prompt: 'Role: diagnosis\nIssue: #1956\nCheck: --delegation --total x\n',
  }
  const reason = hook(dir, call).reason
  assert.match(reason, /not valid: --total needs a number\.\n/)
  assert.match(reason, /\nA valid line for the role diagnosis: Check: --delegation --total <n> --row "<row>"/)
})

test('the hook gives the agent, the role, the model, the owner rule, and the issue to the check', () => {
  const dir = state()
  // The model of the brief is not permitted for the role: the check refuses it as the hook does, so use a general-purpose role.
  const call = {
    model: 'fable',
    description: 'cause of the flake',
    prompt:
      'Role: diagnosis\nIssue: #1805\nOwner-rule: 2026-12-07\nCheck: --delegation --total 1 --row "| a8 | diagnosis |"\nFind it.\n',
  }
  assert.equal(hook(dir, call).decision, 'allow')
  assert.match(
    readFileSync(join(dir, 'lead.md'), 'utf8'),
    /^\| a8 \| diagnosis \[diagnosis fable, owner rule 2026-12-07\] \|$/m,
  )
  // A custom agent with no model on the call: the check gets the model of the role.
  const custom = review('--delegation --total 1 --row "| a9 | review |"', { model: undefined })
  assert.equal(hook(dir, custom).decision, 'allow')
  assert.match(readFileSync(join(dir, 'lead.md'), 'utf8'), /^\| a9 \| review \[re-review sonnet\] \|$/m)
})

test('the check reads the labels of the issue of the brief for a work role', () => {
  const dir = state()
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh\necho "$@" >> "${join(dir, 'gh-calls.txt')}"\necho '{"labels":["agent:fable"],"milestone":45}'\n`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  const call = {
    subagent_type: 'implementer',
    model: 'sonnet',
    description: 'task 1',
    prompt: 'Role: implementer\nIssue: #1805\nCheck: --implementers 0 --total 0 --stability\n\nDo task 1.\n',
  }
  const result = hook(dir, call, {}, { PATH: `${bin}${delimiter}${process.env.PATH}` })
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: #1805 has the label agent:fable/)
  assert.match(readFileSync(join(dir, 'gh-calls.txt'), 'utf8'), /^api repos\/twin-digital\/opus\/issues\/1805 /)
  // One REST call only: the refused dispatch makes no milestone call, and the event has the milestone of the issue read.
  assert.equal(readFileSync(join(dir, 'gh-calls.txt'), 'utf8').trim().split('\n').length, 1)
  assert.equal(events(dir)[0].milestone, 45)
})

test('the milestone of an allowed dispatch comes from the issue read of the check, with one REST call', () => {
  const dir = state()
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh\necho "$@" >> "${join(dir, 'gh-calls.txt')}"\necho '{"labels":[],"milestone":45}'\n`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  const call = {
    subagent_type: 'implementer',
    model: 'sonnet',
    description: 'task 1',
    prompt: 'Role: implementer\nIssue: #1805\nCheck: --implementers 0 --total 0 --stability\n\nDo task 1.\n',
  }
  const result = hook(dir, call, {}, { PATH: `${bin}${delimiter}${process.env.PATH}`, WISHEM_NO_GITHUB: '' })
  assert.equal(result.decision, 'allow')
  assert.equal(readFileSync(join(dir, 'gh-calls.txt'), 'utf8').trim().split('\n').length, 1)
  assert.equal(events(dir)[0].milestone, 45)
})

test('a label read that does not end refuses the dispatch before the time limit of the hook', () => {
  const dir = state()
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexec sleep 30\n')
  chmodSync(join(bin, 'gh'), 0o755)
  const call = {
    subagent_type: 'implementer',
    model: 'sonnet',
    description: 'task 1',
    prompt: 'Role: implementer\nIssue: #1805\nCheck: --implementers 0 --total 0 --stability\n\nDo task 1.\n',
  }
  const start = Date.now()
  const result = hook(dir, call, {}, { PATH: `${bin}${delimiter}${process.env.PATH}` })
  assert.ok(Date.now() - start < 9000, `the hook ran ${Date.now() - start} ms`)
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /DISPATCH no: the labels of #1805 are not readable/)
})

test('with no Issue line, the issue of the check is the first #<number> of the description', () => {
  const dir = state()
  const prompt = 'Role: re-review\nCheck: --delegation --total 1 --row "| a7 | review |"\n\nReview task 1.\n'
  assert.equal(hook(dir, review(null, { prompt })).decision, 'allow')
  assert.equal(events(dir)[0].next, '| a7 | review [re-review sonnet] |')
})

test('with no Issue line, a PR number of the description is not the issue of the check', () => {
  const dir = state()
  const description = 're-review of PR #1826'
  const row = 'Role: re-review\nCheck: --delegation --total 1 --row "| a7 | review |"\n\nReview.\n'
  const refused = hook(dir, review(null, { description, prompt: row }))
  assert.equal(refused.decision, 'deny')
  const plain = 'Role: re-review\nCheck: --delegation --total 1\n\nReview.\n'
  assert.equal(hook(dir, review(null, { description, prompt: plain })).decision, 'allow')
  assert.ok(!existsSync(join(dir, 'work', 'next')))
  assert.ok(events(dir).every((event) => event.issue === undefined && event.pr === 1826))
})

test('the switch gates.hookCheck turns the check off', () => {
  const dir = state({ hookCheck: false })
  const none = hook(dir, review(null))
  assert.equal(none.decision, 'allow')
  assert.doesNotMatch(none.context, /dispatch check/)
  const full = hook(dir, review('--delegation --total 9 --row "| a7 | review |"'))
  assert.equal(full.decision, 'allow')
  assert.equal(readFileSync(join(dir, 'lead.md'), 'utf8'), SHEET)
})

test('a subagent that starts an agent gets no check', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 9'), { agent_id: 'a1' })
  assert.equal(result.decision, 'allow')
  assert.doesNotMatch(result.context, /dispatch check/)
})

test('the file hook-off and a PostToolUse input run no check', () => {
  const dir = state()
  const post = { hook_event_name: 'PostToolUse', tool_response: { agentId: 'a1' } }
  assert.equal(hook(dir, review('--delegation --total 0 --row "| a7 | review |"'), post).out, '')
  writeFileSync(join(dir, 'control/hook-off'), '')
  assert.equal(hook(dir, review('--delegation --total 9 --row "| a7 | review |"')).out, '')
  assert.equal(readFileSync(join(dir, 'lead.md'), 'utf8'), SHEET)
})

test('an earlier refusal of the hook runs no check', () => {
  const dir = state()
  const result = hook(dir, review('--delegation --total 0 --row "| a7 | review |"', { model: 'opus' }))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /the role re-review \(from the agent re-review\) uses the model sonnet, not opus\./)
  assert.equal(readFileSync(join(dir, 'lead.md'), 'utf8'), SHEET)
})

test('a crash of the check refuses the dispatch and writes one line to hook-errors.log, but not with the switch off', () => {
  // A resource log that is a folder makes the read throw.
  const broken = (gates) => {
    const dir = state(gates)
    rmSync(join(dir, 'resources.csv'))
    mkdirSync(join(dir, 'resources.csv'))
    return dir
  }
  const dir = emptyLib(broken())
  const result = hook(dir, review('--delegation --total 0'))
  assert.equal(result.decision, 'deny')
  assert.match(result.reason, /^flow-hook: dispatch refused: gate hookCheck cannot decide: EISDIR/)
  assert.equal(readFileSync(join(dir, 'control/hook-errors.log'), 'utf8').trim().split('\n').length, 1)
  assert.equal(hook(emptyLib(broken({ hookCheck: false })), review('--delegation --total 0')).decision, 'allow')
})

// --- fault rows (#1956) ---
/** Checks that the state folder has the header and exactly one fault row of the class `kind` with the reason of `result`. */
const oneRow = (dir, kind, result) => {
  const lines = readFileSync(join(dir, 'hook-faults.csv'), 'utf8').trimEnd().split('\n')
  assert.equal(lines.length, 2, lines.join('\n'))
  assert.equal(lines[0], 'time,hook,class,reason')
  const found = /^(\d{4}-\d\d-\d\dT[\d:.]+Z),flow-hook,(\w+),"(.*)"$/.exec(lines[1])
  assert.ok(found, lines[1])
  assert.equal(found[2], kind)
  const text = result.rawReason.replace(/^flow-hook: \w+ refused: /, '')
  assert.equal(found[3], text.replaceAll(/\s+/g, ' ').trim().slice(0, 160).replaceAll('"', '""'))
}
const ROWS = [
  ['no Check line', 'usage', () => review(null)],
  ['a `"` with no end', 'usage', () => review('--delegation --total 0 --row "| a7')],
  ['an option that the hook gives', 'usage', () => review('--delegation --total 0 --role fixer')],
  ['a line that is not valid', 'usage', () => review('--delegation')],
  ['DISPATCH no', 'correct', () => review('--delegation --total 9')],
]
for (const [name, kind, call] of ROWS) {
  test(`a refusal of the check for ${name} adds one row of the class ${kind}`, () => {
    const dir = state()
    const result = hook(dir, call())
    assert.equal(result.decision, 'deny')
    oneRow(dir, kind, result)
  })
}
test('a crash of the check adds one row of the class crash', () => {
  const dir = state()
  rmSync(join(dir, 'resources.csv'))
  mkdirSync(join(dir, 'resources.csv'))
  const result = hook(dir, review('--delegation --total 0'))
  assert.equal(result.decision, 'deny')
  oneRow(dir, 'crash', result)
})
test('an allowed dispatch with the check adds no fault row', () => {
  const dir = state()
  assert.equal(hook(dir, review('--delegation --total 8')).decision, 'allow')
  assert.ok(!existsSync(join(dir, 'hook-faults.csv')))
})
