import type { Handlers } from './Count.script.gen.js'

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
} satisfies Handlers
