import { storeInputs } from '@thrashplay/wishem-core'
import type { StoreInputs } from '@thrashplay/wishem-core'
import type { Input, InputProblem } from '@thrashplay/wishem-hub'
import { resolveTarget } from './target.js'
import type { Target, ToolContext, ToolResult } from './types.js'

export const SESSION_CLOSED = 'The wish session is closed.'
export const NOT_RUNNING = 'The workbench is stopping, so the change was not made.'

const problemLine = ({ message, path }: InputProblem): string =>
  path === undefined ? `- ${message}` : `- ${message} (at ${path.join('.')})`

/**
 * Sends one input of the target store through the port of the session.
 * `extra` holds the IDs that the result gives. `warnings` runs after the hub accepts the input.
 */
export const submit = async (
  context: ToolContext,
  tool: string,
  target: Target,
  build: (inputs: StoreInputs) => Input,
  extra: Readonly<Record<string, unknown>> = {},
  warnings?: () => Promise<string[]>,
): Promise<ToolResult> => {
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return resolved
  }
  await context.holdBeforeSubmit?.(tool)
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const result = await context.port.submit(build(storeInputs(context.stores[target])))
  if (result.ok) {
    const lines = (await warnings?.()) ?? []
    return {
      ok: true,
      value: { ok: true, seq: result.seq, ...extra, ...(lines.length === 0 ? {} : { warnings: lines }) },
    }
  }
  switch (result.reason) {
    case 'not-running':
      return { ok: false, text: NOT_RUNNING }
    case 'not-permitted':
      return { ok: false, text: SESSION_CLOSED }
    case 'invalid':
      return {
        ok: false,
        text: ['The store refused the change.', ...result.problems.map(problemLine)].join('\n'),
        value: { ok: false, reason: 'invalid', problems: result.problems },
      }
    default:
      return {
        ok: false,
        text: ['The hub refused the change.', ...result.problems.map(problemLine)].join('\n'),
        value: { ok: false, reason: result.reason, problems: result.problems },
      }
  }
}
