// The hook dispatcher: reads the rule table hook-rules.json, selects the rules of a hook input, and merges their results.
// See openspec/specs/wishem/flow/hook-dispatch.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** @typedef {{ id: string, event: string, match?: string, script: string, timeout: number }} Rule */
/**
 * @typedef {{ rule: Rule, code: number | null, signal: string | null, stdout: string, stderr: string,
 *   timedOut: boolean, error?: Error }} RuleResult
 */
/**
 * @typedef {{ kind: 'none' | 'text' | 'block', result: RuleResult }
 *   | { kind: 'json', result: RuleResult, value: Record<string, unknown> }
 *   | { kind: 'fault', result: RuleResult, message: string }} Classified
 */
/** @typedef {{ stdout: string, stderr: string, code: 0 | 2 }} Output */

const KEY_FIELDS = new Map([
  ['PreToolUse', 'tool_name'],
  ['PostToolUse', 'tool_name'],
  ['SessionStart', 'source'],
  ['PreCompact', 'trigger'],
])
const MAX_TIMEOUT = 25
const MAX_MESSAGE = 200
const TEXT_EVENTS = new Set(['SessionStart', 'UserPromptSubmit'])
const DECISIONS = ['deny', 'ask', 'allow']

const compiles = (match) => {
  if (typeof match !== 'string') return false
  try {
    new RegExp(match)
    return true
  } catch {
    return false
  }
}

const rowFault = (rule, ids) => {
  if (rule === null || typeof rule !== 'object' || Array.isArray(rule)) return 'not an object'
  const { id, event, match, script, timeout } = rule
  if (typeof id !== 'string' || id === '') return 'missing id'
  if (ids.has(id)) return `duplicate id ${id}`
  if (typeof event !== 'string' || event === '') return 'missing event'
  if (typeof script !== 'string' || !/^(flow|state):./.test(script)) return 'script has no flow: or state: path'
  if (match !== undefined && !compiles(match)) return 'match does not compile'
  if (match !== undefined && !KEY_FIELDS.has(event)) return `match on ${event}, which has no key field`
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > MAX_TIMEOUT)
    return `timeout is not an integer from 1 to ${MAX_TIMEOUT}`
}

/**
 * Reads and checks the rule table. Throws an `Error` with the row number (from 1) for a bad row.
 * @param {string} file
 * @returns {Rule[]}
 */
export const loadRules = (file) => {
  const rules = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(rules)) throw new Error('hook rules: the table is not an array')
  const ids = new Set()
  rules.forEach((rule, index) => {
    const fault = rowFault(rule, ids)
    if (fault) throw new Error(`hook rules: row ${index + 1}: ${fault}`)
    ids.add(rule.id)
  })
  return rules
}

/**
 * Gives the rules of the event of `input` whose `match` applies, in table order.
 * @param {Rule[]} rules
 * @param {Record<string, unknown>} input
 */
export const selectRules = (rules, input) => {
  const value = input[KEY_FIELDS.get(input.hook_event_name)]
  return rules.filter(
    ({ event, match }) =>
      event === input.hook_event_name &&
      (match === undefined || (typeof value === 'string' && new RegExp(`^(?:${match})$`).test(value))),
  )
}

/**
 * Gives the path of the script of a rule. An absolute path stays.
 * @param {Rule} rule
 * @param {{ table: string, state: string }} dirs the folder of the table file and the state folder
 */
export const scriptPath = ({ script }, dirs) => {
  const colon = script.indexOf(':')
  const root = script.slice(0, colon) === 'flow' ? dirs.table : dirs.state
  return resolve(root, script.slice(colon + 1))
}

const faultCause = ({ rule, code, signal, timedOut, error }) => {
  if (error) return `spawn ${error.message}`
  if (timedOut) return `timeout ${rule.timeout} s`
  if (signal) return `signal ${signal}`
  if (code !== 0 && code !== 2) return `exit ${code}`
}

const fault = (result, cause) => {
  const lines = result.stderr.split('\n')
  const line = (lines.find((l) => /^\w*Error\b/.test(l)) ?? lines[0]).trimEnd()
  const message = (line ? `${cause}: ${line}` : cause).slice(0, MAX_MESSAGE)
  return { kind: 'fault', result, message }
}

/**
 * Gives the kind of the result of one rule.
 * @param {RuleResult} result
 * @returns {Classified}
 */
export const classify = (result) => {
  const cause = faultCause(result)
  if (cause) return fault(result, cause)
  if (result.code === 2) return { kind: 'block', result }
  const stdout = result.stdout.trim()
  if (stdout === '') return { kind: 'none', result }
  if (!stdout.startsWith('{')) return { kind: 'text', result }
  try {
    return { kind: 'json', result, value: JSON.parse(stdout) }
  } catch {
    return fault(result, 'bad JSON')
  }
}

const join = (values) =>
  values
    .filter((value) => value !== undefined)
    .map((value) => String(value).trimEnd())
    .filter((value) => value !== '')
    .join('\n')

// The first value of each key wins.
const firstValues = (objects) => Object.assign({}, ...objects.toReversed())

const mergeSpecific = (event, specifics, texts) => {
  const merged = firstValues(specifics)
  delete merged.permissionDecision
  delete merged.permissionDecisionReason
  delete merged.additionalContext
  merged.hookEventName = event
  const decision = DECISIONS.find((name) => specifics.some((s) => s.permissionDecision === name))
  if (decision) {
    merged.permissionDecision = decision
    const reason = join(
      specifics.filter((s) => s.permissionDecision === decision).map((s) => s.permissionDecisionReason),
    )
    if (reason) merged.permissionDecisionReason = reason
  }
  const context = join([...specifics.map((s) => s.additionalContext), ...texts])
  if (context) merged.additionalContext = context
  return merged
}

const mergeValues = (event, values, texts) => {
  const merged = firstValues(values)
  const specifics = values.map((v) => v.hookSpecificOutput).filter(Boolean)
  if (specifics.length > 0 || texts.length > 0) merged.hookSpecificOutput = mergeSpecific(event, specifics, texts)
  const blocks = values.filter((v) => v.decision === 'block')
  if (blocks.length > 0) {
    merged.decision = 'block'
    delete merged.reason
    const reason = join(blocks.map((v) => v.reason))
    if (reason) merged.reason = reason
  }
  if (values.some((v) => v.continue === false)) merged.continue = false
  const messages = join(values.map((v) => v.systemMessage))
  if (messages) merged.systemMessage = messages
  const suppress = values.filter((v) => v.suppressOutput !== undefined)
  if (suppress.length > 0) merged.suppressOutput = suppress.every((v) => v.suppressOutput === true)
  return merged
}

const refusals = ({ hookSpecificOutput: specific, decision, reason }) => [
  specific?.permissionDecision === 'deny' ? specific.permissionDecisionReason : undefined,
  decision === 'block' ? reason : undefined,
]

/**
 * Gives the one output of the results of the rules of `event`. `items` are in table order and hold no fault.
 * @param {string} event
 * @param {Classified[]} items
 * @returns {Output}
 */
export const mergeResults = (event, items) => {
  const active = items.filter(({ kind }) => kind !== 'none')
  if (active.length === 0) return { stdout: '', stderr: '', code: 0 }
  if (active.length === 1) {
    const { stdout, stderr, code } = active[0].result
    return { stdout, stderr, code }
  }
  const values = active.filter(({ kind }) => kind === 'json').map(({ value }) => value)
  const blocks = active.filter(({ kind }) => kind === 'block').map(({ result }) => result.stderr)
  if (blocks.length > 0) return { stdout: '', stderr: join([...blocks, ...values.flatMap(refusals)]), code: 2 }
  const texts = active.filter(({ kind }) => kind === 'text').map(({ result }) => result.stdout)
  if (values.length === 0) return { stdout: join(texts), stderr: '', code: 0 }
  const merged = mergeValues(event, values, TEXT_EVENTS.has(event) ? texts : [])
  return { stdout: JSON.stringify(merged), stderr: '', code: 0 }
}
