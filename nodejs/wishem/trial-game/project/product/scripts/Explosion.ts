import type { Script } from '@thrashplay/wishem-scripts'
import { EXPLOSION_FRAME_TICKS, EXPLOSION_TICKS, TYPES, componentsOf, num, playing, propsOf, text } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly timer: number | undefined
  readonly frame: number | undefined
  readonly image: string | undefined
}

// The explosion shows while `timer` is more than 0. `frame` is 0 to 3: each frame shows for 2 ticks.
export default {
  'time/advance': ({ timer }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const struck = context.component(text(propsOf(context, TYPES.playerShot).hit))
    if (struck?.componentType === TYPES.enemy) {
      return { x: num(struck.props?.x), y: num(struck.props?.y), timer: EXPLOSION_TICKS, frame: 0 }
    }
    const player = componentsOf(context, TYPES.player).at(0)
    if (player !== undefined && componentsOf(context, TYPES.enemyShot).some((shot) => shot.props?.hit === player.id)) {
      return { x: num(player.props?.x), y: num(player.props?.y), timer: EXPLOSION_TICKS, frame: 0 }
    }
    if (num(timer) <= 0) {
      return undefined
    }
    const left = num(timer) - 1
    return { timer: left, frame: Math.min(3, Math.floor((EXPLOSION_TICKS - left) / EXPLOSION_FRAME_TICKS)) }
  },
} satisfies Script<Props>
