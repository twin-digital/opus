import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Checkpoint, type RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

type Handlers = LoadedScript['handlers']

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [{ id: E1, enabled: true, components: [{ id: C1, type: THING, enabled: true, fields: { [COUNT]: 0 } }] }],
}

const open = (handler: () => unknown, record?: { start: Checkpoint; inputs: readonly RecordedInput[] }) => {
  const script: LoadedScript = {
    name: 'Count',
    code: '',
    componentType: THING,
    props: { count: COUNT },
    handlers: { 'time/advance': handler as unknown as Handlers['time/advance'] },
  }
  return createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
    ...(record ? { record } : {}),
  })
}

const fault = (hub: ReturnType<typeof open>) => (hub.read()[UPDATE_ID] as UpdatePart).fault?.message

const rejections: unknown[] = []
const uncaught: unknown[] = []
const onRejection = (reason: unknown) => rejections.push(reason)
const onUncaught = (error: unknown) => uncaught.push(error)
// eslint-disable-next-line wishem/no-fixed-wait -- a slow fake: the test needs a result that settles late
const late = () => new Promise<void>((resolve) => setTimeout(resolve, 20))
const PROMISE = 'The handler gives a promise.'

beforeEach(() => {
  rejections.length = 0
  uncaught.length = 0
  process.on('unhandledRejection', onRejection)
  process.on('uncaughtException', onUncaught)
})
afterEach(() => {
  process.off('unhandledRejection', onRejection)
  process.off('uncaughtException', onUncaught)
})

/**
 * Each entry builds the module of a script, so each run gets its own shared values.
 */
const modules: [string, () => () => unknown][] = [
  [
    'a shared thenable of a class',
    () => {
      class Builder {
        then() {
          return undefined
        }
      }
      const shared = new Builder()
      return () => {
        if (shared.constructor !== Builder) {
          throw new Error('constructor changed')
        }
        return shared
      }
    },
  ],
  [
    'a shared thenable with an own constructor',
    () => {
      const shared = { constructor: 'mine', then: () => undefined }
      return () => {
        if (shared.constructor !== 'mine') {
          throw new Error('constructor changed')
        }
        return shared
      }
    },
  ],
  [
    'a shared thenable with an accessor constructor',
    () => {
      const shared = Object.defineProperty({ then: () => undefined }, 'constructor', {
        get: () => 7,
        configurable: true,
      })
      return () => {
        if ((shared.constructor as unknown) !== 7) {
          throw new Error('accessor replaced')
        }
        return shared
      }
    },
  ],
  [
    'a shared thenable with a constructor that is not writable',
    () => {
      const shared = Object.defineProperty({ then: () => undefined }, 'constructor', { value: 1, configurable: true })
      return () => {
        if ((shared.constructor as unknown) !== 1) {
          throw new Error('constructor changed')
        }
        return shared
      }
    },
  ],
  [
    'a class prototype with then',
    () => {
      class Q {
        then() {
          return undefined
        }
      }
      return () => {
        if (new Q().constructor !== Q) {
          throw new Error('an instance has a different constructor')
        }
        return Q.prototype
      }
    },
  ],
  [
    'a class with a static then',
    () => {
      // eslint-disable-next-line @typescript-eslint/no-extraneous-class
      class Q {
        static then() {
          return undefined
        }
      }
      return () => {
        if ((Q.constructor as unknown) !== Function) {
          throw new Error('changed')
        }
        return Q
      }
    },
  ],
  [
    'a shared promise',
    () => {
      const shared = Promise.resolve(1)
      return () => {
        if (Object.hasOwn(shared, 'constructor')) {
          throw new Error('own constructor')
        }
        return shared
      }
    },
  ],
  [
    'a shared promise of a subclass',
    () => {
      class P extends Promise<unknown> {}
      const shared = P.resolve(1)
      return () => {
        if (!(shared.then(() => undefined) instanceof P)) {
          throw new Error('then gives no P')
        }
        return shared
      }
    },
  ],
  [
    'a shared frozen thenable',
    () => {
      const shared = Object.freeze({ then: () => undefined })
      return () => {
        if (Object.hasOwn(shared, 'constructor')) {
          throw new Error('own constructor')
        }
        return shared
      }
    },
  ],
]

describe('a handler that returns a shared value', () => {
  it.each(modules)('gives the same result live, at replay, and at rewind for %s', async (_name, make) => {
    const hub = open(make())
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    await input.submit(timeInputs.advance(50))
    const live = fault(hub)
    expect(live).toBe(PROMISE)
    const seq = hub.seq
    const replay = open(make(), { start: hub.recordStart(), inputs: hub.record() })
    expect(fault(replay)).toBe(live)
    await input.submit(hubInputs.rewind(1))
    expect((await input.submit(hubInputs.rewind(seq))).ok).toBe(true)
    expect(fault(hub)).toBe(live)
    await late()
    expect(rejections).toEqual([])
    expect(uncaught).toEqual([])
  })

  const shapes: [string, () => object][] = [
    ['a promise', () => Promise.resolve(1)],
    ['a thenable with no own constructor', () => ({ then: () => undefined })],
    ['a thenable with a data constructor', () => ({ constructor: 'mine', then: () => undefined })],
    [
      'a thenable with a constructor that is not writable',
      () => Object.defineProperty({ then: () => undefined }, 'constructor', { value: 1, configurable: true }),
    ],
    [
      'a thenable with an accessor constructor',
      () => Object.defineProperty({ then: () => undefined }, 'constructor', { get: () => 7, configurable: true }),
    ],
  ]
  it.each(shapes)('keeps the descriptor of constructor of %s', async (_name, make) => {
    const value = make()
    const before = Reflect.getOwnPropertyDescriptor(value, 'constructor')
    const hub = open(() => value)
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    await input.submit(timeInputs.advance(50))
    expect(fault(hub)).toBe(PROMISE)
    expect(Reflect.getOwnPropertyDescriptor(value, 'constructor')).toEqual(before)
  })

  it('gives the same result at a rewind that uses restored values that differ from the current value', async () => {
    let shared = Promise.resolve(1)
    const hub = open(() => shared)
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    await input.submit(timeInputs.advance(50))
    const live = fault(hub)
    const seq = hub.seq
    shared = Promise.resolve(2)
    await input.submit(hubInputs.rewind(1))
    await input.submit(hubInputs.rewind(seq))
    expect(fault(hub)).toBe(live)
    expect(Object.hasOwn(shared, 'constructor')).toBe(false)
  })
})

describe('a handler that returns a value with code of the script', () => {
  /**
   * Runs the call of the handler in `around`, so a replaced built-in stays in place only for that synchronous call.
   */
  type Around = <T>(call: () => T) => T
  const run = async (make: () => unknown, around: Around = (call) => call()) => {
    const hub = open(make)
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    await around(() => input.submit(timeInputs.advance(50)))
    await late()
    expect(rejections).toEqual([])
    expect(uncaught).toEqual([])
    expect(fault(hub)).toBe(PROMISE)
  }
  const inSilence = () => new Error('probe').stack?.includes('silence') === true
  const floats = () => {
    void Promise.reject(new Error('floating'))
  }
  const fail = () => {
    throw new Error('script code')
  }
  const faultySpecies = () =>
    class Faulty extends Promise<unknown> {
      constructor(executor: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) => void) {
        if (inSilence()) {
          floats()
          executor(fail, fail)
        }
        super(executor)
      }
    }

  it.each([
    ['rejects', () => Promise.reject(new Error('async boom'))],
    ['resolves', () => Promise.resolve(1)],
  ])('is a fault for a promise with a replaced Promise[Symbol.species] that %s', async (_name, make) => {
    const original = Reflect.getOwnPropertyDescriptor(Promise, Symbol.species) as PropertyDescriptor
    await run(make, (call) => {
      Object.defineProperty(Promise, Symbol.species, {
        configurable: true,
        get: () => {
          if (inSilence()) {
            floats()
            setTimeout(fail, 1)
          }
          return Promise
        },
      })
      try {
        return call()
      } finally {
        Object.defineProperty(Promise, Symbol.species, original)
      }
    })
  })

  it('is a fault for a promise with a constructor that is not configurable and a species that floats', async () => {
    await run(() => Object.defineProperty(Promise.resolve(1), 'constructor', { value: faultySpecies() }))
  })

  it('is a fault for a frozen promise that rejects', async () => {
    await run(() => Object.freeze(Promise.reject(new Error('async boom'))))
  })

  it('is a fault for a frozen promise that resolves', async () => {
    await run(() => Object.freeze(Promise.resolve(1)))
  })

  it('is a fault for a frozen promise with a replaced Promise.prototype.constructor', async () => {
    const original = Reflect.getOwnPropertyDescriptor(Promise.prototype, 'constructor') as PropertyDescriptor
    const value = Object.freeze(Promise.resolve(1))
    await run(
      () => {
        Reflect.defineProperty(Promise.prototype, 'constructor', {
          configurable: true,
          writable: true,
          value: faultySpecies(),
        })
        return value
      },
      (call) => {
        try {
          return call()
        } finally {
          Reflect.defineProperty(Promise.prototype, 'constructor', original)
        }
      },
    )
  })

  it.each([
    ['preventExtensions', Object.preventExtensions],
    ['freeze', Object.freeze],
  ])('is a fault for a resolved instance of a subclass with a constructor that floats (%s)', async (_name, lock) => {
    class Float extends Promise<unknown> {
      constructor(executor: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) => void) {
        if (inSilence()) {
          floats()
        }
        super(executor)
      }
    }
    const make = () => {
      const value = Float.resolve(1)
      return lock(value)
    }
    await run(make)
  })

  it('is a fault for a resolved instance of a subclass with a constructor that wraps resolve', async () => {
    class Wrap extends Promise<unknown> {
      constructor(executor: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) => void) {
        super((_resolve, reject) => {
          executor(fail, reject)
        })
      }
    }
    const make = () =>
      Object.freeze(
        Reflect.construct(
          Promise,
          [
            (resolve: (value: unknown) => void) => {
              resolve(1)
            },
          ],
          Wrap,
        ) as object,
      )
    await run(make)
  })

  it('is a fault when the global Promise is replaced', async () => {
    const original = globalThis.Promise
    const value = Promise.reject(new Error('async boom'))
    await run(
      () => {
        // eslint-disable-next-line @typescript-eslint/no-extraneous-class
        globalThis.Promise = class Fake {} as unknown as PromiseConstructor
        return value
      },
      (call) => {
        try {
          return call()
        } finally {
          globalThis.Promise = original
        }
      },
    )
  })

  it('is a fault when Symbol.hasInstance of Promise gives false', async () => {
    const original = Reflect.getOwnPropertyDescriptor(Promise, Symbol.hasInstance)
    await run(
      () => Promise.reject(new Error('async boom')),
      (call) => {
        Object.defineProperty(Promise, Symbol.hasInstance, { configurable: true, value: () => false })
        try {
          return call()
        } finally {
          if (original) {
            Object.defineProperty(Promise, Symbol.hasInstance, original)
          } else {
            Reflect.deleteProperty(Promise, Symbol.hasInstance)
          }
        }
      },
    )
  })

  it('is a fault for a promise of another realm', async () => {
    await run(() => runInNewContext('Promise.reject(new Error("foreign"))') as unknown)
  })
})
