// The check of one item of a list of tool calls, for call-tools.ts and topic-calls.ts.
import type { ToolCall } from './call-tools.ts'

/**
 * The call of one item, or the key of the item that is not correct. An item with no `arguments` gets `{}`.
 */
export const toolCallOf = (item: unknown): ToolCall | 'tool' | 'arguments' => {
  const entry = item as { tool?: unknown; arguments?: unknown } | null
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry) || typeof entry.tool !== 'string') {
    return 'tool'
  }
  const args = entry.arguments ?? {}
  if (typeof args !== 'object' || Array.isArray(args)) {
    return 'arguments'
  }
  return { tool: entry.tool, arguments: args as Record<string, unknown> }
}
