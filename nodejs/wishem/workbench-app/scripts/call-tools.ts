// Starts the workbench, opens one wish session, and sends the tool calls of a file through the tool server.
// Usage: node call-tools.ts --calls <file> [the options of start.ts]
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { newWishId } from '@thrashplay/wishem-agent'
import { OPTION_SPEC, optionsFromValues, runWorkbench, type Workbench } from './start.ts'

export interface ToolCall {
  tool: string
  arguments: Record<string, unknown>
}

/** What `send` gives for one call. */
export interface CallResult {
  isError: boolean
  /** The text of the result, for an error. */
  text: string
  structured?: unknown
}

export type Send = (tool: string, args: Record<string, unknown>) => Promise<CallResult>

/** The calls file is not correct. The message names the file. */
export class CallsFileError extends Error {}

/** Reads the list of calls from the text of a file. Throws `CallsFileError`. */
export const parseCalls = (text: string, file: string): ToolCall[] => {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new CallsFileError(`the calls file ${file} is not valid JSON`)
  }
  if (!Array.isArray(data)) {
    throw new CallsFileError(`the calls file ${file} is not a list of calls`)
  }
  return data.map((item: unknown, index) => {
    const entry = item as { tool?: unknown; arguments?: unknown } | null
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry) || typeof entry.tool !== 'string') {
      throw new CallsFileError(`the calls file ${file} is not correct: item ${String(index + 1)} has no "tool"`)
    }
    const args = entry.arguments ?? {}
    if (typeof args !== 'object' || Array.isArray(args)) {
      throw new CallsFileError(
        `the calls file ${file} is not correct: item ${String(index + 1)} has no object "arguments"`,
      )
    }
    return { tool: entry.tool, arguments: args as Record<string, unknown> }
  })
}

/** The line for one result. */
export const formatLine = (n: number, tool: string, result: CallResult): string =>
  result.isError ?
    `wishem: call ${String(n)} ${tool}: error: ${result.text.replace(/\s*\n\s*/g, ' ')}`
  : `wishem: call ${String(n)} ${tool}: ok ${JSON.stringify(result.structured ?? null)}`

class UnresolvedReference extends Error {}

const REFERENCE = /^\$(\d+)\.([^.]+(?:\.[^.]+)*)$/

type Results = Map<number, unknown>

const resolveReference = (reference: string, current: number, results: Results): unknown => {
  const match = REFERENCE.exec(reference)
  if (match === null) {
    return reference
  }
  const m = Number(match[1])
  const fail = (why: string) =>
    new UnresolvedReference(`The reference "${reference}" does not resolve: call ${String(m)} ${why}.`)
  if (m >= current || !results.has(m)) {
    throw fail('has no result')
  }
  let value: unknown = results.get(m)
  for (const name of match[2].split('.')) {
    if (Array.isArray(value) && /^\d+$/.test(name) && Number(name) < value.length) {
      value = value[Number(name)]
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.hasOwn(value, name)) {
      value = (value as Record<string, unknown>)[name]
    } else {
      throw fail(`has no field "${name}"`)
    }
  }
  return value
}

const resolveString = (text: string, current: number, results: Results): unknown => {
  if (text.startsWith('$$')) {
    return text.slice(1)
  }
  return resolveReference(text, current, results)
}

const resolveValue = (value: unknown, current: number, results: Results): unknown => {
  if (typeof value === 'string') {
    return resolveString(value, current, results)
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveValue(item, current, results))
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        const resolved = resolveString(key, current, results)
        return [
          typeof resolved === 'string' ? resolved : JSON.stringify(resolved),
          resolveValue(item, current, results),
        ]
      }),
    )
  }
  return value
}

/**
 * Sends each call in order and logs one line for each result. A reference that does not resolve gives an
 * error line and no call. Returns after the last call.
 */
export const runCalls = async (calls: readonly ToolCall[], send: Send, log: (line: string) => void): Promise<void> => {
  const results: Results = new Map()
  for (const [index, call] of calls.entries()) {
    const n = index + 1
    let args: Record<string, unknown>
    try {
      args = resolveValue(call.arguments, n, results) as Record<string, unknown>
    } catch (error) {
      if (!(error instanceof UnresolvedReference)) {
        throw error
      }
      log(formatLine(n, call.tool, { isError: true, text: error.message }))
      continue
    }
    let result: CallResult
    try {
      result = await send(call.tool, args)
    } catch (error) {
      result = { isError: true, text: error instanceof Error ? error.message : String(error) }
    }
    if (!result.isError) {
      results.set(n, result.structured)
    }
    log(formatLine(n, call.tool, result))
  }
}

/** Sends the calls of the workbench through a client of its tool server, with a new wish session. */
const sendThroughClient = async (workbench: Workbench): Promise<Send> => {
  const session = workbench.tools.openSession(newWishId())
  const client = new Client({ name: 'wishem-call-tools', version: '0.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(session.url), {
      requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
    }),
  )
  return async (tool, args) => {
    const result = await client.callTool({ name: tool, arguments: args })
    const content = result.content as { type: string; text?: string }[]
    return {
      isError: result.isError === true,
      text: content.map((part) => part.text ?? '').join('\n'),
      structured: result.structuredContent,
    }
  }
}

/**
 * Sends the calls through a client of the tool server. Returns the exit code: 1 when the client cannot connect,
 * and 0 after the last call.
 */
export const callThroughClient = async (
  workbench: Workbench,
  calls: readonly ToolCall[],
  log: (line: string) => void,
  connect: (workbench: Workbench) => Promise<Send> = sendThroughClient,
): Promise<number> => {
  let send: Send
  try {
    send = await connect(workbench)
  } catch (error) {
    log(`wishem: error: cannot connect to the tool server: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
  await runCalls(calls, send, log)
  log('wishem: the calls are done')
  return 0
}

const main = async () => {
  let calls: ToolCall[]
  let options
  try {
    const { values } = parseArgs({ options: { ...OPTION_SPEC, calls: { type: 'string' } } })
    options = optionsFromValues(values)
    if (values.calls === undefined || values.calls === '') {
      throw new CallsFileError('--calls needs a file')
    }
    const file = resolve(process.env.INIT_CWD ?? process.cwd(), values.calls)
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      throw new CallsFileError(`the calls file ${file} cannot be read`)
    }
    calls = parseCalls(text, file)
  } catch (error) {
    console.log(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
  await runWorkbench(options, async (workbench) => {
    const code = await callThroughClient(workbench, calls, (line) => {
      console.log(line)
    })
    if (code !== 0) {
      await workbench.close().catch(() => undefined)
      process.exit(code)
    }
  })
}

if (import.meta.filename === process.argv[1]) {
  void main()
}
