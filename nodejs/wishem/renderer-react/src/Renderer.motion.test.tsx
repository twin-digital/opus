import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type ModelSubsystem, type Port } from '@thrashplay/wishem-hub'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { collectViews, type ViewProps } from './collect-views.js'
import type { FrameSource } from './frames.js'
import { Renderer } from './Renderer.js'

const BALL = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const ROOM = 'ct_aaaaaaaa-0000-4000-8000-000000000002'
const F_X = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const F_JUMP = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const F_TILES = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
const E_BALL = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E_ROOM = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const C_BALL = 'c_00000000-0000-4000-8000-000000000031'
const C_ROOM = 'c_00000000-0000-4000-8000-000000000032'

const inputs = storeInputs()

const modelOf = (smooth: boolean): Model => ({
  assets: [],
  definitions: [
    {
      id: BALL,
      label: 'Ball',
      fields: [
        { id: F_X, label: 'x', type: 'number', ...(smooth ? { smooth: true } : {}) },
        { id: F_JUMP, label: 'jump', type: 'number' },
      ],
    },
    { id: ROOM, label: 'Room', fields: [{ id: F_TILES, label: 'tiles', type: 'string' }] },
  ],
  entities: [
    {
      id: E_BALL,
      enabled: true,
      components: [{ id: C_BALL, type: BALL, enabled: true, fields: { [F_X]: 0, [F_JUMP]: 0 } }],
    },
    {
      id: E_ROOM,
      enabled: true,
      components: [{ id: C_ROOM, type: ROOM, enabled: true, fields: { [F_TILES]: 'abc' } }],
    },
  ],
})

interface Advance {
  ms: number
  x?: number
  jump?: number
}

const time: ModelSubsystem<{ now: number; ticks: number; running: boolean }> = {
  id: 'time',
  inputs: ['time/advance'],
  initial: { now: 0, ticks: 0, running: true },
  apply: (part, input) => ({
    ...part,
    now: part.now + (input.payload as Advance).ms,
    ticks: part.ticks + 1,
  }),
}

/**
 * The store, and the write of `x` and `jump` in the same event as a tick.
 */
const storeWithTick = (model: Model): ModelSubsystem<Model> => {
  const base = createStore({ model })
  return {
    ...base,
    inputs: [...base.inputs, 'time/advance'],
    apply: (part, input, context) => {
      if (input.type !== 'time/advance') {
        return base.apply(part, input, context)
      }
      const { x, jump } = input.payload as Advance
      let next = part
      for (const [field, value] of [
        [F_X, x],
        [F_JUMP, jump],
      ] as const) {
        if (value !== undefined) {
          next = base.apply(
            next,
            { ...input, type: 'store/set-field', payload: { component: C_BALL, field, value } },
            context,
          )
        }
      }
      return next
    },
  }
}

const fakeFrames = () => {
  let now = 0
  let next = 1
  const pending = new Map<number, (time: number) => void>()
  const source: FrameSource = {
    now: () => now,
    request: (callback) => {
      pending.set(next, callback)
      return next++
    },
    cancel: (handle) => {
      pending.delete(handle)
    },
  }
  return {
    source,
    pending: () => pending.size,
    /**
     * Sets the time and runs the pending callbacks inside `act`.
     */
    frameAt: (time: number) => {
      now = time
      const callbacks = [...pending.values()]
      pending.clear()
      act(() => {
        callbacks.forEach((callback) => {
          callback(time)
        })
      })
    },
  }
}

describe('Renderer motion', () => {
  let container: HTMLDivElement
  let root: Root
  let ballCalls: unknown[]
  let roomCalls: number

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    ballCalls = []
    roomCalls = 0
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  const views = collectViews(
    {
      './views/Ball.view.json': { default: { kind: 'react', componentType: BALL, props: { x: F_X, jump: F_JUMP } } },
      './views/Room.view.json': { default: { kind: 'react', componentType: ROOM, props: { tiles: F_TILES } } },
    },
    {
      './views/Ball.tsx': {
        default: ({ x, jump }: ViewProps): ReactNode => {
          ballCalls.push({ x, jump })
          return <span className='ball'>{`${String(x as number)}|${String(jump as number)}`}</span>
        },
      },
      './views/Room.tsx': {
        default: (): ReactNode => {
          roomCalls += 1
          return <span className='room' />
        },
      },
    },
  )

  const start = (smooth = true, frames = fakeFrames()) => {
    const hub = createHub({ subsystems: [time, storeWithTick(modelOf(smooth))] })
    hub.start()
    const input = hub.attach({ id: 'tester', kind: 'input' })
    const output = hub.attach({ id: 'screen', kind: 'output' })
    act(() => {
      root.render(<Renderer port={output} views={views} frames={frames.source} />)
    })
    return { hub, input, output, frames }
  }

  const advance = async (input: Port, payload: Advance) => {
    await act(async () => {
      const result = await input.submit({ type: 'time/advance', payload })
      expect(result.ok).toBe(true)
    })
  }

  const ball = () => container.querySelector('.ball')?.textContent
  const storeX = (output: Port) => (output.read().store as Model).entities[0]?.components[0]?.fields[F_X]

  it('draws the value from before the tick in the commit of the tick', async () => {
    const { input } = start()
    await advance(input, { ms: 50, x: 3 })
    expect(ball()).toBe('0|0')
  })

  it('draws half of the value 25 ms into a tick of 50 ms, and keeps the store value', async () => {
    const { input, output, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    frames.frameAt(25)
    expect(ball()).toBe('1.5|0')
    expect(storeX(output)).toBe(3)
  })

  it('draws the value of the model at the end and asks for no next frame', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    frames.frameAt(50)
    expect(ball()).toBe('3|0')
    expect(frames.pending()).toBe(0)
  })

  it('draws a field with no key smooth at once, with no frame', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, jump: 3 })
    expect(ball()).toBe('0|3')
    expect(frames.pending()).toBe(0)
  })

  it('queues a blend that arrives during a blend after it', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    frames.frameAt(30)
    await advance(input, { ms: 50, x: 6 })
    frames.frameAt(55)
    expect(ball()).toBe('3.3|0')
  })

  it('draws the value of a step back at once, with no frame', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    frames.frameAt(60)
    await advance(input, { ms: 50, x: 6 })
    frames.frameAt(85)
    expect(ball()).toBe('4.5|0')
    expect(frames.pending()).toBe(1)
    await act(async () => {
      expect((await input.submit(hubInputs.rewind(1))).ok).toBe(true)
    })
    expect(ball()).toBe('3|0')
    expect(frames.pending()).toBe(0)
  })

  it('draws a write with no tick at once', async () => {
    const { input, frames } = start()
    await act(async () => {
      await input.submit(inputs.setField({ component: C_BALL, field: F_X, value: 40 }))
    })
    expect(ball()).toBe('40|0')
    expect(frames.pending()).toBe(0)
  })

  it('keeps a blend through a write of a different component', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    await act(async () => {
      await input.submit(inputs.setField({ component: C_ROOM, field: F_TILES, value: 'abd' }))
    })
    frames.frameAt(25)
    expect(ball()).toBe('1.5|0')
  })

  it('asks for no frame when no field is smooth', async () => {
    const { input, frames } = start(false)
    for (let index = 1; index <= 10; index += 1) {
      await advance(input, { ms: 50, x: index })
    }
    expect(frames.pending()).toBe(0)
    expect(ball()).toBe('10|0')
  })

  it('cancels the frame request at an unmount', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    expect(frames.pending()).toBe(1)
    act(() => {
      root.unmount()
    })
    expect(frames.pending()).toBe(0)
    root = createRoot(container)
  })

  it('calls only the view of the ball at a frame', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    const room = roomCalls
    const calls = ballCalls.length
    frames.frameAt(25)
    expect(ballCalls.length).toBe(calls + 1)
    expect(roomCalls).toBe(room)
  })

  it('leaves the record with the inputs of the test only', async () => {
    const { hub, input, frames } = start()
    for (let index = 1; index <= 10; index += 1) {
      await advance(input, { ms: 50, x: index })
      frames.frameAt(index * 50 + 25)
    }
    expect(hub.record().map(({ source }) => source)).toEqual(Array<string>(10).fill('tester'))
  })

  const startHub = (subsystems: ModelSubsystem<never>[] = [time, storeWithTick(modelOf(true))] as never) => {
    const hub = createHub({ subsystems })
    hub.start()
    return {
      hub,
      input: hub.attach({ id: 'tester', kind: 'input' }),
      output: hub.attach({ id: 'screen', kind: 'output' }),
    }
  }

  it('does not call the view of the room at a tick that moves the ball', async () => {
    const { input } = start()
    const room = roomCalls
    const calls = ballCalls.length
    await advance(input, { ms: 50, x: 3 })
    expect(ballCalls.length).toBeGreaterThan(calls)
    expect(roomCalls).toBe(room)
  })

  it('calls the view of the room again when an input sets its field', async () => {
    const { input } = start()
    const room = roomCalls
    await act(async () => {
      await input.submit(inputs.setField({ component: C_ROOM, field: F_TILES, value: 'abd' }))
    })
    expect(roomCalls).toBe(room + 1)
  })

  it('draws at once the first state of a new port, and blends from the next tick of that port', async () => {
    const { input, frames } = start()
    await advance(input, { ms: 50, x: 90 })
    frames.frameAt(50)
    expect(ball()).toBe('90|0')
    const next = startHub()
    act(() => {
      root.render(<Renderer port={next.output} views={views} frames={frames.source} />)
    })
    expect(ball()).toBe('0|0')
    expect(frames.pending()).toBe(0)
    await advance(next.input, { ms: 50, x: 3 })
    frames.frameAt(75)
    expect(ball()).toBe('1.5|0')
  })

  it('draws a change of a smooth field at once when the state has no part time', async () => {
    const { input, output } = startHub([createStore({ model: modelOf(true) })] as never)
    const frames = fakeFrames()
    act(() => {
      root.render(<Renderer port={output} views={views} frames={frames.source} />)
    })
    await act(async () => {
      await input.submit(inputs.setField({ component: C_BALL, field: F_X, value: 3 }))
    })
    expect(ball()).toBe('3|0')
    expect(frames.pending()).toBe(0)
  })

  it.each(['port', 'views', 'frames'] as const)('cancels the frame request at a new %s', async (change) => {
    const { input, output, frames } = start()
    await advance(input, { ms: 50, x: 3 })
    expect(frames.pending()).toBe(1)
    const other = fakeFrames()
    const next = startHub()
    act(() => {
      root.render(
        <Renderer
          port={change === 'port' ? next.output : output}
          views={change === 'views' ? collectViews({}, {}) : views}
          frames={change === 'frames' ? other.source : frames.source}
        />,
      )
    })
    expect(frames.pending()).toBe(0)
    expect(other.pending()).toBe(0)
  })

  it('leaves the part store equal to the part store with no renderer after 10 ticks', async () => {
    const { input, output, frames } = start()
    const bare = startHub()
    for (let index = 1; index <= 10; index += 1) {
      await advance(input, { ms: 50, x: index })
      frames.frameAt(index * 50 + 25)
      await bare.input.submit({ type: 'time/advance', payload: { ms: 50, x: index } })
    }
    expect(output.read().store).toEqual(bare.output.read().store)
    expect(storeX(output)).toBe(10)
  })

  it('uses requestAnimationFrame of the browser with no prop frames', async () => {
    const request = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(7)
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    const hub = createHub({ subsystems: [time, storeWithTick(modelOf(true))] })
    hub.start()
    const input = hub.attach({ id: 'tester', kind: 'input' })
    const output = hub.attach({ id: 'screen', kind: 'output' })
    act(() => {
      root.render(<Renderer port={output} views={views} />)
    })
    await advance(input, { ms: 50, x: 3 })
    expect(request).toHaveBeenCalled()
    act(() => {
      root.unmount()
    })
    expect(cancel).toHaveBeenCalledWith(7)
    root = createRoot(container)
  })
})
