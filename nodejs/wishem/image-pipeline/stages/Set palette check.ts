import { setCheckStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  colours?: number
  result?: string
}

/**
 * The stage type Set palette check: it counts the colours of all pictures of `set` together.
 */
export default setCheckStage<Settings>('Set palette check', undefined, (set, { colours }) =>
  checks.setPalette(set, { colours }),
)
