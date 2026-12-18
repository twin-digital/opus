import type { Input, RewindMark, RewindPayload } from './types.js'

// Literals, so that a bundle with no use of the checks holds no code of this module.
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const INPUT_TYPE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/**
 * The reserved ID of the hub.
 */
export const HUB_ID = 'hub'

/**
 * The reserved input type of a rewind.
 */
export const REWIND_INPUT_TYPE = 'hub/rewind'

/**
 * Checks the form of the ID of a subsystem, such as `time`.
 */
export const isId = (value: string): boolean => ID.test(value)

/**
 * Checks the form of an input type, such as `store/set-field`.
 */
export const isInputType = (value: string): boolean => INPUT_TYPE.test(value)

/**
 * Checks that an input type starts with the reserved name `hub`.
 */
export const isHubInputType = (value: string): boolean => value.startsWith(`${HUB_ID}/`)

/**
 * Makes the inputs that the hub itself applies.
 */
export const hubInputs = {
  /**
   * Makes the input that returns the joined state to the state after the input `seq`.
   */
  rewind: (seq: number, mark?: RewindMark): Input => ({
    type: REWIND_INPUT_TYPE,
    payload: { seq, ...mark } satisfies RewindPayload,
  }),
}
