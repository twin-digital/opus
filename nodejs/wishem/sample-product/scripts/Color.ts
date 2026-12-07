import type { Handlers } from './Color.script.gen.js'

/**
 * The colors of the sample entity, in the order of the ticks. The first color is the color of the model.
 */
const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207']

export default {
  'time/advance': (_props, { event }) => ({ color: COLORS[event.ticks % COLORS.length] }),
} satisfies Handlers
