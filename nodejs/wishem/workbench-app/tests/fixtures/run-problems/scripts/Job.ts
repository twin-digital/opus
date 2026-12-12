import { task, type CustomEvent, type Script, type ScriptRefs } from '@thrashplay/wishem-scripts'

export default {
  fail: task<Record<never, never>, CustomEvent<'fail'>, ScriptRefs>(() => {
    throw new Error('The task failed on purpose.')
  }),
} satisfies Script<Record<never, never>, 'fail'>
