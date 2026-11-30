import { createStore, type Model } from '@thrashplay/wishem-core'
import { TIME_ID, createTime, timeInputs, type TimePart } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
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

const begin = async (handlers: Handlers) => {
  const script: LoadedScript = { name: 'Count', componentType: THING, props: { count: COUNT }, handlers }
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
  })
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

/** Lets the engine report each rejection that nobody handles. */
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

  it('raises no unhandled rejection when a synchronous fault of a later handler follows', async () => {
    const { tick, update } = await begin(
      advance(function (this: unknown, ...args: unknown[]) {
        const { self } = args[1] as { self: { component: string } }
        if (self.component === C1) {
          return Promise.reject(new Error('async boom'))
        }
        throw new Error('sync boom')
      }),
    )
    await tick()
    await settle()
    expect(rejections).toEqual([])
    expect(update().fault).toMatchObject({ component: C1, message: 'The handler gives a promise.' })
  })

  it('is a fault for a thenable that is not a promise', async () => {
    const { tick, update } = await begin(
      advance(() => ({
        then: (resolve: (v: unknown) => void) => {
          resolve({})
        },
      })),
    )
    expect((await tick()).ok).toBe(true)
    expect(update().fault?.message).toBe('The handler gives a promise.')
  })

  it('is a fault when reading then throws', async () => {
    const { tick, update } = await begin(
      advance(() =>
        Object.defineProperty({}, 'then', {
          get: () => {
            throw new Error('getter boom')
          },
        }),
      ),
    )
    await tick()
    await settle()
    expect(rejections).toEqual([])
    expect(update().fault?.message).toBe('getter boom')
  })

  it('gives the same fault and the same state at a second run', async () => {
    const run = async () => {
      const { tick, hub, update } = await begin(advance(() => Promise.reject(new Error('async boom'))))
      await tick()
      return { fault: update().fault, state: hub.read() }
    }
    const first = await run()
    const second = await run()
    expect(second.fault).toEqual(first.fault)
    expect(second.state).toEqual(first.state)
  })
})
