import { liveInputs } from '../runner/undo.js'
import { TAG_OF } from '../wishes/answer.js'
import type { AnswerTarget, WishAnswer } from '../wishes/answer.js'
import { SESSION_CLOSED } from './change.js'
import type { ReplyArgs } from './schemas.js'
import type { Tool, ToolContext } from './types.js'

const TARGETS: readonly AnswerTarget[] = ['product', 'workbench']

/**
 * The part of the tool context that the check of an answer needs.
 */
export type AnswerContext = Pick<ToolContext, 'wish' | 'record' | 'stores' | 'codeParts'>

const changedTargets = (context: AnswerContext): Set<AnswerTarget> => {
  const changed = new Set<AnswerTarget>()
  for (const input of liveInputs(context.record())) {
    if (input.source !== context.wish || input.type.startsWith('agent/')) {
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
 * Keeps the answer of the agent in the wish session. Sends no input.
 */
export const reply: Tool<ReplyArgs> = (context, args) => {
  if (!context.isOpen()) {
    return Promise.resolve({ ok: false, text: SESSION_CLOSED })
  }
  const answer: WishAnswer = { text: args.text, changes: args.changes, assumptions: args.assumptions }
  const problem = answerProblem(context, answer)
  if (problem !== undefined) {
    return Promise.resolve({ ok: false, text: problem })
  }
  context.setAnswer(answer)
  return Promise.resolve({ ok: true, value: { answer } })
}
