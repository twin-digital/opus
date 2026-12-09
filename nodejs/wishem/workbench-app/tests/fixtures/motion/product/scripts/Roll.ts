import type { Handlers } from './Roll.script.gen.js'

const MAX = 300

export default {
  // Moves `x` by `speed` in `ms`, and turns `speed` at each end.
  'time/advance': ({ x, speed }, { event }) => {
    const next = (x ?? 0) + ((speed ?? 0) * event.ms) / 1000
    if (next <= 0) {
      return { x: next, speed: Math.abs(speed ?? 0) }
    }
    return { x: next, speed: next >= MAX ? -Math.abs(speed ?? 0) : speed }
  },
} satisfies Handlers
