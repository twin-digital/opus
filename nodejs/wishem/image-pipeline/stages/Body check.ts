import { checkStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  share?: number
  result?: string
}

/**
 * The stage type Body check: it keeps the pictures whose largest group of opaque pixels has at least `share` percent.
 */
export default checkStage<Settings>((picture, settings) => checks.body(picture, settings))
