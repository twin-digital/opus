import type { Script } from '@thrashplay/wishem-scripts'
import { BLOCK, ENEMY, PLAYER, PLAYER_SHOT, TOP, TYPES, num, playing, propsOf, targetOf } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly active: boolean | undefined
  readonly hit: string | undefined
  readonly image: string | undefined
}

const TARGETS = [
  { type: TYPES.enemy, ...ENEMY },
  { type: TYPES.shieldBlock, ...BLOCK },
]

// `hit` holds the ID of the component that the shot removed in this tick, and else an empty text.
export default {
  'time/advance': ({ x, y, active }, context) => {
    if (!playing(context)) {
      return undefined
    }
    if (active !== true) {
      const player = propsOf(context, TYPES.player)
      if (player.fire !== true) {
        return { hit: '' }
      }
      return {
        active: true,
        x: num(player.x) + (PLAYER.width - PLAYER_SHOT.width) / 2,
        y: num(player.y) - PLAYER_SHOT.height,
        hit: '',
      }
    }
    const next = num(y) - PLAYER_SHOT.speed
    if (next < TOP) {
      return { active: false, hit: '' }
    }
    const target = targetOf(context, { x: num(x), y: next, ...PLAYER_SHOT }, TARGETS)
    return target === undefined ? { y: next, hit: '' } : { active: false, y: next, hit: target }
  },
} satisfies Script<Props>
