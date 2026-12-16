import type { Script } from '@thrashplay/wishem-scripts'
import { TYPES, componentsOf, num, propsOf, text } from './rules.ts'

interface Props {
  readonly score: number | undefined
  readonly lives: number | undefined
  readonly wave: number | undefined
  readonly state: string | undefined
  readonly background: string | undefined
  readonly livesIcon: string | undefined
  readonly sprites: readonly string[] | undefined
}

// The entity of the game is the last entity, so this handler reads what each other script did in the tick.
export default {
  'time/advance': ({ score, lives, state }, context) => {
    if (state === 'over') {
      return undefined
    }
    const struck = context.component(text(propsOf(context, TYPES.playerShot).hit))
    const points = struck?.componentType === TYPES.enemy ? num(struck.props?.points) : 0
    const player = componentsOf(context, TYPES.player).at(0)
    const hits = componentsOf(context, TYPES.enemyShot).filter((shot) => shot.props?.hit === player?.id).length
    const left = Math.max(0, num(lives) - hits)
    const formation = propsOf(context, TYPES.formation)
    return {
      score: num(score) + points,
      lives: left,
      wave: num(formation.wave, 1),
      state: left === 0 || formation.landed === true ? 'over' : 'playing',
    }
  },
} satisfies Script<Props>
