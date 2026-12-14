// The hook dispatcher: reads the rule table hook-rules.json and selects the rules of a hook input.
// See openspec/specs/wishem/flow/hook-dispatch.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** @typedef {{ id: string, event: string, match?: string, script: string, timeout: number }} Rule */

const KEY_FIELDS = new Map([
  ['PreToolUse', 'tool_name'],
  ['PostToolUse', 'tool_name'],
  ['SessionStart', 'source'],
  ['PreCompact', 'trigger'],
])
const MAX_TIMEOUT = 25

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
