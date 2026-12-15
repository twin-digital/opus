import { checkStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  colours?: number
  result?: string
}

/**
 * The stage type Palette check: it keeps the pictures with at most `colours` colours.
 */
export default checkStage<Settings>((picture, settings) => checks.palette(picture, settings))
