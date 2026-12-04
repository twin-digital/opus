export type AnswerTarget = 'product' | 'workbench'

/**
 * The structured answer of an agent: the text, each change with its target, and each assumption.
 */
export interface WishAnswer {
  text: string
  changes: readonly { target: AnswerTarget; text: string }[]
  assumptions: readonly string[]
}

/**
 * The limits of an answer. Each text has 1 or more characters.
 */
export const ANSWER_LIMITS = {
  text: 4000,
  changes: 50,
  changeText: 500,
  assumptions: 20,
  assumptionText: 500,
} as const

/**
 * The tag of each target in a reply.
 */
export const TAG_OF: Readonly<Record<AnswerTarget, 'game' | 'workbench'>> = {
  product: 'game',
  workbench: 'workbench',
}

const isText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= limit

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isChange = (value: unknown): boolean =>
  isRecord(value) &&
  (value.target === 'product' || value.target === 'workbench') &&
  isText(value.text, ANSWER_LIMITS.changeText)

/**
 * True for a value that has the form and the limits of a `WishAnswer`.
 */
export const isWishAnswer = (value: unknown): value is WishAnswer =>
  isRecord(value) &&
  isText(value.text, ANSWER_LIMITS.text) &&
  Array.isArray(value.changes) &&
  value.changes.length <= ANSWER_LIMITS.changes &&
  value.changes.every(isChange) &&
  Array.isArray(value.assumptions) &&
  value.assumptions.length <= ANSWER_LIMITS.assumptions &&
  value.assumptions.every((item) => isText(item, ANSWER_LIMITS.assumptionText))
