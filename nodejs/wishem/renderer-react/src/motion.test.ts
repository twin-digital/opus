import type { Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import type { FrameSource } from './frames.js'
import { createMotionStore, nextMotion, timePointOf, valueAt, type MotionState, type PortLike } from './motion.js'

const CT_BALL = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const FLD_X = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const FLD_PLAIN = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const FLD_NAME = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
const BALL = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const OTHER = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const C_BALL = 'c_aaaaaaaa-0000-4000-8000-000000000031'
const C_OTHER = 'c_aaaaaaaa-0000-4000-8000-000000000032'
const KEY_X = `${C_BALL} ${FLD_X}`

const model = (
  x: unknown,
  options: { smooth?: boolean; plain?: unknown; other?: unknown; ballComponent?: string } = {},
): Model => ({
  definitions: [
    {
      id: CT_BALL,
      label: 'Ball',
      fields: [
        { id: FLD_X, label: 'x', type: 'number', ...(options.smooth === false ? {} : { smooth: true }) },
        { id: FLD_PLAIN, label: 'plain', type: 'number' },
        { id: FLD_NAME, label: 'name', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: BALL,
      enabled: true,
      components: [
        {
          id: options.ballComponent ?? C_BALL,
          type: CT_BALL,
          enabled: true,
          fields: { [FLD_X]: x as number, [FLD_PLAIN]: (options.plain ?? 0) as number },
        },
      ],
    },
    {
      id: OTHER,
      enabled: true,
      components: [
        {
          id: C_OTHER,
          type: CT_BALL,
          enabled: true,
          fields: { [FLD_X]: 0, [FLD_PLAIN]: (options.other ?? 0) as number },
        },
      ],
    },
  ],
  assets: [],
})

const empty: MotionState = { model: undefined, time: undefined, blends: new Map() }
const tp = (ticks: number, now: number) => ({ now, ticks })

/**
 * The state after the model at the time point, as the first state.
 */
const first = (m: Model, ticks = 0, now = 0): MotionState => nextMotion(empty, m, tp(ticks, now), 0)

describe('timePointOf', () => {
  it('reads now and ticks', () => {
    expect(timePointOf({ now: 50, ticks: 1, running: true })).toEqual({ now: 50, ticks: 1 })
  })

  it('gives undefined for a value that is not a part time', () => {
    expect(timePointOf(undefined)).toBeUndefined()
    expect(timePointOf(null)).toBeUndefined()
    expect(timePointOf('x')).toBeUndefined()
    expect(timePointOf({ now: 1 })).toBeUndefined()
    expect(timePointOf({ now: '1', ticks: 1 })).toBeUndefined()
    expect(timePointOf({ now: 1, ticks: Number.NaN })).toBeUndefined()
  })
})

describe('valueAt', () => {
  const blend = { from: 0, to: 3, start: 100, length: 50 }

  it('moves in the time of the length', () => {
    expect(valueAt(blend, 125)).toBe(1.5)
  })

  it('gives from at a time before start', () => {
    expect(valueAt(blend, 90)).toBe(0)
  })

  it('gives to at the end and after it', () => {
    expect(valueAt(blend, 150)).toBe(3)
    expect(valueAt(blend, 900)).toBe(3)
  })
})

describe('nextMotion', () => {
  it('draws the first state at once', () => {
    const state = first(model(0))
    expect(state.blends.size).toBe(0)
    expect(state.time).toEqual(tp(0, 0))
  })

  it('starts a blend at the next tick (half of a tick)', () => {
    const state = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    expect(state.blends.get(KEY_X)).toEqual({ from: 0, to: 3, start: 1000, length: 50 })
    expect(valueAt(state.blends.get(KEY_X)!, 1025)).toBe(1.5)
  })

  it('ends the blend at the length', () => {
    const state = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    expect(valueAt(state.blends.get(KEY_X)!, 1050)).toBe(3)
  })

  it('queues the new blend after the running blend when the tick arrives during it', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(6), tp(2, 100), 1030)
    const blend = two.blends.get(KEY_X)!
    expect(blend).toMatchObject({ from: 0, to: 3, start: 1000, length: 50 })
    expect(blend.next).toEqual({ from: 3, to: 6, start: 1050, length: 50 })
    expect(valueAt(blend, 1025)).toBeCloseTo(1.5)
    expect(valueAt(blend, 1055)).toBeCloseTo(3.3)
    expect(valueAt(blend, 1100)).toBe(6)
  })

  it('plays two ticks that arrive together one after the other at the same speed', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 16), 1000)
    const two = nextMotion(one, model(6), tp(2, 32), 1001)
    const blend = two.blends.get(KEY_X)!
    const speeds = [1000, 1008, 1016, 1024, 1032].map((time, index, all) =>
      index === 0 ? 0 : valueAt(blend, time) - valueAt(blend, all[index - 1]),
    )
    expect(speeds.slice(1).map((speed) => Number(speed.toFixed(6)))).toEqual([1.5, 1.5, 1.5, 1.5])
  })

  it('starts the queued blend at the arrival when the running blend ended', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 16), 1000)
    const two = nextMotion(one, model(6), tp(2, 32), 1020)
    expect(two.blends.get(KEY_X)).toEqual({ from: 3, to: 6, start: 1020, length: 16 })
  })

  it('drops the segments that ended when a new blend starts', () => {
    let state = nextMotion(first(model(0)), model(1), tp(1, 16), 1000)
    state = nextMotion(state, model(2), tp(2, 32), 1001)
    state = nextMotion(state, model(3), tp(3, 48), 1020)
    const blend = state.blends.get(KEY_X)!
    expect(blend).toMatchObject({ from: 1, to: 2, start: 1016 })
    expect(blend.next).toEqual({ from: 2, to: 3, start: 1032, length: 16 })
  })

  it('keeps at most 3 segments and drops the oldest one first', () => {
    let state = nextMotion(first(model(0)), model(1), tp(1, 16), 1000)
    for (const value of [2, 3, 4, 5]) {
      state = nextMotion(state, model(value), tp(value, value * 16), 1000)
    }
    const blend = state.blends.get(KEY_X)!
    const segments = [blend, blend.next, blend.next?.next]
    expect(segments.map((segment) => segment?.to)).toEqual([3, 4, 5])
    expect(blend.next?.next?.next).toBeUndefined()
    expect(blend).toMatchObject({ from: 2, start: 1000 })
    expect(blend.next).toMatchObject({ from: 3, start: 1016 })
    expect(blend.next?.next).toMatchObject({ from: 4, start: 1032 })
    expect(valueAt(blend, 1048)).toBe(5)
  })

  it('keeps the queued blends at a tick that does not change the value', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 16), 1000)
    const two = nextMotion(one, model(6), tp(2, 32), 1001)
    const three = nextMotion(two, model(6), tp(3, 48), 1002)
    expect(three.blends.get(KEY_X)).toBe(two.blends.get(KEY_X))
  })

  it('starts the new blend from the old value when the old blend ended', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(6), tp(2, 100), 1200)
    expect(two.blends.get(KEY_X)).toEqual({ from: 3, to: 6, start: 1200, length: 50 })
  })

  it('makes no blend for a field that jumps', () => {
    const state = nextMotion(first(model(0, { smooth: false })), model(3, { smooth: false }), tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend for a field of the type string or an unchanged number', () => {
    const state = nextMotion(first(model(0, { plain: 1 })), model(0, { plain: 2 }), tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend at a step back, and the restored value differs from the drawn value and the value before', () => {
    const one = nextMotion(first(model(0), 0, 0), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(6), tp(2, 100), 1050)
    const back = nextMotion(two, model(3), tp(1, 50), 1060)
    expect(back.blends.size).toBe(0)
    expect(back.model).toEqual(model(3))
  })

  it('makes no blend for a gap of 2 ticks', () => {
    const state = nextMotion(first(model(0)), model(3), tp(2, 100), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend for a write with the same ticks (a write while paused)', () => {
    const state = nextMotion(first(model(6), 5, 250), model(40), tp(5, 250), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend when now does not grow', () => {
    const state = nextMotion(first(model(0), 0, 50), model(3), tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('keeps a blend when a write changes a different component', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(3, { other: 9 }), tp(1, 50), 1010)
    expect(two.blends.get(KEY_X)).toEqual(one.blends.get(KEY_X))
  })

  it('keeps a blend at the next tick when the value does not change', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(3), tp(2, 100), 1020)
    expect(two.blends.get(KEY_X)).toEqual(one.blends.get(KEY_X))
  })

  it('removes a blend that ended', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(3), tp(2, 100), 1050)
    expect(two.blends.size).toBe(0)
  })

  it('removes a blend whose field is no longer smooth', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(3, { smooth: false }), tp(2, 100), 1010)
    expect(two.blends.size).toBe(0)
  })

  it('removes a blend whose component is gone', () => {
    const one = nextMotion(first(model(0)), model(3), tp(1, 50), 1000)
    const two = nextMotion(one, model(3, { ballComponent: 'c_aaaaaaaa-0000-4000-8000-000000000099' }), tp(2, 100), 1010)
    expect(two.blends.size).toBe(0)
  })

  it('makes no blend with no part time', () => {
    const one = nextMotion(empty, model(0), undefined, 0)
    const two = nextMotion(one, model(3), undefined, 1000)
    expect(two.blends.size).toBe(0)
    expect(two.time).toBeUndefined()
  })

  it('makes no blend for a component that is new', () => {
    const two = nextMotion(
      first(model(0, { ballComponent: 'c_aaaaaaaa-0000-4000-8000-000000000099' })),
      model(3),
      tp(1, 50),
      1000,
    )
    expect(two.blends.has(KEY_X)).toBe(false)
  })

  it('makes no blend when the last value was not a number', () => {
    const state = nextMotion(first(model('a')), model(3), tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend when the new value is not a number', () => {
    const state = nextMotion(first(model(0)), model('a'), tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
  })

  it('makes no blend after a stop and a start (a new first state)', () => {
    const drawn = nextMotion(first(model(0), 29, 1450), model(90), tp(30, 1500), 2000)
    expect(drawn.blends.size).toBe(1)
    const fresh = nextMotion(empty, model(0), tp(0, 0), 3000)
    expect(fresh.blends.size).toBe(0)
  })

  it('makes no blend when the model is missing', () => {
    const state = nextMotion(first(model(0)), undefined, tp(1, 50), 1000)
    expect(state.blends.size).toBe(0)
    expect(state.model).toBeUndefined()
  })
})

interface Harness {
  store: ReturnType<typeof createMotionStore>
  frames: FrameSource & {
    time: number
    pending: Map<number, (time: number) => void>
    requests: number
    cancels: number[]
  }
  port: PortLike & { set(store: Model, time: unknown): void }
}

const harness = (): Harness => {
  let joined: Record<string, unknown> = { store: model(0), time: { now: 0, ticks: 0, running: true } }
  const listeners = new Set<() => void>()
  const port = {
    read: () => joined,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(store: Model, time: unknown) {
      joined = { store, time }
      listeners.forEach((listener) => {
        listener()
      })
    },
    listeners,
  }
  let handle = 0
  const frames = {
    time: 1000,
    pending: new Map<number, (time: number) => void>(),
    requests: 0,
    cancels: [] as number[],
    now() {
      return this.time
    },
    request(callback: (time: number) => void) {
      handle += 1
      this.requests += 1
      this.pending.set(handle, callback)
      return handle
    },
    cancel(h: number) {
      this.cancels.push(h)
      this.pending.delete(h)
    },
  }
  return { store: createMotionStore(port as never, frames), frames, port: port as never }
}

const runFrame = (h: Harness, time: number): void => {
  h.frames.time = time
  const [[handle, callback]] = [...h.frames.pending]
  h.frames.pending.delete(handle)
  callback(time)
}

describe('createMotionStore', () => {
  it('reads the state before the first listener', () => {
    const h = harness()
    expect(h.store.read().model).toEqual(model(0))
    expect(h.frames.requests).toBe(0)
  })

  it('keeps the same state while the port gives the same parts', () => {
    const h = harness()
    expect(h.store.read()).toBe(h.store.read())
  })

  it('asks for one frame while a blend runs and sets the frame time', () => {
    const h = harness()
    const frameTimes: number[] = []
    h.store.subscribe(() => undefined)
    h.store.subscribeFrame(() => frameTimes.push(h.store.readFrame()))
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    expect(h.frames.requests).toBe(1)
    runFrame(h, 1025)
    expect(h.frames.requests).toBe(2)
    expect(frameTimes).toEqual([1025])
    expect(valueAt(h.store.read().blends.get(KEY_X)!, h.store.readFrame())).toBe(1.5)
    runFrame(h, 1030)
    expect(h.frames.requests).toBe(3)
    expect(h.frames.pending.size).toBe(1)
  })

  it('stops the requests when the blend ends and gives the end time', () => {
    const h = harness()
    h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    runFrame(h, 1060)
    expect(h.frames.pending.size).toBe(0)
    expect(h.frames.requests).toBe(1)
    expect(h.store.readFrame()).toBe(1060)
    expect(h.store.read().blends.size).toBe(0)
  })

  it('asks for no frame with no blend', () => {
    const h = harness()
    h.store.subscribe(() => undefined)
    for (let i = 1; i <= 10; i += 1) {
      h.port.set(model(0, { plain: i }), { now: i * 50, ticks: i, running: true })
    }
    expect(h.frames.requests).toBe(0)
  })

  it('cancels the request at a jump', () => {
    const h = harness()
    h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    h.port.set(model(0), { now: 0, ticks: 0, running: true })
    expect(h.frames.cancels).toEqual([1])
    expect(h.frames.pending.size).toBe(0)
  })

  it('cancels the request at close', () => {
    const h = harness()
    h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    h.store.close()
    expect(h.frames.cancels).toEqual([1])
    expect(h.frames.pending.size).toBe(0)
  })

  it('unsubscribes from the port and cancels at the loss of the last listener', () => {
    const h = harness()
    const off = h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    off()
    expect(h.frames.cancels).toEqual([1])
    expect((h.port as unknown as { listeners: Set<unknown> }).listeners.size).toBe(0)
  })

  it('tells the listeners at an event of the port', () => {
    const h = harness()
    let calls = 0
    h.store.subscribe(() => (calls += 1))
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    expect(calls).toBe(1)
  })
  it('asks for a frame at a first subscribe after read() found a blend', () => {
    const h = harness()
    h.store.read()
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    expect(h.store.read().blends.size).toBe(1)
    h.store.subscribe(() => undefined)
    expect(h.frames.pending.size).toBe(1)
    runFrame(h, 1060)
    expect(h.frames.pending.size).toBe(0)
  })

  it('asks for a frame at a subscribe after close while a blend runs', () => {
    const h = harness()
    h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    h.store.close()
    expect(h.frames.pending.size).toBe(0)
    h.store.subscribe(() => undefined)
    expect(h.frames.pending.size).toBe(1)
    runFrame(h, 1060)
    expect(h.frames.pending.size).toBe(0)
  })

  it('asks for a frame at a subscribe after the last listener left while a blend runs', () => {
    const h = harness()
    const off = h.store.subscribe(() => undefined)
    h.port.set(model(3), { now: 50, ticks: 1, running: true })
    off()
    h.store.subscribe(() => undefined)
    expect(h.frames.pending.size).toBe(1)
  })
})
