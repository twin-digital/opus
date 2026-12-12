import type { Script } from '@thrashplay/wishem-scripts'

const boom = () => {
  throw new Error('boom')
}

export default { boom } satisfies Script<Record<never, never>, 'boom'>
