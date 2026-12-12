import type { Handlers } from './Runner.script.gen.js'

export default {
  'player-input': ({ sword, swings }, { event }) => {
    const { moveX, moveY, sword: next, gamepad } = event.values
    const pressed = next === true && sword !== true
    return {
      moveX: typeof moveX === 'number' ? moveX : 0,
      moveY: typeof moveY === 'number' ? moveY : 0,
      sword: next === true,
      pad: gamepad === true,
      ...(pressed ? { swings: (typeof swings === 'number' ? swings : 0) + 1 } : {}),
    }
  },
  'time/advance': ({ x, moveX }, { event }) => ({
    x: (typeof x === 'number' ? x : 0) + (typeof moveX === 'number' ? moveX : 0) * 70 * (event.ms / 1000),
  }),
} satisfies Handlers<'player-input'>
