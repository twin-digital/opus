import type { Script } from '@thrashplay/wishem-scripts'
import { EXPLOSION_TICKS, TYPES, componentsOf, num, playing, propsOf, text } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly timer: number | undefined
  readonly image: string | undefined
}

// The explosion shows while `timer` is more than 0.
export default {
  'time/advance': ({ timer }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const struck = context.component(text(propsOf(context, TYPES.playerShot).hit))
    if (struck?.componentType === TYPES.enemy) {
      return { x: num(struck.props?.x), y: num(struck.props?.y), timer: EXPLOSION_TICKS }
    }
    const player = componentsOf(context, TYPES.player).at(0)
    if (player !== undefined && componentsOf(context, TYPES.enemyShot).some((shot) => shot.props?.hit === player.id)) {
      return { x: num(player.props?.x), y: num(player.props?.y), timer: EXPLOSION_TICKS }
    }
    return num(timer) > 0 ? { timer: num(timer) - 1 } : undefined
  },
} satisfies Script<Props>
