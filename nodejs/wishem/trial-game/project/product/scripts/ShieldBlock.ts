import type { Script } from '@thrashplay/wishem-scripts'
import { BLOCK, ENEMY, TYPES, aliveEnemies, boxOf, componentsOf, num, overlaps, playing, propsOf } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly alive: boolean | undefined
  readonly wave: number | undefined
  readonly image: string | undefined
}

export default {
  'time/advance': ({ x, y, alive, wave }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const current = num(propsOf(context, TYPES.formation).wave, 1)
    if (current !== num(wave, 1)) {
      // A new wave brings the block back.
      return { wave: current, alive: true }
    }
    if (alive !== true) {
      return undefined
    }
    const self = context.self.component
    const shots = [...componentsOf(context, TYPES.playerShot), ...componentsOf(context, TYPES.enemyShot)]
    const box = { x: num(x), y: num(y), ...BLOCK }
    const removed =
      shots.some((shot) => shot.props?.hit === self) ||
      aliveEnemies(context).some((enemy) => enemy.props !== undefined && overlaps(box, boxOf(enemy.props, ENEMY)))
    return removed ? { alive: false } : undefined
  },
} satisfies Script<Props>
