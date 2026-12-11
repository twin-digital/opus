import type { Script } from '@thrashplay/wishem-scripts'
import { ENEMY, FORMATION, TYPES, aliveEnemies, num, playing, propsOf, stepTicks } from './rules.ts'

interface Props {
  readonly x: number | undefined
  readonly y: number | undefined
  readonly direction: number | undefined
  readonly timer: number | undefined
  readonly wave: number | undefined
  readonly landed: boolean | undefined
}

// `x` and `y` are the left top corner of the enemy of column 0 and row 0. Each enemy takes its place from them.
export default {
  'time/advance': ({ x, y, direction, timer, wave }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const enemies = aliveEnemies(context)
    if (enemies.length === 0) {
      // Each enemy is removed: the next wave starts.
      return {
        x: FORMATION.startX,
        y: FORMATION.startY,
        direction: 1,
        timer: 0,
        wave: num(wave, 1) + 1,
        landed: false,
      }
    }
    const columns = enemies.map((enemy) => num(enemy.props?.column))
    const rows = enemies.map((enemy) => num(enemy.props?.row))
    const left = num(x) + Math.min(...columns) * ENEMY.spacing
    const right = num(x) + Math.max(...columns) * ENEMY.spacing + ENEMY.width
    const bottomOf = (top: number) => top + Math.max(...rows) * ENEMY.spacing + ENEMY.height
    const playerRow = num(propsOf(context, TYPES.player).y)

    const ticks = num(timer) + 1
    if (ticks < stepTicks(num(wave, 1))) {
      return { timer: ticks, landed: bottomOf(num(y)) >= playerRow }
    }
    const way = num(direction, 1) < 0 ? -1 : 1
    const atEdge = way > 0 ? right + FORMATION.step > FORMATION.maxX : left - FORMATION.step < FORMATION.minX
    if (atEdge) {
      const down = num(y) + FORMATION.drop
      return { timer: 0, y: down, direction: -way, landed: bottomOf(down) >= playerRow }
    }
    return { timer: 0, x: num(x) + way * FORMATION.step, landed: bottomOf(num(y)) >= playerRow }
  },
} satisfies Script<Props>
