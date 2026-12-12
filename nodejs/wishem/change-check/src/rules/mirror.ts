import { keyAt } from '../pixels.js'
import type { Rule } from '../rule.js'

/**
 * The named half did not change, and the other half is the exact mirror of it.
 * The middle line of an odd size is part of neither half and does not change.
 */
export const mirror: Rule = (context, spec) => {
  const name = spec.piece()
  const half = spec.oneOf('half', ['left', 'right', 'top', 'bottom'])
  const { before, after } = context.pair(name)
  const { width, height } = after
  const horizontal = half === 'left' || half === 'right'
  const length = horizontal ? width : height
  const keptFirst = half === 'left' || half === 'top'
  const index = (line: number, cross: number) => (horizontal ? cross * width + line : line * width + cross)
  const crossLength = horizontal ? height : width
  let changed = 0
  let unequal = 0
  for (let line = 0; line < length; line++) {
    const opposite = length - 1 - line
    const inHalf = keptFirst ? line <= opposite : line >= opposite
    for (let cross = 0; cross < crossLength; cross++) {
      const here = index(line, cross)
      if (inHalf && keyAt(before, here) !== keyAt(after, here)) {
        changed++
      }
      if (line !== opposite && inHalf && keyAt(after, here) !== keyAt(after, index(opposite, cross))) {
        unequal++
      }
    }
  }
  const problems = []
  if (changed > 0) {
    problems.push({ message: `${name}: the ${half} half changed (${changed} pixels)`, damage: true })
  }
  if (unequal > 0) {
    problems.push({ message: `${name}: the other half is not the mirror of the ${half} half (${unequal} pixels)` })
  }
  return problems
}
