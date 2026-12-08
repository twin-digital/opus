import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { AdapterResult, AgentAdapter, WishRequest } from '@thrashplay/wishem-agent'
import type { CallResult, Send, ToolCall } from '../scripts/call-tools.js'
import { resolveArguments, UnresolvedReference, type Results } from '../src/test/call-references.ts'

/**
 * The work for one wish text. `waitAfter` is the number of calls after which the adapter waits for the abort.
 * `reply` is the reply text of the adapter. The calls can hold references `$n.path` to the results of earlier calls.
 */
export interface WishBoxScript {
  calls: ToolCall[]
  reply?: string
  waitAfter?: number
}

/**
 * The scripts by the text of the wish.
 */
export type WishBoxScripts = Record<string, WishBoxScript>

/**
 * A request that the adapter kept: the request with no `tools` field.
 */
export type KeptRequest = Omit<WishRequest, 'tools'>

/**
 * A connection to the tool server of one wish.
 */
export interface Connection {
  call: Send
  close: () => Promise<void>
}

export interface WishBoxOptions {
  /**
   * Gets each request that the adapter runs, with no `tools` field.
   */
  onRequest?: (request: KeptRequest) => void
  /**
   * Connects to the tool server of a wish. The default is a client of the MCP server.
   */
  connect?: (request: WishRequest) => Promise<Connection>
}

const NO_SCRIPT = 'No script for this wish.'
const STOPPED = { ok: false, stopped: true } as const

const isAborted = (signal: AbortSignal): boolean => signal.aborted

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const untilAbort = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
    } else {
      signal.addEventListener(
        'abort',
        () => {
          resolve()
        },
        { once: true },
      )
    }
  })

const connectClient = async (request: WishRequest): Promise<Connection> => {
  const client = new Client({ name: 'wish-box-adapter', version: '0.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(request.tools.url), {
      requestInit: { headers: { Authorization: `Bearer ${request.tools.token}` } },
    }),
  )
  return {
    call: async (tool, args): Promise<CallResult> => {
      const result = await client.callTool({ name: tool, arguments: args })
      const content = result.content as { type: string; text?: string }[]
      return {
        isError: result.isError === true,
        text: content.map((part) => part.text ?? '').join('\n'),
        structured: result.structuredContent,
      }
    },
    close: () => client.close().catch(() => undefined),
  }
}

const runScript = async (
  script: WishBoxScript,
  connection: Connection,
  signal: AbortSignal,
  onTool: (name: string) => void,
): Promise<AdapterResult | typeof STOPPED> => {
  const results: Results = new Map()
  let count = 0
  for (const [index, call] of script.calls.entries()) {
    if (signal.aborted) {
      return STOPPED
    }
    const args = resolveArguments(call.arguments, index + 1, results)
    const result = await connection.call(call.tool, args)
    if (!result.isError) {
      results.set(index + 1, result.structured)
    }
    count += 1
    onTool(call.tool)
    if (script.waitAfter === count) {
      await untilAbort(signal)
      return STOPPED
    }
  }
  return signal.aborted ? STOPPED : { ok: true, reply: script.reply ?? 'Done.' }
}

/**
 * An adapter for the browser test of the wish box. It maps the text of a wish to a script, calls each tool of the
 * script through the tool server with the references `$n.path` resolved from the results of the earlier calls, and
 * gives the reply. An unknown text gives the reply `No script for this wish.` and no call. A reference that does not
 * resolve ends the run with the problem code `failed`.
 */
export const createWishBoxAdapter = (scripts: WishBoxScripts, options: WishBoxOptions = {}): AgentAdapter => ({
  name: 'wish-box',
  run: async (request, { signal, onEvent }) => {
    const { tools: _tools, ...kept } = request
    options.onRequest?.(kept)
    const script = Object.hasOwn(scripts, request.text) ? scripts[request.text] : undefined
    if (script === undefined) {
      return { ok: true, reply: NO_SCRIPT }
    }
    if (signal.aborted) {
      return STOPPED
    }
    let connection: Connection | undefined
    try {
      connection = await (options.connect ?? connectClient)(request)
      return await runScript(script, connection, signal, (name) => {
        onEvent({ type: 'tool', name })
      })
    } catch (error) {
      if (isAborted(signal)) {
        return STOPPED
      }
      const message = error instanceof UnresolvedReference ? error.message : messageOf(error)
      return { ok: false, problem: { code: 'failed', message } }
    } finally {
      await connection?.close()
    }
  },
})
