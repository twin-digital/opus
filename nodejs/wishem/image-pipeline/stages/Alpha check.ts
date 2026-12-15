import { checkStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  opaque?: boolean
  result?: string
}

/**
 * The stage type Alpha check: it keeps the pictures that have only pixels of the alpha 0 or 255.
 */
export default checkStage<Settings>((picture, settings) => checks.alpha(picture, settings))
