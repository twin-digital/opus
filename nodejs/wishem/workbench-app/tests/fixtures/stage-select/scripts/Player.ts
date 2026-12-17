import type { Handlers } from './Player.script.gen.js'

export default {
  jump: ({ jumps }) => ({ jumps: (jumps ?? 0) + 1 }),
} satisfies Handlers<'jump'>
