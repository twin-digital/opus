import { setFilesType, storeInputs } from '@thrashplay/wishem-core'
import type { CodePart, StoreInputs } from '@thrashplay/wishem-core'
import type { Input, InputProblem } from '@thrashplay/wishem-hub'
import { resolveTarget } from './target.js'
import type { SessionState, Target, ToolContext, ToolResult } from './types.js'

export const SESSION_CLOSED = 'The wish session is closed.'
export const NOT_RUNNING = 'The workbench is stopping, so the change was not made.'

export const problemLine = ({ message, path }: InputProblem): string =>
  path === undefined ? `- ${message}` : `- ${message} (at ${path.join('.')})`

/**
 * Keeps the paths of an accepted `set-files` input. `before` is the part before the input.
 */
const notePaths = (
  session: SessionState,
  partId: string,
  files: Readonly<Record<string, string | null>>,
  before: CodePart,
): void => {
  const touched = (session.touched ??= new Set())
  const added = (session.added ??= new Set())
  for (const [path, text] of Object.entries(files)) {
    const key = `${partId}:${path}`
    if (text !== null && !touched.has(key) && !Object.hasOwn(before, path)) {
      added.add(key)
    }
    touched.add(key)
  }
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
  context: Pick<ToolContext, 'port' | 'stores' | 'folders' | 'codeParts' | 'session' | 'isOpen' | 'holdBeforeSubmit'>,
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
  const input = build(storeInputs(context.stores[target]))
  const partId = Object.values(context.codeParts).find((id) => input.type === setFilesType(id))
  const before = partId === undefined ? undefined : (context.port.read()[partId] as CodePart | undefined)
  const result = await context.port.submit(input)
  if (result.ok) {
    if (partId !== undefined) {
      const { files } = input.payload as { files: Readonly<Record<string, string | null>> }
      notePaths(context.session, partId, files, before ?? {})
    }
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
