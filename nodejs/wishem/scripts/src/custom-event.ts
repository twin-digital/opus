import { isPropName, type Id } from '@thrashplay/wishem-core'
import { SCRIPT_EVENTS, type EventValue, type EventValues } from './types.js'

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
  /**
   * No value: the event has no values.
   */
  readonly values?: EventValues
}

const CUSTOM_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/**
 * `true` for a name of the form `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` that is not an event name.
 */
export const isCustomEventName = (name: string): boolean =>
  CUSTOM_NAME.test(name) && !(SCRIPT_EVENTS as readonly string[]).includes(name)

export const EVENT_VALUE_LIMITS = { keys: 16, keyLength: 32, textLength: 256, maxBytes: 2048 } as const

// The package has neither DOM types nor Node.js types. Every runtime has TextEncoder.
declare const TextEncoder: new () => { encode: (text: string) => Uint8Array }

interface EventValuesProblem {
  message: string
  path: string[]
}

const problem = (message: string, key?: string): EventValuesProblem => ({
  message,
  path: key === undefined ? ['values'] : ['values', key],
})

const valueProblem = (key: string, value: unknown): EventValuesProblem | undefined => {
  if (typeof value === 'string') {
    const { length } = value
    const limit = EVENT_VALUE_LIMITS.textLength
    return length > limit ?
        problem(
          `The text "${key}" of the event has ${length.toString()} characters. The limit is ${limit.toString()}.`,
          key,
        )
      : undefined
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? undefined : problem(`The value "${key}" of the event is not a finite number.`, key)
  }
  return typeof value === 'boolean' ? undefined : (
      problem(`The value "${key}" of the event is not a number, a text, or a boolean.`, key)
    )
}

const readProblem = (values: unknown): EventValuesProblem | undefined => {
  const prototype: unknown = typeof values === 'object' && values !== null ? Object.getPrototypeOf(values) : undefined
  if (prototype !== Object.prototype && prototype !== null) {
    return problem('The values of the event are not an object.')
  }
  const object = values as Record<string, unknown>
  const keys = Object.keys(object)
  const { keys: maxKeys, keyLength, maxBytes } = EVENT_VALUE_LIMITS
  if (keys.length > maxKeys) {
    return problem(`The event has ${keys.length.toString()} values. The limit is ${maxKeys.toString()}.`)
  }
  const copy: Record<string, EventValue> = {}
  for (const key of keys) {
    if (!isPropName(key) || key.length > keyLength) {
      return problem(
        `The name "${key}" of a value of the event is not correct. A name has letters and digits, starts with a letter, and has at most ${keyLength.toString()} characters.`,
        key,
      )
    }
    const value = object[key]
    const found = valueProblem(key, value)
    if (found) {
      return found
    }
    copy[key] = value as EventValue
  }
  const bytes = new TextEncoder().encode(JSON.stringify(copy)).length
  return bytes > maxBytes ?
      problem(`The values of the event have ${bytes.toString()} bytes. The limit is ${maxBytes.toString()}.`)
    : undefined
}

/**
 * No value: the values are correct. The path starts with `values`.
 */
export const eventValuesProblem = (values: unknown): EventValuesProblem | undefined => {
  try {
    return readProblem(values)
  } catch {
    return problem('The values of the event cannot be read.')
  }
}
