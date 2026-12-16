import { checkStage } from './check-stage.ts'
import { checks } from './image-checks.ts'

interface Settings {
  width?: number
  height?: number
  result?: string
}

/**
 * The stage type Size check: it keeps the pictures of exactly the width and the height.
 */
export default checkStage<Settings>((picture, { width, height }) => {
  if (width === undefined || height === undefined) {
    throw new Error('The size check needs a width and a height.')
  }
  return checks.size(picture, { width, height })
})
