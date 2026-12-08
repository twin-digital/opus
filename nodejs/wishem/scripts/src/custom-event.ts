import type { Id } from '@thrashplay/wishem-core'
import { SCRIPT_EVENTS } from './types.js'

/**
 * The input that runs the handler of a custom name for one component.
 */
export const SEND_INPUT = 'update/send'

export interface SendPayload {
  readonly component: Id
  /**
   * A custom name.
   */
  readonly name: string
}

const CUSTOM_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/**
 * `true` for a name of the form `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` that is not an event name.
 */
export const isCustomEventName = (name: string): boolean =>
  CUSTOM_NAME.test(name) && !(SCRIPT_EVENTS as readonly string[]).includes(name)
