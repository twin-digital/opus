import { setFilesType } from '@thrashplay/wishem-core'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { liveInputs } from '../runner/undo.js'
import { TAG_OF } from '../wishes/answer.js'
import type { AnswerTarget, WishAnswer } from '../wishes/answer.js'
import { heldFault, SESSION_CLOSED } from './change.js'
import type { ReplyArgs } from './schemas.js'
import type { Tool, ToolContext } from './types.js'

const TARGETS: readonly AnswerTarget[] = ['product', 'workbench']

/**
 * The part of the tool context that the check of an answer needs.
 */
export type AnswerContext = Pick<ToolContext, 'wish' | 'record' | 'stores' | 'codeParts'> & {
  /**
   * The code paths that the session added. See `SessionState.added`.
   */
  added?: ReadonlySet<string>
}

/**
 * The paths of an input of a code part, as `<part id>:<path>` with the value of each. Empty for any other input.
 */
const codePaths = (context: AnswerContext, { type, payload }: RecordedInput): [string, unknown][] => {
  const partId = Object.values(context.codeParts).find((id) => type === setFilesType(id))
  if (partId === undefined) {
    return []
  }
  const { files } = payload as { files: Readonly<Record<string, unknown>> }
  return Object.entries(files).map(([path, text]) => [`${partId}:${path}`, text])
}

/**
 * The inputs of a code part that only set try paths: added by the session, and removed at its last input.
 */
const tryInputs = (context: AnswerContext, inputs: readonly RecordedInput[]): Set<RecordedInput> => {
  const last = new Map(inputs.flatMap((input) => codePaths(context, input)))
  const isTry = ([key]: [string, unknown]) => context.added?.has(key) === true && last.get(key) === null
  return new Set(
    inputs.filter((input) => {
      const paths = codePaths(context, input)
      return paths.length > 0 && paths.every(isTry)
    }),
  )
}

const changedTargets = (context: AnswerContext): Set<AnswerTarget> => {
  const changed = new Set<AnswerTarget>()
  const inputs = liveInputs(context.record()).filter((input) => input.source === context.wish)
  const tries = tryInputs(context, inputs)
  for (const input of inputs) {
    if (tries.has(input)) {
      continue
    }
    if (input.type === 'packages/add' || input.type === 'packages/remove') {
      const { side } = (input.payload ?? {}) as { side?: unknown }
      if (side === 'product' || side === 'workbench') {
        changed.add(side)
      }
      continue
    }
    for (const target of TARGETS) {
      if (
        input.type.startsWith(`${context.stores[target]}/`) ||
        input.type.startsWith(`${context.codeParts[target]}/`)
      ) {
        changed.add(target)
      }
    }
  }
  return changed
}

/**
 * The first problem of the tags of an answer against the live inputs of the wish, or `undefined`.
 */
export const answerProblem = (context: AnswerContext, answer: WishAnswer): string | undefined => {
  const changed = changedTargets(context)
  for (const { target } of answer.changes) {
    if (!changed.has(target)) {
      return `The reply tags a change "${TAG_OF[target]}", but the wish made no change of the target ${target}.`
    }
  }
  for (const target of TARGETS) {
    if (changed.has(target) && !answer.changes.some((change) => change.target === target)) {
      return `The wish changed the target ${target}, but the reply tags no change "${TAG_OF[target]}".`
    }
  }
  return undefined
}

/**
 * Keeps the answer of the agent in the wish session. Sends no input. The result gives the held fault.
 */
export const reply: Tool<ReplyArgs> = (context, args) => {
  if (!context.isOpen()) {
    return Promise.resolve({ ok: false, text: SESSION_CLOSED })
  }
  const answer: WishAnswer = { text: args.text, changes: args.changes, assumptions: args.assumptions }
  const problem = answerProblem({ ...context, added: context.session.added }, answer)
  if (problem !== undefined) {
    return Promise.resolve({ ok: false, text: problem })
  }
  context.setAnswer(answer)
  const fault = heldFault(context.port)
  return Promise.resolve({ ok: true, value: { answer, ...(fault === undefined ? {} : { fault }) } })
}
