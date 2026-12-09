// @vitest-environment node
import type { FrameSource } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import { createFrameStarts, stampFrames } from './stamp-frames.ts'

const fakeSource = () => {
  const callbacks = new Map<number, (time: number) => void>()
  const log: string[] = []
  let handle = 0
  const source: FrameSource = {
    now: () => 42,
    request: (callback) => {
      callbacks.set(++handle, callback)
      return handle
    },
    cancel: (cancelled) => {
      callbacks.delete(cancelled)
    },
  }
  return { source, callbacks, log }
}

describe('the frame source with stamps', () => {
  it('calls onStart with the time before the callback of the renderer', () => {
    const { source, callbacks, log } = fakeSource()
    const stamped = stampFrames(source, (start) => log.push(`start ${String(start)}`))

    const handle = stamped.request((time) => log.push(`frame ${String(time)}`))
    callbacks.get(handle)?.(7)

    expect(log).toEqual(['start 42', 'frame 7'])
    expect(stamped.now()).toBe(42)
  })

  it('cancels a request with the handle of the source', () => {
    const { source, callbacks } = fakeSource()
    const stamped = stampFrames(source, () => undefined)

    stamped.cancel(stamped.request(() => undefined))

    expect(callbacks.size).toBe(0)
  })
})

describe('the store of the frame starts', () => {
  it('changes the count and keeps the start until it is taken', () => {
    const starts = createFrameStarts()
    let notified = 0
    const stop = starts.subscribe(() => notified++)

    starts.start(10)
    starts.start(12)

    expect([starts.count(), notified]).toEqual([2, 2])
    expect(starts.take()).toBe(12)
    expect(starts.take()).toBeUndefined()
    expect(starts.count()).toBe(2)
    stop()
    starts.start(13)
    expect(notified).toBe(2)
  })
})
