import { afterEach, describe, expect, it, vi } from 'vitest'
import { browserFrames } from './frames.js'

describe('browserFrames', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads the time of performance.now()', () => {
    vi.spyOn(performance, 'now').mockReturnValue(123.5)
    expect(browserFrames.now()).toBe(123.5)
  })

  it('requests and cancels a frame of the browser', () => {
    const request = vi.fn(() => 7)
    const cancel = vi.fn()
    vi.stubGlobal('requestAnimationFrame', request)
    vi.stubGlobal('cancelAnimationFrame', cancel)
    const callback = vi.fn()
    expect(browserFrames.request(callback)).toBe(7)
    expect(request).toHaveBeenCalledWith(callback)
    browserFrames.cancel(7)
    expect(cancel).toHaveBeenCalledWith(7)
  })
})
