import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Plain.script.gen.js'

export default {
  // Returns what an earlier task of the same task process left in a global.
  recall: task(() => Promise.resolve({ note: String((globalThis as { wishemStash?: string }).wishemStash) }), {
    timeLimit: 20,
  }),
} satisfies Handlers<'recall'>
