import { TAG_OF } from './answer.js'
import type { AgentPart, WishEntry } from './wish-list.js'

/**
 * The number of turns that a wish carries.
 */
export const TURN_COUNT = 6

/**
 * The limit of the characters of the wish or the reply of a turn.
 */
export const TURN_TEXT_LIMIT = 2000

const isHighSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff

const cut = (text: string): string => {
  if (text.length <= TURN_TEXT_LIMIT) {
    return text
  }
  const end = TURN_TEXT_LIMIT - 1
  return `${text.slice(0, isHighSurrogate(text.charCodeAt(end - 1)) ? end - 1 : end)}…`
}

const isEnded = (entry: WishEntry): boolean =>
  entry.status === 'done' || entry.status === 'stopped' || entry.status === 'failed'

/**
 * The reply of the turn of an entry: the answer, else the reply, else the problem. A stopped entry with no problem
 * and an undone entry add a line. An entry that runs has no reply.
 */
export const turnReply = (entry: WishEntry): string => {
  if (!isEnded(entry)) {
    return ''
  }
  const lines: string[] = []
  const { answer, reply, problem } = entry
  if (answer !== undefined) {
    lines.push(answer.text, ...answer.changes.map((change) => `[${TAG_OF[change.target]}] ${change.text}`))
    if (answer.assumptions.length > 0) {
      lines.push(`Assumptions: ${answer.assumptions.join('; ')}`)
    }
  } else if (reply !== undefined) {
    lines.push(reply)
  } else if (problem !== undefined) {
    lines.push(`The wish ${entry.status === 'stopped' ? 'stopped' : 'failed'}: ${problem.message}`)
  }
  if (entry.status === 'stopped' && problem === undefined) {
    lines.push('The designer stopped this wish.')
  }
  if (entry.undone !== undefined) {
    lines.push('The designer undid this wish.')
  }
  return lines.join('\n')
}

/**
 * The last turns for a new wish: the last entries that ended, oldest first, with each text cut to the limit.
 */
export const lastTurns = (part: AgentPart): { wish: string; reply: string }[] =>
  part.wishes
    .filter(isEnded)
    .slice(-TURN_COUNT)
    .map((entry) => ({ wish: cut(entry.text), reply: cut(turnReply(entry)) }))
