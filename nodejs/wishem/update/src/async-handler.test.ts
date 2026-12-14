import { createStore, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Checkpoint, type RecordedInput } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, UPDATE_START, createUpdate } from './update.js'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

type Handlers = LoadedScript['handlers']

const model: Model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [C1, C2].map((id) => ({ id, type: THING, enabled: true, fields: { [COUNT]: 0 } })),
    },
  ],
}

const open = (handlers: Handlers, record?: { start: Checkpoint; inputs: readonly RecordedInput[] }) => {
  const script: LoadedScript = { name: 'Count', code: '', componentType: THING, props: { count: COUNT }, handlers }
  return createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
    ...(record ? { record } : {}),
  })
}

const begin = async (handlers: Handlers) => {
  const hub = open(handlers)
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  await input.submit({ type: UPDATE_START })
  return {
    hub,
    tick: () => input.submit(timeInputs.advance(50)),
    store: () => hub.read().store as Model,
    update: () => hub.read()[UPDATE_ID] as UpdatePart,
    time: () => hub.read()[TIME_ID] as TimePart,
  }
}

const rejections: unknown[] = []
const onRejection = (reason: unknown) => rejections.push(reason)

/**
 * Lets the engine report each rejection that nobody handles.
 */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve))

const advance = (handler: () => unknown) => ({ 'time/advance': handler as unknown as Handlers['time/advance'] })

describe('a handler that returns a promise', () => {
  beforeEach(() => {
    rejections.length = 0
    process.on('unhandledRejection', onRejection)
  })
  afterEach(() => {
    process.off('unhandledRejection', onRejection)
  })

  it('is a fault of the script, and the store stays', async () => {
    const { tick, store, update, time } = await begin(advance(() => Promise.resolve({ count: 1 })))
    const before = store()
    expect((await tick()).ok).toBe(true)
    expect(store()).toBe(before)
    expect(time().ticks).toBe(1)
    expect(update().fault).toMatchObject({
      script: 'Count',
      event: 'time/advance',
      component: C1,
      message: 'The handler gives a promise.',
    })
  })

  it('raises no unhandled rejection when the promise rejects later', async () => {
    const { tick, update } = await begin(advance(() => Promise.reject(new Error('async boom'))))
    await tick()
    await settle()
    expect(rejections).toEqual([])
    expect(update().fault?.message).toBe('The handler gives a promise.')
  })

  it('stops at the first fault, and no later handler runs', async () => {
    const seen: string[] = []
    const { tick, update } = await begin(
      advance(function (this: unknown, ...args: unknown[]) {
        const { self } = args[1] as { self: { component: string } }
        seen.push(self.component)
        return Promise.reject(new Error('async boom'))
      }),
    )
    await tick()
    await settle()
    expect(rejections).toEqual([])
    expect(seen).toEqual([C1])
    expect(update().fault).toMatchObject({ component: C1, message: 'The handler gives a promise.' })
  })

  const PROMISE = 'The handler gives a promise.'
  const rejected = () => Promise.reject(new Error('async boom'))
  class Sub extends Promise<unknown> {}

  it.each<[string, () => unknown, string]>([
    [
      'a thenable that is not a promise',
      () => ({
        then: (resolve: () => void) => {
          resolve()
        },
      }),
      PROMISE,
    ],
    ['a thenable with no catch', () => ({ then: () => undefined }), PROMISE],
    [
      'a thenable whose async then rejects',
      () => ({
        // eslint-disable-next-line @typescript-eslint/require-await
        then: async () => {
          throw new Error('async then')
        },
      }),
      PROMISE,
    ],
    ['a promise with an own catch that is absent', () => Object.assign(rejected(), { catch: undefined }), PROMISE],
    [
      'a promise with an own catch that throws',
      () =>
        Object.assign(rejected(), {
          catch: () => {
            throw new Error('own catch')
          },
        }),
      PROMISE,
    ],
    [
      'a promise with an own then that does nothing',
      () => Object.assign(rejected(), { then: () => undefined }),
      PROMISE,
    ],
    ['a promise with an own then that is undefined', () => Object.assign(rejected(), { then: undefined }), PROMISE],
    ['a subclass of Promise', () => Sub.reject(new Error('async boom')), PROMISE],
    [
      'a then getter that throws',
      () =>
        Object.defineProperty({}, 'then', {
          get: () => {
            throw new Error('getter boom')
          },
        }),
      'getter boom',
    ],
    [
      'a proxy whose get trap throws',
      () =>
        new Proxy(
          {},
          {
            get: () => {
              throw new Error('trap boom')
            },
          },
        ),
      'trap boom',
    ],
  ])('is a fault and no unhandled rejection for %s', async (_name, make, message) => {
    const { tick, update } = await begin(advance(make))
    expect((await tick()).ok).toBe(true)
    await settle()
    expect(rejections).toEqual([])
    expect(update().fault?.message).toBe(message)
  })

  it('is a fault for a proxy of a rejected promise', async () => {
    const target = rejected()
    // The proxy hides the promise, so the rejection of the target cannot be handled.
    target.catch(() => undefined)
    const { tick, update } = await begin(advance(() => new Proxy(target, {})))
    await tick()
    await settle()
    expect(rejections).toEqual([])
    expect(update().fault?.message).toBe(PROMISE)
  })

  describe('a promise that resolves and holds code of the script', () => {
    const own = (promise: Promise<unknown>, value: unknown) =>
      Object.defineProperty(promise, 'constructor', { value, configurable: true })
    const fail = () => {
      throw new Error('script code')
    }
    // eslint-disable-next-line wishem/no-fixed-wait -- a slow fake: the test needs a result that settles late
    const late = () => new Promise<void>((resolve) => setTimeout(resolve, 20))
    const uncaught: unknown[] = []
    const onUncaught = (error: unknown) => uncaught.push(error)

    beforeEach(() => {
      uncaught.length = 0
      process.on('uncaughtException', onUncaught)
    })
    afterEach(() => {
      process.off('uncaughtException', onUncaught)
    })

    it.each<[string, () => unknown]>([
      [
        'a species that throws in the functions of the executor',
        () =>
          own(Promise.resolve(1), {
            [Symbol.species]: function (executor: (a: () => void, b: () => void) => void) {
              executor(fail, fail)
              return {}
            },
          }),
      ],
      [
        'a species whose executor function is async and rejects',
        () =>
          own(Promise.resolve(1), {
            [Symbol.species]: function (executor: (a: () => Promise<never>, b: () => void) => void) {
              executor(
                () => Promise.reject(new Error('script code')),
                () => undefined,
              )
              return {}
            },
          }),
      ],
      [
        'a species whose constructor floats a rejection',
        () =>
          own(Promise.resolve(1), {
            [Symbol.species]: function (executor: (a: () => void, b: () => void) => void) {
              void rejected()
              executor(
                () => undefined,
                () => undefined,
              )
              return {}
            },
          }),
      ],
      [
        'a species whose constructor throws in a timer',
        () =>
          own(Promise.resolve(1), {
            [Symbol.species]: function (executor: (a: () => void, b: () => void) => void) {
              setTimeout(fail, 1)
              executor(
                () => undefined,
                () => undefined,
              )
              return {}
            },
          }),
      ],
      [
        'a constructor getter that floats a rejection',
        () =>
          Object.defineProperty(Promise.resolve(1), 'constructor', {
            configurable: true,
            get: () => (void rejected(), Promise),
          }),
      ],
      [
        'a subclass whose constructor wraps resolve with a function that throws',
        () => {
          class Wrap extends Promise<unknown> {
            constructor(executor: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) => void) {
              super((_resolve, reject) => {
                executor(fail, reject)
              })
            }
          }
          return Reflect.construct(
            Promise,
            [
              (resolve: (value: unknown) => void) => {
                resolve(1)
              },
            ],
            Wrap,
          )
        },
      ],
    ])('raises no unhandled rejection and no exception for %s', async (_name, make) => {
      const { tick, update } = await begin(advance(make))
      expect((await tick()).ok).toBe(true)
      await late()
      expect(rejections).toEqual([])
      expect(uncaught).toEqual([])
      expect(update().fault?.message).toBe(PROMISE)
    })

    it('is a fault, and the replaced then of the engine does not run, when then of the engine is replaced', async () => {
      const native = Promise.prototype.then
      const { tick, update } = await begin(advance(() => Promise.resolve(1)))
      let fromSilence = 0
      let pending: ReturnType<typeof tick>
      // The replacement stays in place only during the synchronous call of the handler.
      Promise.prototype.then = function () {
        if (new Error('probe').stack?.includes('silence')) {
          fromSilence += 1
        }
        return Promise.reject(new Error('patched'))
      }
      try {
        pending = tick()
      } finally {
        Promise.prototype.then = native
      }
      await pending
      await late()
      expect(fromSilence).toBe(0)
      expect(rejections).toEqual([])
      expect(update().fault?.message).toBe(PROMISE)
    })
  })

  describe('at a second run of the record', () => {
    const faulting = advance(() => Promise.reject(new Error('async boom')))

    it('gives the same fault and the same state in a replay in a new hub', async () => {
      const { tick, hub, update } = await begin(faulting)
      await tick()
      const fault = update().fault
      expect(fault?.message).toBe(PROMISE)
      const again = open(faulting, { start: hub.recordStart(), inputs: hub.record() })
      expect((again.read()[UPDATE_ID] as UpdatePart).fault).toEqual(fault)
      expect(again.read()).toEqual(hub.read())
    })

    it('gives the same fault and the same state at a rewind', async () => {
      const { tick, hub, update } = await begin(faulting)
      const input = hub.attach({ id: 'rewinder', kind: 'input' })
      await tick()
      const fault = update().fault
      expect(fault?.message).toBe(PROMISE)
      const state = hub.read()
      const seq = hub.seq
      expect((await input.submit(hubInputs.rewind(1))).ok).toBe(true)
      expect(update().fault).toBeNull()
      expect((await input.submit(hubInputs.rewind(seq))).ok).toBe(true)
      expect(update().fault).toEqual(fault)
      expect(hub.read()).toEqual(state)
    })
  })
})
