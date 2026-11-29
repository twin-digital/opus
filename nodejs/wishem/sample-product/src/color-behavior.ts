import type { NativeBehavior } from '@thrashplay/wishem-update'
import { COLORS } from './colors.js'
import { COLOR_FIELD, COLOR_TYPE } from './ids.js'

/** Sets the `color` of a `Color` component to the color at the position `ticks` modulo the number of colors. */
export const colorBehavior: NativeBehavior = {
  id: 'sample-product/color',
  componentType: COLOR_TYPE,
  update: (fields, tick) => ({ ...fields, [COLOR_FIELD]: COLORS[tick.ticks % COLORS.length] }),
}
