#!/usr/bin/env node
// The dispatch hook: a `PreToolUse` hook of the lead session with the matcher `Agent`. It reads the hook input from stdin.
// It refuses a dispatch (permissionDecision `deny`) when:
//   - the file `control/hold` exists;
//   - the agent and the first line of the brief (`Role: <name>`) are not permitted together (role.mjs);
//   - the call gives no `model` and the agent is not a custom agent of a role;
//   - the role does not permit the model. A line `Owner-rule: <YYYY-MM-DD>` of the brief names an owner rule that permits it.
// Else it permits the dispatch. It adds the rules of the role (`control/rules/`) to the end of the prompt with `updatedInput`,
// and returns `additionalContext`: the IDs of the rules, and, for the lead agent, the due lines and the mail line.
// The file `control/hook-off` makes it do nothing. On a crash it permits the call and writes one line to `control/hook-errors.log`.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const CONTROL = join(process.env.WISHEM_STATE_DIR ?? '/workspace/.agent/wishem', 'control')
const TOOLS = ['Agent', 'Task']

const answer = (fields) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...fields } })
const deny = (reason) =>
  answer({ permissionDecision: 'deny', permissionDecisionReason: `flow-hook: dispatch refused: ${reason}` })

/** Returns the answer of the hook for one hook input, or `null` when the hook does nothing. */
const decide = async (input) => {
  if (!TOOLS.includes(input.tool_name)) return null
  const lib = await import('./control-lib.mjs')
  if (lib.switchOn('hook-off')) return null
  if (lib.switchOn('hold'))
    return deny('the file control/hold exists. Start no agent until the owner or the concierge removes the hold.')
  const { AGENT_ROLES, ROLE_MODELS, briefOwnerRule, dispatchRole, modelFault, roleFault } = await import('./role.mjs')
  const call = input.tool_input
  if (typeof call?.prompt !== 'string') throw new Error('the tool input has no prompt')
  const who = { agent: call.subagent_type, brief: call.prompt }
  const fault = roleFault(who)
  if (fault !== null) return deny(fault)
  const role = dispatchRole(who)
  if (call.model === undefined) {
    if (!AGENT_ROLES.includes(call.subagent_type))
      return deny(
        `the call gives no model. Give \`model\` on the Agent call (role ${role}: ${ROLE_MODELS[role].join(', ')}).`,
      )
  } else {
    const wrong = modelFault(role, String(call.model), briefOwnerRule(call.prompt))
    if (wrong !== null) return deny(wrong)
  }
  const block = lib.briefBlock(role)
  const ids = lib.rulesFor('brief', role).map((rule) => rule.meta.id)
  const prompt = block === '' || call.prompt.includes(block) ? call.prompt : `${call.prompt.trimEnd()}\n\n${block}\n`
  const lines = [
    ids.length === 0 ?
      `rules added for the role ${role}: none`
    : `rules added for the role ${role}: ${ids.join(' ')} (${Buffer.byteLength(block)} bytes)`,
  ]
  // The due lines and the mail are for the lead agent, not for a subagent that starts an agent.
  if (input.agent_id === undefined) {
    lines.push(...(await import('./due.mjs')).dueLines(true))
    const mail = (await import('./mail-lib.mjs')).mailLine('lead')
    if (mail !== '') lines.push(mail)
  }
  return answer({
    permissionDecision: 'allow',
    updatedInput: { ...call, prompt },
    additionalContext: lines.join('\n'),
  })
}

try {
  const result = await decide(JSON.parse(readFileSync(0, 'utf8')))
  if (result !== null) console.log(JSON.stringify(result))
} catch (error) {
  try {
    mkdirSync(CONTROL, { recursive: true })
    const text = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
    appendFileSync(join(CONTROL, 'hook-errors.log'), `${new Date().toISOString()} flow-hook: ${text}\n`)
  } catch {}
}
