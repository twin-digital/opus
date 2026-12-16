import { setCheckStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  keep2Min?: number
  keep2Max?: number
  keep3Min?: number
  keep3Max?: number
  result?: string
}

/**
 * The stage type Series check: it checks the three pictures of `set` as a series of one shape that loses pixels.
 */
export default setCheckStage<Settings>('Series check', 3, (set, settings) => checks.series(set, settings))
