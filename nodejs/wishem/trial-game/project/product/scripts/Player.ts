import type { Script } from '@thrashplay/wishem-scripts'
import { PLAYER, num, playing } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly move: number | undefined
  readonly fire: boolean | undefined
  readonly image: string | undefined
}

// The arrow keys set `move` to -1, 0, or 1. Space sets `fire`. See views/Player.input.json.
export default {
  'player-input': (_props, { event }) => {
    const { move, fire } = event.values
    return { move: typeof move === 'number' ? Math.sign(move) : 0, fire: fire === true }
  },
  'time/advance': ({ x, move }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const next = num(x, PLAYER.startX) + num(move) * PLAYER.speed
    return { x: Math.min(PLAYER.maxX, Math.max(PLAYER.minX, next)) }
  },
} satisfies Script<Props, 'player-input'>
