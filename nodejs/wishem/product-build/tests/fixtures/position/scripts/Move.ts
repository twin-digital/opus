import type { Handlers } from './Move.script.gen.js'

export default {
  // Adds 1 to `x` of the target at each tick.
  'time/advance': (_props, context) => {
    const x = context.ref('target')?.x
    return x === undefined ? undefined : { through: { target: { x: x + 1 } } }
  },
} satisfies Handlers
