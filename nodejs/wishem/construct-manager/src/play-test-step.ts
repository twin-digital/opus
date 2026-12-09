import type { FieldValue } from '@thrashplay/wishem-core'

/**
 * One step of a play-test.
 */
export type PlayTestStep =
  | { set: { component: string; field: string; value: FieldValue } }
  | { send: { component: string; name: string; values?: unknown } }
  | { advance: { ticks: number } }
