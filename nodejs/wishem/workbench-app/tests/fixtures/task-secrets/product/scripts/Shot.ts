import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Shot.script.gen.js'

export default {
  shout: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'].toUpperCase() }), {
    timeLimit: 20,
  }),
  leak: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'] }), { timeLimit: 20 }),
} satisfies Handlers<'shout' | 'leak'>
