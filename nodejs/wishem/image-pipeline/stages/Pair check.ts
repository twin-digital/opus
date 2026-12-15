import { setCheckStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  differ?: number
  result?: string
}

/**
 * The stage type Pair check: it compares the two pictures of `set`.
 */
export default setCheckStage<Settings>('Pair check', 2, (set, { differ }) => checks.pair(set, { differ }))
