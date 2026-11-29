import type { Script } from '@thrashplay/wishem-scripts'

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
  reset: () => ({ count: 0 }),
} satisfies Script<{ readonly count: number | undefined }, 'reset'>
