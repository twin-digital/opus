import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { AdapterEvent, AdapterResult, AgentAdapter, WishRequest } from './types.js'

/**
 * The work of the scripted adapter. `waitAfter` is the number of calls after which the adapter waits for the abort.
 */
export interface AgentScript {
  calls: { tool: string; arguments: Record<string, unknown> }[]
  reply: string
  waitAfter?: number
}

const isAborted = (signal: AbortSignal): boolean => signal.aborted

const STOPPED = { ok: false, stopped: true } as const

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

const callAll = async (
  script: AgentScript,
  request: WishRequest,
  signal: AbortSignal,
  onEvent: (event: AdapterEvent) => void,
): Promise<AdapterResult | typeof STOPPED> => {
  const client = new Client({ name: 'scripted-adapter', version: '0.0.0' })
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(request.tools.url), {
        requestInit: { headers: { Authorization: `Bearer ${request.tools.token}` } },
      }),
    )
    let count = 0
    for (const call of script.calls) {
      if (signal.aborted) {
        return STOPPED
      }
      await client.callTool({ name: call.tool, arguments: call.arguments })
      count += 1
      onEvent({ type: 'tool', name: call.tool })
      if (script.waitAfter === count) {
        await untilAbort(signal)
        return STOPPED
      }
    }
    return signal.aborted ? STOPPED : { ok: true, reply: script.reply }
  } finally {
    await client.close().catch(() => undefined)
  }
}

/**
 * An adapter for tests. It calls each tool of the script in order through the tool server, reports each call, and
 * gives the reply. It starts no process.
 */
export const createScriptedAdapter = (script: AgentScript): AgentAdapter => ({
  name: 'scripted',
  run: async (request, { signal, onEvent }) => {
    if (signal.aborted) {
      return STOPPED
    }
    try {
      return await callAll(script, request, signal, onEvent)
    } catch (error) {
      return isAborted(signal) ? STOPPED : { ok: false, problem: { code: 'failed', message: messageOf(error) } }
    }
  },
})
