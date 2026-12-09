/**
 * The source of the time and of the frames of a renderer.
 * The time of a callback and `now()` have the same origin, in milliseconds.
 */
export interface FrameSource {
  now(): number
  request(callback: (time: number) => void): number
  cancel(handle: number): void
}

/**
 * The frame source of the browser.
 */
export const browserFrames: FrameSource = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => {
    cancelAnimationFrame(handle)
  },
}
