import { task, type Script } from '@thrashplay/wishem-scripts'

export default {
  fail: task<Record<never, never>>(() => {
    throw new Error('The task failed on purpose.')
  }),
} satisfies Script<Record<never, never>, 'fail'>
