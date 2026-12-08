import type { Script } from '@thrashplay/wishem-scripts'

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
  reset: () => ({ count: 0 }),
  add: ({ count }, { event }) => {
    const { by } = event.values
    return typeof count === 'number' && typeof by === 'number' ? { count: count + by } : undefined
  },
} satisfies Script<{ readonly count: number | undefined }, 'reset' | 'add'>
