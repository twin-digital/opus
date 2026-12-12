import type { AgentProblem } from '../wishes/wish-list.js'
import type { AdapterResult } from './types.js'

/**
 * A step that one line of the standard output of the Claude command gives. A `stop` step ends the run with its
 * problem.
 */
export type StreamStep =
  | { type: 'tool'; name: string }
  | { type: 'turn'; id: string; outputTokens?: number; inputTokens?: number; tools?: readonly string[] }
  | { type: 'usage'; apiMs?: number; turns?: number; outputTokens?: number }
  | { type: 'stop'; problem: AgentProblem }

/**
 * The reader of the stream of `claude -p --output-format stream-json`. It reads one line at a time, gives the steps of
 * the line, and gives the end of the run from the exit of the process.
 */
export interface ClaudeStream {
  line(text: string): StreamStep[]
  finish(exit: { code: number | null; stderr: string }): AdapterResult
}

const TOOL_PREFIX = 'mcp__wishem__'
const SERVER = 'wishem'
const MAX_TEXT = 300
const INPUT_PARTS = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'] as const

const NOT_LOGGED_IN =
  'The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.'
const NO_TOOL_SERVER = 'The agent could not connect to the tool server of the workbench, so the wish did not start.'
const NO_INIT = 'The Claude command sent no init message, so the wish did not start.'
const NO_CREDITS = 'The Claude command has no credits left. Add credits, and send the wish again.'

const NOT_LOGGED_IN_TEXT = /Not logged in|Login expired|Invalid API key/i
const USAGE_LIMIT_TEXT = /usage limit|rate limit|Credit balance/i

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

const asText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

const asCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined

const notLoggedIn = (): AgentProblem => ({ code: 'not-logged-in', message: NOT_LOGGED_IN })

const notAllowed = (names: readonly string[]): AgentProblem => ({
  code: 'tools-not-allowed',
  message: `The Claude command gave the agent the tools ${names.join(', ')}, which are not tools of Wishem, so the wish did not start.`,
})

const usageLimit = (resetsAt?: unknown): AgentProblem => {
  const time = typeof resetsAt === 'number' ? new Date(resetsAt < 1e12 ? resetsAt * 1000 : resetsAt) : undefined
  const when =
    time === undefined || Number.isNaN(time.getTime()) ?
      'when the limit resets'
    : `after the limit resets at ${time.toISOString().replace(/\.\d{3}Z$/, 'Z')}`
  return { code: 'usage-limit', message: `The Claude command reached a usage limit. Send the wish again ${when}.` }
}

const failed = (text: string): AgentProblem => ({
  code: 'failed',
  message: `The Claude command failed: ${text.slice(0, MAX_TEXT)}.`,
})

const firstLine = (text: string): string | undefined =>
  text
    .split('\n')
    .find((line) => line.trim() !== '')
    ?.trim()

const lastLine = (text: string): string | undefined =>
  text
    .split('\n')
    .findLast((line) => line.trim() !== '')
    ?.trim()

/**
 * The names that the `init` message gives and that the guard refuses: tools first, then servers.
 */
const refusedNames = (init: Json): string[] | undefined => {
  const { tools, mcp_servers: servers } = init
  if (!Array.isArray(tools) || !Array.isArray(servers)) {
    return undefined
  }
  const names = (value: unknown): string => asText(value) ?? '?'
  const badTools = tools.map((tool) => names(tool)).filter((name) => !name.startsWith(TOOL_PREFIX))
  const badServers = servers
    .map((server) => names(isObject(server) ? server.name : undefined))
    .filter((name) => name !== SERVER)
  return [...badTools, ...badServers]
}

const guardInit = (init: Json): AgentProblem | undefined => {
  const refused = refusedNames(init)
  if (refused === undefined) {
    return { code: 'no-tool-server', message: NO_TOOL_SERVER }
  }
  if (refused.length > 0) {
    return notAllowed(refused)
  }
  const servers = init.mcp_servers as unknown[]
  const status = servers.map((server) => (isObject(server) ? server.status : undefined))
  // The status pending is allowed: the server may still connect when `init` is written.
  const ok = status.length === 1 && (status[0] === 'connected' || status[0] === 'pending')
  return ok ? undefined : { code: 'no-tool-server', message: NO_TOOL_SERVER }
}

const knownError = (error: unknown): { problem?: AgentProblem; forced?: boolean } => {
  switch (error) {
    case 'authentication_failed':
      return { problem: notLoggedIn() }
    case 'rate_limit':
    case 'billing_error':
      return { problem: usageLimit() }
    case 'oauth_org_not_allowed':
      return { forced: true }
    default:
      return {}
  }
}

/**
 * Makes the reader of a stream. The rules are in the spec `wishem/agent/claude-adapter` and in D9 of the design.
 */
export const createClaudeStream = (): ClaudeStream => {
  let initSeen = false
  let stopped: AgentProblem | undefined
  let known: AgentProblem | undefined
  let forcedFailed = false
  let resultLine: Json | undefined

  const stop = (problem: AgentProblem): StreamStep[] => {
    stopped = problem
    return [{ type: 'stop', problem }]
  }

  const onAssistant = (message: Json): StreamStep[] => {
    const steps: StreamStep[] = []
    const error = knownError(message.error)
    known ??= error.problem
    forcedFailed ||= error.forced === true
    const body = message.message
    const content = isObject(body) && Array.isArray(body.content) ? (body.content as unknown[]) : []
    const id = isObject(body) ? asText(body.id) : undefined
    const usage = isObject(body) && isObject(body.usage) ? body.usage : undefined
    const outputTokens = asCount(usage?.output_tokens)
    const parts = INPUT_PARTS.map((key) => asCount(usage?.[key]))
    const inputTokens =
      parts.every((part) => part === undefined) ? undefined : (
        parts.reduce<number>((total, part) => total + (part ?? 0), 0)
      )
    const turnIndex = steps.length
    if (id !== undefined) {
      steps.push({ type: 'turn', id, ...(outputTokens === undefined ? {} : { outputTokens }) })
    }
    const tools: string[] = []
    for (const block of content) {
      if (!isObject(block) || block.type !== 'tool_use') {
        continue
      }
      const name = asText(block.name) ?? '?'
      if (!name.startsWith(TOOL_PREFIX)) {
        return [...steps, ...stop(notAllowed([name]))]
      }
      tools.push(name.slice(TOOL_PREFIX.length))
      steps.push({ type: 'tool', name: name.slice(TOOL_PREFIX.length) })
    }
    const turn = steps[turnIndex]
    if (id !== undefined && turn.type === 'turn') {
      steps[turnIndex] = {
        ...turn,
        ...(inputTokens === undefined ? {} : { inputTokens }),
        ...(tools.length === 0 ? {} : { tools }),
      }
    }
    return steps
  }

  const usageStep = (message: Json): StreamStep => {
    const apiMs = asCount(message.duration_api_ms)
    const turns = asCount(message.num_turns)
    const outputTokens = asCount(isObject(message.usage) ? message.usage.output_tokens : undefined)
    return {
      type: 'usage',
      ...(apiMs === undefined ? {} : { apiMs }),
      ...(turns === undefined ? {} : { turns }),
      ...(outputTokens === undefined ? {} : { outputTokens }),
    }
  }

  const onRateLimit = (message: Json): void => {
    const info = isObject(message.rate_limit_info) ? message.rate_limit_info : {}
    if (info.status !== 'rejected') {
      return
    }
    const code = info.errorCode ?? message.errorCode
    known = code === 'credits_required' ? { code: 'usage-limit', message: NO_CREDITS } : usageLimit(info.resetsAt)
  }

  const line = (text: string): StreamStep[] => {
    if (stopped !== undefined) {
      return []
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      return []
    }
    if (!isObject(parsed)) {
      return initSeen ? [] : stop({ code: 'failed', message: NO_INIT })
    }
    const type = parsed.type
    if (!initSeen) {
      if (type === 'result' && parsed.is_error === true) {
        resultLine = parsed
        return []
      }
      if (type !== 'system' || parsed.subtype !== 'init') {
        return stop({ code: 'failed', message: NO_INIT })
      }
    }
    switch (type) {
      case 'system': {
        if (parsed.subtype !== 'init') {
          return []
        }
        initSeen = true
        const problem = guardInit(parsed)
        return problem === undefined ? [] : stop(problem)
      }
      case 'assistant':
        return onAssistant(parsed)
      case 'rate_limit_event':
        onRateLimit(parsed)
        return []
      case 'result':
        resultLine = parsed
        return [usageStep(parsed)]
      default:
        return []
    }
  }

  const textOfResult = (message: Json): string | undefined => {
    const text = asText(message.result)
    if (text !== undefined && text.trim() !== '') {
      return text
    }
    const errors = Array.isArray(message.errors) ? message.errors : []
    return errors.map((item) => asText(item) ?? '').find((item) => item.trim() !== '')
  }

  const finish = (exit: { code: number | null; stderr: string }): AdapterResult => {
    if (stopped !== undefined) {
      return { ok: false, problem: stopped }
    }
    const fallback = (): AgentProblem => failed(lastLine(exit.stderr) ?? `exit code ${String(exit.code)}`)
    if (resultLine === undefined) {
      return { ok: false, problem: known ?? fallback() }
    }
    if (resultLine.is_error !== true) {
      return { ok: true, reply: asText(resultLine.result) ?? '' }
    }
    if (known !== undefined) {
      return { ok: false, problem: known }
    }
    const text = textOfResult(resultLine)
    if (text === undefined) {
      return { ok: false, problem: fallback() }
    }
    if (!forcedFailed && NOT_LOGGED_IN_TEXT.test(text)) {
      return { ok: false, problem: notLoggedIn() }
    }
    if (!forcedFailed && USAGE_LIMIT_TEXT.test(text)) {
      return { ok: false, problem: usageLimit() }
    }
    return { ok: false, problem: failed(firstLine(text) ?? text) }
  }

  return { line, finish }
}
