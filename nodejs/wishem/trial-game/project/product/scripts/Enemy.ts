import type { Script } from '@thrashplay/wishem-scripts'
import { ENEMY, TYPES, num, playing, propsOf } from './rules.ts'

interface Props {
  readonly column: number | undefined
  readonly row: number | undefined
  readonly x: number | undefined
  readonly y: number | undefined
  readonly alive: boolean | undefined
  readonly wave: number | undefined
  readonly points: number | undefined
  readonly image: string | undefined
}

export default {
  'time/advance': ({ column, row, alive, wave }, context) => {
    if (!playing(context)) {
      return undefined
    }
    const formation = propsOf(context, TYPES.formation)
    const place = {
      x: num(formation.x) + num(column) * ENEMY.spacing,
      y: num(formation.y) + num(row) * ENEMY.spacing,
    }
    const current = num(formation.wave, 1)
    if (current !== num(wave, 1)) {
      // A new wave brings the enemy back.
      return { ...place, wave: current, alive: true }
    }
    const removed = alive === true && propsOf(context, TYPES.playerShot).hit === context.self.component
    return removed ? { ...place, alive: false } : place
  },
} satisfies Script<Props>
