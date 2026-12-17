#!/usr/bin/env node
// The hook of the lead session: a `PreToolUse` hook with the matchers `Agent` and `Edit|Write|MultiEdit|NotebookEdit`. It reads the hook input from stdin.
// It refuses a dispatch (permissionDecision `deny`) when:
//   - the file `control/hold` exists;
//   - the agent and the first line of the brief (`Role: <name>`) are not permitted together (role.mjs);
//   - the call gives no `model` and the agent is not a custom agent of a role;
//   - the role does not permit the model. A line `Owner-rule: <YYYY-MM-DD>` of the brief names an owner rule that permits it;
//   - gate G1: the role is `final-review`, and the gate record of the change (`reports/<change>/gate.json`, which
//     review-gate.mjs writes) is not `pass` for the head commit of its worktree;
//   - gate G2: the role is `fixer`, `implementer`, or `plan-fix`, the brief names a Critical or Important finding, and the brief has no line
//     `Ruling-report: <file name>` that names a rulings file of the change (`reports/<change>/<change>-<step>-rulings.txt`)
//     that a ruling agent of the change wrote (the work events: a `ruling` dispatch before the file, its return not before it).
// The change of G1 and G2 is the first `#<number>` of the description of the call. The brief of G2 is the prompt and each
// file of the folder `briefs/` of the state folder that the prompt names.
// The path rule: it refuses a write of a subagent (an input with `agent_id`) unless the real path of the file is in a linked
// worktree of the repository of the `cwd` of the input, or in the folder `reports/` or `tools/` of the state folder.
// A call that the rule cannot decide passes, and the fault goes to `control/hook-errors.log`.
// The dispatch check: for a dispatch of the lead agent that no rule above refuses, it runs the check of dispatch-check.mjs.
// The brief (the prompt, then each brief file that the prompt names) gives the counts in one line:
//   Check: --stability-running <n> --stability-ready <n> [--row "<row>"]
// The hook counts the running agents itself (`runningCounts` of lead-slot-hook.mjs, with `tools/agents-lib.mjs` of the state folder).
// It sets --implementers, --total, --fable-running, and --milestone-slot from that count and ignores the values of the line.
// The answer names the count. When the library gives no count, the hook uses the values of the line.
// The line holds the options of dispatch-check.mjs. In a row, write `\"` for a `"`. The hook gives --role, --model, --owner-rule,
// --issue-number, --repo (the `cwd` of the input), and, with --row, --issue. It refuses the dispatch with the reasons on `DISPATCH no`, with a brief that has no
// such line, and with a line that is not valid. On `DISPATCH yes` the check adds the sheet row and writes the hand-off file.
// Each refusal adds one row to `hook-faults.csv` of the state folder, with the class `usage`, `correct`, `gate`, or `crash` (hook-faults.mjs).
// A subagent that starts an agent gets no check. `gates.hookCheck` of `control/limits.json` turns the check off with the value `false`.
// Else it permits the dispatch. It adds the rules of the role (`control/rules/`) to the end of the prompt with `updatedInput`,
// and returns `additionalContext`: the answer of the dispatch check, the IDs of the rules, and, for the lead agent, the due lines and the mail line.
// Gate G4: it refuses a call of `Edit`, `Write`, `MultiEdit`, or `NotebookEdit` whose file is in the control folder.
// `gates.G1`, `gates.G2`, and `gates.G4` of `control/limits.json` turn one gate off with the value `false`.
// It refuses the role `break-test` while `breakTest.enabled` of `control/limits.json` is not `true` (a missing key is off).
// Work events (work-events.mjs): after an allowed or refused dispatch it writes `dispatched` or `dispatch-refused`.
// A `PostToolUse` input for `Agent` writes `dispatched` again, with the agent id. The issue is the line `Issue: #<n>` of the brief,
// else the first `#<number>` of the description that is not after `PR`. A brief with no `Issue:` line gets a warning in `additionalContext`.
// When it finds no number, it writes a `dispatched` event with no `issue`, and no `dispatch-refused` event.
// The `dispatched` event has slot, milestone, parent, and session (see flow/scripts.md).
// An allowed PreToolUse dispatch takes the file `work/next/<issue>-<role>.json` of dispatch-check once (not older than 15 minutes) as `next`.
// A dispatch of an issue that the snapshot (`work/state.json`) shows as merged, with a running agent, or paused adds one line to `additionalContext`.
// A drain (drain-status.mjs, `control/drain.json`) in the state `active` or `past-limit` adds two rules after the hold check:
// the main thread of the outgoing session starts no agent, and a different session takes no issue that the outgoing lead owns.
// A fault of the drain read is logged, and no drain rule applies.
// At each `Agent` call of a main thread (no `agent_id`) with a `session_id`, it records the `claude` process of the session
// in `control/lead-pids.json` (drain-lib.mjs). A fault of the record goes to `control/hook-errors.log`. `WISHEM_PROC_DIR` replaces `/proc`.
// A fault of an event write goes to `control/hook-errors.log` and does not change the answer.
// The file `control/hook-off` makes it do nothing. On a crash it writes one line to `control/hook-errors.log`. It then
// permits the call, with one exception: a gate or a dispatch check that did not decide refuses the call.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { appendEvent, briefIssue, cachedMilestone, takeHandOff, textIssue, textPr } from './work-events.mjs'
import { briefHead, checkLine, issueFault } from './brief-head.mjs'
import { appendFault } from './hook-faults.mjs'
import { dispatchNote } from './work-fold.mjs'

const STATE = process.env.WISHEM_STATE_DIR ?? '/workspace/.agent/wishem'
const CONTROL = join(STATE, 'control')
const TOOLS = ['Agent', 'Task']
const WRITE_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']
const GATE_ROLES = { 'final-review': 'G1', fixer: 'G2', implementer: 'G2', 'plan-fix': 'G2' }
const PROC = process.env.WISHEM_PROC_DIR ?? '/proc'

const answer = (fields) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...fields } })
const deny = (reason, what = 'dispatch') =>
  answer({ permissionDecision: 'deny', permissionDecisionReason: `flow-hook: ${what} refused: ${reason}` })
// The refusal of the current call: `{ kind, reason }`. The main block writes its fault row after it prints the answer.
let refusal = null
/** Returns the answer of a refusal of the class `kind` and records it for the fault row. */
const refuse = (kind, reason, what = 'dispatch') => {
  refusal = { kind, reason }
  return deny(reason, what)
}
const oneLine = (error) => (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')

/** Returns the real path of a path that does not have to exist: the real path of its deepest folder that exists, and the rest. */
const realPath = (path) => {
  let head = path
  const rest = []
  while (!existsSync(head) && dirname(head) !== head) {
    rest.unshift(basename(head))
    head = dirname(head)
  }
  return join(realpathSync(head), ...rest)
}

/** Tells whether `file` is `folder` or is in it. */
const within = (folder, file) => {
  const rest = relative(folder, file)
  return rest !== '..' && !rest.startsWith(`..${sep}`) && !isAbsolute(rest)
}

/** Gate G4. Returns the answer for a call of a write tool, or `null` when the file is not in the control folder. */
const guardWrite = async (input) => {
  const path = input.tool_input?.file_path ?? input.tool_input?.notebook_path
  if (typeof path !== 'string' || path === '') throw new Error('the tool input has no file path')
  const target = resolve(typeof input.cwd === 'string' ? input.cwd : process.cwd(), path)
  const inside = [
    [CONTROL, target],
    [realPath(CONTROL), realPath(target)],
  ].some(([folder, file]) => within(folder, file))
  if (!inside || !(await import('./limits.mjs')).gateOn('G4')) return null
  return refuse(
    'gate',
    `gate G4: ${target} is in the control folder. The owner and the concierge write it. Send a \`request\` mail to the concierge. Use mail.mjs for mail and due.mjs for a due item.`,
    'write',
  )
}

/** Returns `{ top, common, linked }` of the git checkout that holds `path`, or `null`. */
const checkoutOf = (path) => {
  for (let top = path; ; top = dirname(top)) {
    const dot = join(top, '.git')
    if (existsSync(dot)) {
      if (statSync(dot).isDirectory()) return { top, common: dot, linked: false }
      const gitDir = resolve(top, /^gitdir: (.+)$/m.exec(readFileSync(dot, 'utf8'))[1])
      const pointer = join(gitDir, 'commondir')
      if (!existsSync(pointer)) return { top, common: gitDir, linked: false }
      return { top, common: resolve(gitDir, readFileSync(pointer, 'utf8').trim()), linked: true }
    }
    if (dirname(top) === top) return null
  }
}

/** The path rule of a subagent. Returns the answer of a refusal, or `null`. A call that it cannot decide passes. */
const guardSubagentWrite = (input) => {
  try {
    const path = input.tool_input?.file_path ?? input.tool_input?.notebook_path
    if (typeof input.agent_id !== 'string' || input.agent_id === '' || typeof path !== 'string' || path === '')
      return null
    const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd()
    const target = realPath(resolve(cwd, path))
    const reports = join(STATE, 'reports')
    const tools = join(STATE, 'tools')
    if ([reports, tools].some((folder) => within(realPath(folder), target))) return null
    const checkout = checkoutOf(target)
    const home = checkoutOf(realPath(cwd))
    if (checkout?.linked && (home === null || home.common === checkout.common)) return null
    return refuse(
      'correct',
      `${target} is not permitted to a subagent. Write in a linked worktree of the repository, in ${reports}/, or in ${tools}/.`,
      'write',
    )
  } catch (error) {
    logFault(error)
    return null
  }
}

const NO_CHANGE =
  'the description of the call names no change. Give `#<change>` in the description, for example `#1556 final review`.'

/** Gate G1. Returns the reason that a final-review dispatch is refused, or `null`. */
const finalReviewFault = (call, gates) => {
  const change = gates.changeNumber(call.description)
  if (change === undefined) return `gate G1 cannot decide: ${NO_CHANGE}`
  const file = gates.gateRecordFile(change)
  if (!existsSync(file))
    return `gate G1: #${change} has no gate record (${file}). Run review-gate.mjs in the worktree of the change, or start the gate runner.`
  const record = JSON.parse(readFileSync(file, 'utf8'))
  if (record.result !== 'pass')
    return `gate G1: the newest gate record of #${change} is "${record.result}" (${record.failed} failed checks). Correct the failed checks, and run review-gate.mjs again.`
  if (typeof record.worktree !== 'string' || typeof record.commit !== 'string')
    throw new Error(`the gate record ${file} has no worktree or no commit`)
  const git = spawnSync('git', ['-C', record.worktree, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
  const head = git.status === 0 ? git.stdout.trim() : ''
  if (!/^[0-9a-f]{40,}$/.test(head)) throw new Error(`git gives no head commit for ${record.worktree}`)
  return head === record.commit ?
      null
    : `gate G1: the gate record of #${change} is for the commit ${record.commit.slice(0, 8)}, and the head commit of ${record.worktree} is ${head.slice(0, 8)}. Run review-gate.mjs again.`
}

// `C4 model`, `C4 diagram`, and `C4 level` name the C4 model of docs/diagrams.md, not a finding.
const FINDING_ID = /\b(?:[A-Z]{1,3}\d*-)?[CI]-?\d+\b(?![ -](?:model|diagram|level))/g
const FINDING_WORDS = [
  [/\bCritical findings?\b/, 'a Critical finding'],
  [/\bImportant findings?\b/, 'an Important finding'],
]
const escape = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Returns the prompt and the text of each file of the folder `briefs/` that the prompt names. */
const briefText = (prompt) => {
  const named = new RegExp(`${escape(join(STATE, 'briefs'))}/[\\w.-]+`, 'g')
  const files = [...new Set((prompt.match(named) ?? []).map((file) => file.replace(/\.+$/, '')))]
  return [prompt, ...files.map((file) => readFileSync(file, 'utf8'))].join('\n')
}

/** Gate G2. Returns the reason that a dispatch of a fixer, an implementer, or a plan-fix agent is refused, or `null`. */
const fixerFault = (call, input, gates) => {
  const brief = briefText(call.prompt)
  const findings = [
    ...new Set(brief.match(FINDING_ID) ?? []),
    ...FINDING_WORDS.filter(([pattern]) => pattern.test(brief)).map(([, name]) => name),
  ]
  if (findings.length === 0) return null
  const change = gates.changeNumber(call.description)
  if (change === undefined) return `gate G2 cannot decide: ${NO_CHANGE}`
  const id = /^Ruling-report:[ \t]*(\S+)[ \t]*$/m.exec(brief)?.[1]
  if (id !== undefined && gates.rulingsFiles(change).includes(id)) return gates.rulingFileFault(change, id)
  const why =
    id === undefined ? 'gives no ruling report' : `gives the ruling report ${id}, which does not exist for #${change}`
  return `gate G2: the brief names ${findings.join(', ')}, and ${why}. Ask for a ruling (flow/rulings.md). Add the line \`Ruling-report: <file name>\` of the report of the ruling agent (${join(gates.reportFolder(change), `${change}-<step>-rulings.txt`)}) to the brief.`
}

const HOOK_OPTIONS = [
  '--agent',
  '--role',
  '--model',
  '--owner-rule',
  '--issue-number',
  '--issue',
  '--change-line',
  '--repo',
]

/** Returns the words of a `Check:` line. A word in `"` can have spaces, and `\"` in it is a `"`. Throws on a `"` with no end. */
const checkWords = (text) => {
  const words = []
  let word = null
  let quoted = false
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at]
    if (quoted && char === '\\' && (text[at + 1] === '"' || text[at + 1] === '\\')) word += text[(at += 1)]
    else if (char === '"') {
      quoted = !quoted
      word ??= ''
    } else if (!quoted && /\s/.test(char)) {
      if (word !== null) words.push(word)
      word = null
    } else word = (word ?? '') + char
  }
  if (quoted) throw new Error('quote')
  if (word !== null) words.push(word)
  return words
}

// The milestone that the issue read of the dispatch check gave, or undefined.
let checkedMilestone

// The text that a refusal by the resource log gets.
const RESOURCE_REASON = /anon memory|memory pressure|log is \d+ min old|resource log/
const CAPACITY_HINT =
  '\nRun `node nodejs/wishem/docs/flow-scripts/capacity.mjs` and read the line AGENT START. Start the agent only when that line says yes. That line does not check the free disk of /tmp; dispatch-check.mjs does.'

/** The dispatch check. Returns `{ refused }` with the reason that the dispatch is refused, or `{ line }` with the answer of the check. */
const dispatchCheck = async (call, role, models, input = {}) => {
  const brief = briefText(call.prompt)
  const found = /^[ \t]*Check:[ \t]*(.*)$/m.exec(brief)
  const issue = briefIssue(brief) ?? textIssue(call.description)
  if (found === null)
    return {
      kind: 'usage',
      refused: `dispatch check: the brief has no line Check. Start the brief with these lines:\n${briefHead(role, issue ?? '<n>')}`,
    }
  const named = briefIssue(brief)
  const other = named === undefined ? null : issueFault(brief, named)
  if (other !== null)
    return {
      kind: 'usage',
      refused: `dispatch check: the brief has the line "Issue: #${named}" and also names another issue: ${other}. Write the brief again with the lines of the brief head of the lead card, and do not copy an old brief. When the brief names another issue on purpose, put it on the line "Also: #<m>".`,
    }
  let words
  try {
    words = checkWords(found[1])
  } catch {
    return { kind: 'usage', refused: 'dispatch check: the line Check has a `"` with no end.' }
  }
  const { briefOwnerRule } = await import('./role.mjs')
  const ownerRule = briefOwnerRule(call.prompt)
  const kept = []
  for (let at = 0; at < words.length; at += 1) {
    if (HOOK_OPTIONS.includes(words[at])) {
      if (words[at + 1] !== undefined && !words[at + 1].startsWith('--')) at += 1
    } else kept.push(words[at])
  }
  if (words.includes('--for-token-use') && issue !== 1072)
    return {
      kind: 'usage',
      refused: `dispatch check: the line Check is not valid: --for-token-use is only for the issue #1072 (the brief has ${issue === undefined ? 'no issue' : `#${issue}`}).`,
    }
  const { counts: counted, reason: missing } = await runningAgents()
  const missingText =
    missing === undefined ? '' : (
      ` (no count of the running agents (tools/agents-lib.mjs: ${missing}); give --implementers and --total in the line)`
    )
  const added = missing !== undefined ? await outgoingAdded(input) : { implementation: 0, fable: 0, total: 0 }
  for (const [name, value] of [
    ['--implementers', counted?.implementation],
    ['--total', counted?.total],
    ['--fable-running', counted?.fable],
    ['--milestone-slot', counted?.milestone],
  ]) {
    const at = kept.indexOf(name)
    if (value === undefined) continue
    if (at === -1) kept.push(name, String(value))
    else kept[at + 1] = String(value)
  }
  for (const [name, value] of [
    ['--implementers', added.implementation],
    ['--total', added.total],
    ['--fable-running', added.fable],
  ]) {
    const at = kept.indexOf(name)
    if (at !== -1 && /^\d+$/.test(kept[at + 1] ?? '')) kept[at + 1] = String(Number(kept[at + 1]) + value)
  }
  const argv = [
    ...kept,
    '--role',
    role,
    '--model',
    call.model === undefined ? models[0] : String(call.model),
    ...(ownerRule === undefined || ownerRule === null ? [] : ['--owner-rule', ownerRule]),
    ...(issue === undefined ? [] : ['--issue-number', String(issue)]),
    ...(/^[ \t]*Change:[ \t]*\S/m.test(brief) ? ['--change-line'] : []),
    ...(typeof input.cwd === 'string' ? ['--repo', input.cwd] : []),
    ...(issue !== undefined && words.includes('--row') ? ['--issue', String(issue)] : []),
  ]
  const { argvFaults, dispatch } = await import('./dispatch-check.mjs')
  const faults = [
    ...HOOK_OPTIONS.filter((name) => words.includes(name)).map((name) =>
      name === '--agent' ?
        '--agent is an option that the line must not have'
      : `${name} is an option that the hook gives or that the line must not have`,
    ),
    ...argvFaults(argv).map((fault) =>
      fault === '--issue-number is missing' && issue === undefined ?
        'the brief has no line Issue: add the line "Issue: #<issue>" as the second line of the brief'
      : fault,
    ),
  ]
  if (faults.length > 0)
    return {
      kind: 'usage',
      refused: `dispatch check: the line Check is not valid: ${faults.join('; ')}.\nA valid line for the role ${role}: ${checkLine(role, { counts: missing !== undefined })}${missingText}`,
    }
  const { output, code, milestone } = dispatch(argv, { shadowLog: true })
  checkedMilestone = milestone
  const drainLine = added.line === undefined ? [] : [added.line]
  const countedLine = counted === undefined ? '' : ` (${countedText(counted)})`
  if (code === 0) return { line: `dispatch check: ${output}${countedLine}`, drainLine }
  return {
    kind: code === 2 ? 'usage' : 'correct',
    refused:
      code === 2 ?
        `dispatch check: the line Check is not valid. ${output.replace(/\s*\n\s*/g, ' ')}`
      : `dispatch check: ${output}${countedLine}${RESOURCE_REASON.test(output) ? CAPACITY_HINT : ''}`,
  }
}

// The gate that must decide the current call. A crash while it is set refuses the call.
let pending = null
/** Returns the gate of a call before the hook knows the role: G4 for a write tool, and G1 or G2 by the agent or the `Role:` line. */
const gateOf = (input) => {
  if (WRITE_TOOLS.includes(input?.tool_name)) return 'G4'
  if (!TOOLS.includes(input?.tool_name)) return null
  const call = input.tool_input ?? {}
  const role =
    Object.hasOwn(GATE_ROLES, call.subagent_type ?? '') ?
      call.subagent_type
    : /^\s*Role:[ \t]*(final-review|fixer|implementer|plan-fix)\b/.exec(
        typeof call.prompt === 'string' ? call.prompt : '',
      )?.[1]
  return role === undefined ? null : GATE_ROLES[role]
}

/**
 * The rules of a drain for one dispatch call (D5). Returns the answer of a refusal, or `null` when no rule applies.
 * A fault of the drain read is logged, and no rule applies.
 */
const drainRule = async (input, call) => {
  try {
    const { applies, DRAIN_CARD_FILE, drainStatus } = await import('./drain-status.mjs')
    const status = drainStatus({ proc: PROC })
    const session = typeof input.session_id === 'string' ? input.session_id : undefined
    if (!applies(status)) {
      const ended = status ? undefined : (await import('./drain-lib.mjs')).endedSession({ proc: PROC })
      if (ended === undefined || session !== ended || input.agent_id !== undefined) return null
      return refuse(
        'correct',
        `drain: this session (${session}) is the outgoing lead. It starts no agent. Follow the drain card: ${DRAIN_CARD_FILE}.`,
      )
    }
    if (session === status.drain.session) {
      if (input.agent_id !== undefined) return null
      return refuse(
        'correct',
        `drain: this session (${session}) is the outgoing lead. It starts no agent. Follow the drain card: ${DRAIN_CARD_FILE}.`,
      )
    }
    const issue =
      briefIssue(typeof call?.prompt === 'string' ? briefText(call.prompt) : '') ?? textIssue(call?.description)
    if (issue === undefined) return null
    const claim = status.claims.find((entry) => entry.issue === issue)
    if (claim === undefined && !status.lands.includes(issue)) return null
    const who = claim?.id ? `agent ${claim.id}` : 'land run'
    return refuse('correct', `drain: #${issue} is owned by the outgoing lead (${who}). Wait for its handover mail.`)
  } catch (error) {
    logFault(error)
    return null
  }
}

/** Records the `claude` process of the session of a main-thread `Agent` call. Never throws: a fault goes to the log. */
const recordLead = async (input) => {
  try {
    if (input.hook_event_name === 'PostToolUse' || !TOOLS.includes(input.tool_name)) return
    if (input.agent_id !== undefined || typeof input.session_id !== 'string' || input.session_id === '') return
    if (existsSync(join(CONTROL, 'hook-off'))) return
    ;(await import('./drain-lib.mjs')).recordLeadPid(input.session_id, { proc: PROC })
  } catch (error) {
    logFault(error)
  }
}

/** Returns the "counted: ..." text of the hook answer. */
const countedText = (counts) =>
  `counted: implementers ${counts.implementation}, total ${counts.total}, fable ${counts.fable}, milestone slot ${counts.milestone}; the counts of the line Check are ignored`

/**
 * Returns the counts of the running agents from `tools/agents-lib.mjs` of the state folder (`runningCounts` of lead-slot-hook.mjs),
 * or `{ reason }` when the library gives no count. Each fault is logged.
 */
const runningAgents = async () => {
  try {
    const { runningCounts } = await import('./lead-slot-hook.mjs')
    const { scanAgents, slotView } = await import(pathToFileURL(join(STATE, 'tools', 'agents-lib.mjs')).href)
    const { agents, error } = scanAgents()
    if (error) throw new Error(error)
    return { counts: runningCounts({ agents, slotView }) }
  } catch (error) {
    logFault(error)
    return { reason: oneLine(error) }
  }
}

/**
 * The counts of the live agents of the outgoing lead for a dispatch of a different session during a drain that applies (D6).
 * Returns `{ implementation, fable, total, line }`. The counts are 0 and `line` is `undefined` in each other case.
 */
const outgoingAdded = async (input) => {
  const none = { implementation: 0, fable: 0, total: 0 }
  try {
    const { applies, drainStatus, outgoingCounts } = await import('./drain-status.mjs')
    const status = drainStatus({ proc: PROC })
    if (!applies(status) || input.session_id === status.drain.session) return none
    const { limits } = (await import('./limits.mjs')).loadLimits()
    const counts = outgoingCounts(status, limits)
    return {
      ...counts,
      line: `drain: added the agents of the outgoing lead: implementers +${counts.implementation}, fable +${counts.fable}, total +${counts.total}`,
    }
  } catch (error) {
    logFault(error)
    return none
  }
}

/** Returns the answer of the hook for one hook input, or `null` when the hook does nothing. */
const decide = async (input) => {
  if (existsSync(join(CONTROL, 'hook-off'))) return null
  if (input.hook_event_name === 'PostToolUse') return null
  pending = gateOf(input)
  if (WRITE_TOOLS.includes(input.tool_name)) {
    const gate = await guardWrite(input)
    pending = null
    const result = gate ?? guardSubagentWrite(input)
    return result
  }
  if (!TOOLS.includes(input.tool_name)) return null
  const lib = await import('./control-lib.mjs')
  if (lib.switchOn('hold'))
    return refuse(
      'correct',
      'the file control/hold exists. Start no agent until the owner or the concierge removes the hold.',
    )
  const drained = await drainRule(input, input.tool_input)
  if (drained !== null) return drained
  const { AGENT_ROLES, ROLE_MODELS, briefOwnerRule, dispatchRole, modelFault, roleFault, roleSource } =
    await import('./role.mjs')
  const call = input.tool_input
  if (typeof call?.prompt !== 'string') throw new Error('the tool input has no prompt')
  const who = { agent: call.subagent_type, brief: call.prompt }
  const fault = roleFault(who)
  if (fault !== null) return refuse('usage', fault)
  const role = dispatchRole(who)
  if (call.model === undefined) {
    if (!AGENT_ROLES.includes(call.subagent_type))
      return refuse(
        'usage',
        `the call gives no model. Give \`model\` on the Agent call (role ${role}: ${ROLE_MODELS[role].join(', ')}).`,
      )
  } else {
    const wrong = modelFault(role, String(call.model), briefOwnerRule(call.prompt), roleSource(who))
    if (wrong !== null) return refuse('usage', wrong)
  }
  if (role === 'break-test' && !(await import('./limits.mjs')).breakTestOn())
    return refuse(
      'correct',
      'the role break-test is off. Start no break-test until the owner sets `breakTest.enabled` of control/limits.json to true.',
    )
  pending = GATE_ROLES[role] ?? null
  if (pending !== null && (await import('./limits.mjs')).gateOn(pending)) {
    const gates = await import('./gates.mjs')
    const refused = pending === 'G1' ? finalReviewFault(call, gates) : fixerFault(call, input, gates)
    if (refused !== null) return refuse(refused.endsWith(NO_CHANGE) ? 'usage' : 'gate', refused)
  }
  pending = null
  // The check is the last step that can refuse: it adds the sheet row.
  let checked = null
  let drainLines = []
  const isLead = input.agent_id === undefined
  const logger = isLead ? (await import('./logger-check.mjs')).ensureLogger() : ''
  if (isLead && (await import('./limits.mjs')).gateOn('hookCheck')) {
    pending = 'hookCheck'
    const result = await dispatchCheck(call, role, ROLE_MODELS[role], input)
    if (result.refused !== undefined)
      return refuse(
        result.kind,
        logger === '' ?
          result.refused
        : `${result.refused}. ${logger}${logger.startsWith('RESOURCE LOG started') ? ' Dispatch again in about 10 s.' : ''}`,
      )
    checked = result.line
    drainLines = result.drainLine
    pending = null
  }
  const block = lib.briefBlock(role)
  const ids = lib.rulesFor('brief', role).map((rule) => rule.meta.id)
  const prompt = block === '' || call.prompt.includes(block) ? call.prompt : `${call.prompt.trimEnd()}\n\n${block}\n`
  const lines = [
    ...(checked === null ? [] : [checked]),
    ...drainLines,
    ids.length === 0 ?
      `rules added for the role ${role}: none`
    : `rules added for the role ${role}: ${ids.join(' ')} (${Buffer.byteLength(block)} bytes)`,
  ]
  // The due lines and the mail are for the lead agent, not for a subagent that starts an agent.
  if (input.agent_id === undefined) {
    lines.push(...(await import('./due.mjs')).dueLines(true))
    if (logger !== '') lines.push(logger)
    const mail = (await import('./mail-lib.mjs')).mailLine('lead')
    if (mail !== '') lines.push(mail)
  }
  return answer({
    permissionDecision: 'allow',
    updatedInput: { ...call, prompt },
    additionalContext: lines.join('\n'),
  })
}

const NO_ISSUE_WARNING =
  'warning: the brief has no line `Issue: #<n>` next to the `Role:` line. Add it. The work events need it.'
const logFault = (error) => {
  try {
    mkdirSync(CONTROL, { recursive: true })
    appendFileSync(join(CONTROL, 'hook-errors.log'), `${new Date().toISOString()} flow-hook: ${oneLine(error)}\n`)
  } catch {}
}

/**
 * Returns the agent id in the response of an `Agent` call, or `undefined`.
 * Reads the field `agentId`, or a line of the result text that starts with `agentId:`. Never reads the field `prompt`.
 */
const agentIdOf = (response) => {
  if (typeof response?.agentId === 'string' && response.agentId !== '') return response.agentId
  const content = typeof response === 'string' ? response : response?.content
  const texts =
    typeof content === 'string' ? [content]
    : Array.isArray(content) ? content.map((c) => c?.text)
    : []
  for (const text of texts) {
    const found = typeof text === 'string' ? /^[ \t]*agentId:[ \t]*(\w+)/m.exec(text) : null
    if (found !== null) return found[1]
  }
  return undefined
}

const GH_TIMEOUT_MS = 3000

/**
 * Returns the milestone number of an issue: from the issue read of the dispatch check, else from the cache of GitHub data,
 * else (only on `PostToolUse`) from one REST call. `undefined` when unknown.
 */
const milestoneOf = (issue, tokenUse, post) => {
  const cached = checkedMilestone ?? cachedMilestone(STATE, issue, tokenUse)
  if (cached !== undefined || !post || issue === undefined || process.env.WISHEM_NO_GITHUB) return cached
  try {
    const out = execFileSync(
      'gh',
      ['api', `repos/twin-digital/opus/issues/${issue}`, '--jq', '.milestone.number // empty'],
      {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: GH_TIMEOUT_MS,
        killSignal: 'SIGKILL',
      },
    )
    return /^\d+$/.test(out.trim()) ? Number(out.trim()) : undefined
  } catch {
    return undefined
  }
}

/** Returns the modes of the line `Check:` of a brief that give the slot: `{ forTokenUse, delegation }`. */
const checkModes = (brief) => {
  const found = /^[ \t]*Check:[ \t]*(.*)$/m.exec(brief)
  let words = []
  try {
    words = found === null ? [] : checkWords(found[1])
  } catch {}
  return { forTokenUse: words.includes('--for-token-use'), delegation: words.includes('--delegation') }
}

/** Writes the work event of the hook input, and adds the warning to the answer. Never throws: a fault goes to the log. */
const noteDispatch = async (input, result) => {
  try {
    if (!TOOLS.includes(input?.tool_name) || existsSync(join(CONTROL, 'hook-off'))) return result
    const call = input.tool_input
    if (typeof call?.prompt !== 'string') return result
    const post = input.hook_event_name === 'PostToolUse'
    const decision = result?.hookSpecificOutput?.permissionDecision
    if (!post && decision !== 'allow' && decision !== 'deny') return result
    const brief = briefText(call.prompt)
    const named = briefIssue(brief)
    const issue = named ?? textIssue(call.description)
    const agent = post ? agentIdOf(input.tool_response) : undefined
    if (post && agent === undefined) throw new Error('the PostToolUse input has no agent id')
    const refused = decision === 'deny'
    if (issue !== undefined || !refused) {
      const { dispatchRole, slotKind } = await import('./role.mjs')
      const role = dispatchRole({ agent: call.subagent_type, brief: call.prompt })
      const parent = typeof input.agent_id === 'string' && input.agent_id !== '' ? input.agent_id : null
      const modes = checkModes(brief)
      let next
      if (!post && decision === 'allow' && issue !== undefined) {
        try {
          next = takeHandOff(STATE, issue, role)
        } catch (error) {
          logFault(error)
        }
      }
      appendEvent(STATE, {
        ev: refused ? 'dispatch-refused' : 'dispatched',
        issue,
        pr: textPr(call.description),
        milestone: issue === undefined && !modes.forTokenUse ? undefined : milestoneOf(issue, modes.forTokenUse, post),
        slot: slotKind({ role, parent, ...modes }),
        agent,
        parent,
        session: typeof input.session_id === 'string' && input.session_id !== '' ? input.session_id : undefined,
        tool_use_id: typeof input.tool_use_id === 'string' && input.tool_use_id !== '' ? input.tool_use_id : undefined,
        role,
        model: call.model === undefined ? undefined : String(call.model),
        next,
        why: refused ? result.hookSpecificOutput.permissionDecisionReason : undefined,
        by: 'flow-hook',
      })
    }
    if (result === null) return result
    let note = null
    if (!post && decision === 'allow' && issue !== undefined) {
      try {
        note = dispatchNote(JSON.parse(readFileSync(join(STATE, 'work', 'state.json'), 'utf8')), issue)
      } catch {}
    }
    const warning = named === undefined ? NO_ISSUE_WARNING : null
    if (note === null && warning === null) return result
    const output = result.hookSpecificOutput
    return {
      hookSpecificOutput: {
        ...output,
        additionalContext: [output.additionalContext, note, warning].filter(Boolean).join('\n'),
      },
    }
  } catch (error) {
    logFault(error)
    return result
  }
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  await recordLead(input)
  const result = await noteDispatch(input, await decide(input))
  if (result !== null) console.log(JSON.stringify(result))
  if (refusal !== null) appendFault(STATE, { hook: 'flow-hook', ...refusal })
} catch (error) {
  logFault(error)
  if (pending !== null) {
    let on = true
    try {
      on = (await import('./limits.mjs')).gateOn(pending)
    } catch {}
    const what = pending === 'G4' ? 'write' : 'dispatch'
    if (on) {
      const reason = `gate ${pending} cannot decide: ${oneLine(error)}`
      console.log(JSON.stringify(deny(reason, what)))
      appendFault(STATE, { hook: 'flow-hook', kind: 'crash', reason })
    }
  }
}
