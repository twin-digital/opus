import type { Script } from '@thrashplay/wishem-scripts'
import { BLOCK, ENEMY, TYPES, aliveEnemies, boxOf, componentsOf, num, overlaps, playing, propsOf } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly alive: boolean | undefined
  readonly wave: number | undefined
  readonly hits: number | undefined
  readonly image: string | undefined
}

export default {
  'time/advance': ({ x, y, alive, wave, hits }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const current = num(propsOf(context, TYPES.formation).wave, 1)
    if (current !== num(wave, 1)) {
      // A new wave brings the block back.
      return { wave: current, alive: true, hits: 0 }
    }
    if (alive !== true) {
      return undefined
    }
    const self = context.self.component
    const shots = [...componentsOf(context, TYPES.playerShot), ...componentsOf(context, TYPES.enemyShot)]
    const box = { x: num(x), y: num(y), ...BLOCK }
    // An enemy that touches the block removes it at once. Each shot that hit it adds one hit.
    if (aliveEnemies(context).some((enemy) => enemy.props !== undefined && overlaps(box, boxOf(enemy.props, ENEMY)))) {
      return { alive: false }
    }
    const taken = num(hits) + shots.filter((shot) => shot.props?.hit === self).length
    if (taken === num(hits)) {
      return undefined
    }
    return { hits: taken, alive: taken < BLOCK.hits }
  },
} satisfies Script<Props>
