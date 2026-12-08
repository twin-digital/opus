import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Trim.script.gen.js'

export default {
  // Runs when a write through a reference changed a prop. Only a new `round` gives a result.
  changed: task(
    async ({ image, round, next }, { event, bytes }) => {
      if (!(event as { props?: readonly string[] }).props?.includes('round')) {
        return undefined
      }
      const size = (await bytes.get(image ?? ''))?.length ?? 0
      return {
        size,
        seen: round,
        ...(next === undefined ? {} : { through: { next: { round: (round ?? 0) + 1 } } }),
      }
    },
    { timeLimit: 20 },
  ),
} satisfies Handlers
