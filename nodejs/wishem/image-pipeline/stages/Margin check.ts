import { checkStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  margin?: number
  min?: number
  max?: number
  result?: string
}

/**
 * The stage type Margin check: it keeps the pictures with a transparent frame and a body of the share `min` to `max`.
 */
export default checkStage<Settings>((picture, settings) => checks.margin(picture, settings))
