import { task, type CustomEvent, type Script } from '@thrashplay/wishem-scripts'

export default {
  fail: task<Record<never, never>, CustomEvent<'fail'>>(() => {
    throw new Error('The task failed on purpose.')
  }),
} satisfies Script<Record<never, never>, 'fail'>
