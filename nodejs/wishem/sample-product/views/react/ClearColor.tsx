import type { FieldValue } from '@thrashplay/wishem-core'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { FALLBACK_COLOR } from '@thrashplay/wishem-sample-product/color-cases'

interface Props {
  color: FieldValue | undefined
  wishem: ViewTools
}

const isColor = (value: FieldValue | undefined): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/**
 * Draws the color in a box.
 * Draws `FALLBACK_COLOR` when the color is missing or is not `#rrggbb`.
 */
const ClearColor = ({ color }: Props) => {
  const shown = isColor(color) ? color.toLowerCase() : FALLBACK_COLOR
  return <div role='img' aria-label={`Color ${shown}`} style={{ width: 320, height: 180, backgroundColor: shown }} />
}

export default ClearColor
