import type { Handlers } from './AppBar.script.gen.js'

export default {
  changed: ({ renames }, { event }) => (event.props.includes('title') ? { renames: (renames ?? 0) + 1 } : undefined),
  'reset-title': () => ({ title: 'Wishem' }),
} satisfies Handlers<'reset-title'>
