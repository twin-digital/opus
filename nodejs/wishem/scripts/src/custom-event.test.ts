import { describe, expect, it } from 'vitest'
import { EVENT_VALUE_LIMITS, eventValuesProblem, isCustomEventName, SEND_INPUT } from './custom-event.js'
import { SCRIPT_EVENTS } from './types.js'

describe('isCustomEventName', () => {
  it.each(['generate', 'reset-title', 'step-2', 'level2'])('gives true for the correct name %s', (name) => {
    expect(isCustomEventName(name)).toBe(true)
  })

  it.each(['Reset', 'reset_title', '-reset', 'reset-', '2fast', '', 'time/advance', 'a--b', 'reset title'])(
    'gives false for the name %j that is not correct',
    (name) => {
      expect(isCustomEventName(name)).toBe(false)
    },
  )

  it.each([...SCRIPT_EVENTS])('gives false for the event name %s', (name) => {
    expect(isCustomEventName(name)).toBe(false)
  })

  it('names the input of a custom event', () => {
    expect(SEND_INPUT).toBe('update/send')
  })
})

const notAnObject = { message: 'The values of the event are not an object.', path: ['values'] }
const unreadable = { message: 'The values of the event cannot be read.', path: ['values'] }

const badName = (key: string) => ({
  message: `The name "${key}" of a value of the event is not correct. A name has letters and digits, starts with a letter, and has at most 32 characters.`,
  path: ['values', key],
})

const badType = (key: string) => ({
  message: `The value "${key}" of the event is not a number, a text, or a boolean.`,
  path: ['values', key],
})

// The keys `a` to `h`: `JSON.stringify` gives 1849 bytes plus the length of `h`.
const sized = (last: number): Record<string, string> => ({
  ...Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((key) => [key, 'x'.repeat(256)])),
  h: 'x'.repeat(last),
})

const getters = (count: number, onRead: () => void): object => {
  const values = {}
  for (let index = 0; index < count; index++) {
    Object.defineProperty(values, `k${index.toString()}`, {
      enumerable: true,
      get: () => {
        onRead()
        return index
      },
    })
  }
  return values
}

describe('eventValuesProblem', () => {
  it('holds the limits', () => {
    expect(EVENT_VALUE_LIMITS).toEqual({ keys: 16, keyLength: 32, textLength: 256, maxBytes: 2048 })
  })

  it.each([{ x: 1, y: -0.5 }, { name: 'left', held: true }, {}])('gives no value for %j', (values) => {
    expect(eventValuesProblem(values)).toBeUndefined()
  })

  it('accepts an object with a null prototype', () => {
    expect(eventValuesProblem(Object.assign(Object.create(null) as object, { x: 1 }))).toBeUndefined()
  })

  it.each([null, undefined, [], [1], 'text', 1, true])('refuses %j as not an object', (values) => {
    expect(eventValuesProblem(values)).toEqual(notAnObject)
  })

  it('refuses a function, a map, and an instance of a class', () => {
    class Point {
      x = 1
    }
    expect(eventValuesProblem(() => undefined)).toEqual(notAnObject)
    expect(eventValuesProblem(new Map())).toEqual(notAnObject)
    expect(eventValuesProblem(new Point())).toEqual(notAnObject)
  })

  it.each([
    ['an object', { x: 1 }],
    ['a list', [1]],
    ['null', null],
    ['no value', undefined],
    ['a bigint', 1n],
    ['a function', () => undefined],
    ['a symbol', Symbol('x')],
  ])('refuses a value that is %s', (_, value) => {
    expect(eventValuesProblem({ position: value })).toEqual(badType('position'))
  })

  it.each([Number.NaN, Infinity, -Infinity])('refuses the number %s', (value) => {
    expect(eventValuesProblem({ x: value })).toEqual({
      message: 'The value "x" of the event is not a finite number.',
      path: ['values', 'x'],
    })
  })

  it('refuses 17 values', () => {
    const values = Object.fromEntries(Array.from({ length: 17 }, (_, index) => [`k${index.toString()}`, 1]))
    expect(eventValuesProblem(values)).toEqual({
      message: 'The event has 17 values. The limit is 16.',
      path: ['values'],
    })
  })

  it.each(['k'.repeat(33), 'move-x', '2nd', '', 'a b'])('refuses the name "%s"', (key) => {
    expect(eventValuesProblem({ [key]: 1 })).toEqual(badName(key))
  })

  it('refuses a text of 257 characters', () => {
    expect(eventValuesProblem({ t: 'x'.repeat(257) })).toEqual({
      message: 'The text "t" of the event has 257 characters. The limit is 256.',
      path: ['values', 't'],
    })
  })

  it('accepts 16 names of 32 characters and one text of 256 characters', () => {
    const full = Object.fromEntries(
      Array.from({ length: 16 }, (_, index) => [String.fromCharCode(97 + index).repeat(32), 'x'.repeat(89)]),
    )
    expect(JSON.stringify(full)).toHaveLength(2033)
    expect(eventValuesProblem(full)).toBeUndefined()
    expect(eventValuesProblem({ t: 'x'.repeat(256) })).toBeUndefined()
  })

  it('accepts values of 2048 bytes', () => {
    expect(JSON.stringify(sized(199))).toHaveLength(2048)
    expect(eventValuesProblem(sized(199))).toBeUndefined()
  })

  it('refuses values of 2049 bytes', () => {
    expect(eventValuesProblem(sized(200))).toEqual({
      message: 'The values of the event have 2049 bytes. The limit is 2048.',
      path: ['values'],
    })
  })

  it('counts the code units of an astral character', () => {
    expect(eventValuesProblem({ t: '\u{1F600}'.repeat(128) })).toBeUndefined()
    expect(eventValuesProblem({ t: '\u{1F600}'.repeat(129) })).toEqual({
      message: 'The text "t" of the event has 258 characters. The limit is 256.',
      path: ['values', 't'],
    })
  })

  it('counts the UTF-8 bytes of a multi-byte text', () => {
    const text = '漢'.repeat(256)
    expect(eventValuesProblem({ a: text, b: text, c: text })).toEqual({
      message: 'The values of the event have 2326 bytes. The limit is 2048.',
      path: ['values'],
    })
  })

  it('reads at most 17 values of an object with 10,000 getters', () => {
    let reads = 0
    const problem = eventValuesProblem(getters(10_000, () => reads++))
    expect(problem?.message).toBe('The event has 10000 values. The limit is 16.')
    expect(reads).toBeLessThanOrEqual(17)
  })

  it('reads each value of correct values one time', () => {
    let reads = 0
    expect(eventValuesProblem(getters(16, () => reads++))).toBeUndefined()
    expect(reads).toBe(16)
  })

  it('gives a problem for a Proxy that throws', () => {
    const values = new Proxy(
      {},
      {
        getPrototypeOf: () => {
          throw new Error('no prototype')
        },
      },
    )
    expect(eventValuesProblem(values)).toEqual(unreadable)
  })

  it('gives a problem for a getter that throws', () => {
    const values = {
      get x(): number {
        throw new Error('no value')
      },
    }
    expect(eventValuesProblem(values)).toEqual(unreadable)
  })
})
