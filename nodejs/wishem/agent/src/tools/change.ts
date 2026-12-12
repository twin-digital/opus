import { storeInputs } from '@thrashplay/wishem-core'
import type { StoreInputs } from '@thrashplay/wishem-core'
import type { Input, InputProblem } from '@thrashplay/wishem-hub'
import { resolveTarget } from './target.js'
import type { Target, ToolContext, ToolResult } from './types.js'

export const SESSION_CLOSED = 'The wish session is closed.'
export const NOT_RUNNING = 'The workbench is stopping, so the change was not made.'

export const problemLine = ({ message, path }: InputProblem): string =>
  path === undefined ? `- ${message}` : `- ${message} (at ${path.join('.')})`

const UPDATE_PART = 'update'

/**
 * The fault that the input `seq` caused in the part `update`, or `undefined` when the part has no such fault.
 */
const faultOf = (port: ToolContext['port'], seq: number): Readonly<Record<string, unknown>> | undefined => {
  const { fault } = (port.read()[UPDATE_PART] ?? {}) as {
    fault?: { script: string; event: string; entity: string; component: string; message: string; seq: number } | null
  }
  return fault?.seq === seq ?
      {
        script: fault.script,
        event: fault.event,
        entity: fault.entity,
        component: fault.component,
        message: fault.message,
      }
    : undefined
}

export interface SubmitOptions {
  /**
   * Runs after the hold and the check of the session, before the input. An error result sends no input.
   */
  readonly verify?: () => ToolResult | undefined
}

/**
 * Sends one input through the port of the session. `build` gets the inputs of the store of the target.
 * `extra` holds the IDs that the result gives. `warnings` runs after the hub accepts the input.
 */
export const submit = async (
  context: Pick<ToolContext, 'port' | 'stores' | 'folders' | 'isOpen' | 'holdBeforeSubmit'>,
  tool: string,
  target: Target,
  build: (inputs: StoreInputs) => Input,
  extra: Readonly<Record<string, unknown>> = {},
  warnings?: () => Promise<string[]>,
  options: SubmitOptions = {},
): Promise<ToolResult> => {
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return resolved
  }
  await context.holdBeforeSubmit?.(tool)
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const refused = options.verify?.()
  if (refused !== undefined) {
    return refused
  }
  const result = await context.port.submit(build(storeInputs(context.stores[target])))
  if (result.ok) {
    const lines = (await warnings?.()) ?? []
    const fault = faultOf(context.port, result.seq)
    return {
      ok: true,
      value: {
        ok: true,
        seq: result.seq,
        ...extra,
        ...(lines.length === 0 ? {} : { warnings: lines }),
        ...(fault === undefined ? {} : { fault }),
      },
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
