import type { Script } from '@thrashplay/wishem-scripts'
import {
  BLOCK,
  ENEMY,
  ENEMY_SHOT,
  PLAYER,
  STAGE,
  TYPES,
  aliveEnemies,
  boxOf,
  componentsOf,
  num,
  overlaps,
  playing,
  targetOf,
} from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly active: boolean | undefined
  readonly hit: string | undefined
  readonly image: string | undefined
}

const BLOCKS = [{ type: TYPES.shieldBlock, ...BLOCK }]

// `hit` holds the ID of the shield block or of the player that the shot hit in this tick, and else an empty text.
export default {
  'time/advance': ({ x, y, active }, context) => {
    if (!playing(context)) {
      return undefined
    }
    if (active !== true) {
      const enemies = aliveEnemies(context)
      if (enemies.length === 0 || context.random() >= ENEMY_SHOT.chance) {
        return { hit: '' }
      }
      // A random column fires. The lowest enemy of the column is the one that fires.
      const column = enemies[Math.floor(context.random() * enemies.length)]?.props?.column
      const shooter = enemies
        .filter((enemy) => enemy.props?.column === column)
        .reduce((low, enemy) => (num(enemy.props?.row) > num(low.props?.row) ? enemy : low))
      return {
        active: true,
        x: num(shooter.props?.x) + (ENEMY.width - ENEMY_SHOT.width) / 2,
        y: num(shooter.props?.y) + ENEMY.height,
        hit: '',
      }
    }
    const next = num(y) + ENEMY_SHOT.speed
    if (next >= STAGE.height) {
      return { active: false, hit: '' }
    }
    const box = { x: num(x), y: next, ...ENEMY_SHOT }
    const block = targetOf(context, box, BLOCKS)
    if (block !== undefined) {
      return { active: false, y: next, hit: block }
    }
    const player = componentsOf(context, TYPES.player).at(0)
    if (player?.props !== undefined && overlaps(box, boxOf(player.props, PLAYER))) {
      return { active: false, y: next, hit: player.id }
    }
    return { y: next, hit: '' }
  },
} satisfies Script<Props>
