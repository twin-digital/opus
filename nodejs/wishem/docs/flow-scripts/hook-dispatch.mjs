// The hook dispatcher: reads the rule table hook-rules.json, selects the rules of a hook input, and merges their results.
// Usage: node hook-dispatch.mjs < hook-input.json. It exits with code 0 or 2. `WISHEM_HOOK_RULES` replaces the table file.
// The fault of a rule goes to `hook-faults.csv` and `control/hook-errors.log`. A fault of the dispatcher permits the call.
// See openspec/specs/wishem/flow/hook-dispatch.
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join as joinPath, resolve } from 'node:path'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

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
const CLOSE_WAIT_MS = 200
const STOP_SIGNALS = ['SIGTERM', 'SIGINT', 'SIGHUP']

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

// The PID of each rule that runs. Each rule leads its own process group.
const running = new Set()

const killGroup = (pid) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {}
}

/**
 * Runs the script of one rule with `raw` on standard input. At the timeout of the rule, it kills the process group.
 * @param {Rule} rule
 * @param {string} path
 * @param {string} raw
 * @returns {Promise<RuleResult>}
 */
export const runRule = (rule, path, raw) =>
  new Promise((done) => {
    const result = { rule, code: null, signal: null, stdout: '', stderr: '', timedOut: false }
    let child
    try {
      child = spawn(process.execPath, [path], { cwd: process.cwd(), env: process.env, detached: true })
    } catch (error) {
      done({ ...result, error })
      return
    }
    child.on('error', (error) => done({ ...result, error }))
    if (child.pid === undefined) return
    running.add(child.pid)
    for (const name of ['stdout', 'stderr']) {
      child[name].setEncoding('utf8').on('data', (text) => (result[name] += text))
    }
    // A rule can end before it reads its input.
    child.stdin.on('error', () => {})
    child.stdin.end(raw)
    const limit = setTimeout(() => {
      result.timedOut = true
      killGroup(child.pid)
    }, rule.timeout * 1000)
    child.on('exit', (code, signal) => {
      clearTimeout(limit)
      running.delete(child.pid)
      const finish = () => {
        clearTimeout(wait)
        for (const stream of child.stdio) stream?.destroy()
        done({ ...result, code, signal })
      }
      // A child of the rule can keep a pipe open.
      const wait = setTimeout(finish, CLOSE_WAIT_MS)
      child.on('close', finish)
    })
  })

const logFault = (state, text) => {
  try {
    const folder = joinPath(state, 'control')
    mkdirSync(folder, { recursive: true })
    appendFileSync(joinPath(folder, 'hook-errors.log'), `${new Date().toISOString()} hook-dispatch: ${text}\n`)
  } catch {}
}

/**
 * Runs the rules of one hook input at the same time, records each fault, and merges the other results.
 * Throws on an input or a table that it cannot read.
 * @param {string} raw
 * @param {{ table: string, state: string }} opts the table file and the state folder
 * @returns {Promise<Output>}
 */
export const dispatch = async (raw, { table, state }) => {
  const input = JSON.parse(raw)
  if (typeof input?.hook_event_name !== 'string') throw new Error('hook_event_name is missing')
  const dirs = { table: dirname(table), state }
  const rules = selectRules(loadRules(table), input)
  const results = await Promise.all(rules.map((rule) => runRule(rule, scriptPath(rule, dirs), raw)))
  const items = results.map(classify)
  for (const { kind, result, message } of items) {
    if (kind !== 'fault') continue
    const reason = `${result.rule.id}: ${message}`
    appendFault(state, { hook: 'hook-dispatch', kind: 'crash', reason })
    logFault(state, reason)
  }
  return mergeResults(
    input.hook_event_name,
    items.filter(({ kind }) => kind !== 'fault'),
  )
}

const readStdin = async () => {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

if (isMain(import.meta.url)) {
  for (const signal of STOP_SIGNALS) {
    process.on(signal, () => {
      running.forEach(killGroup)
      process.exit(0)
    })
  }
  try {
    const table = process.env.WISHEM_HOOK_RULES ?? joinPath(import.meta.dirname, 'hook-rules.json')
    const { stdout, stderr, code } = await dispatch(await readStdin(), { table, state: STATE_DIR })
    process.stdout.write(stdout)
    process.stderr.write(stderr)
    process.exitCode = code
  } catch (error) {
    logFault(STATE_DIR, String(error?.message ?? error).replaceAll(/\s+/g, ' '))
  }
}
