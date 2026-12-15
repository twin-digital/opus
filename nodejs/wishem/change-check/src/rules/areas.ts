import { boxMask, dilate, hexAt, isSolid, keyAt, neighbours } from '../pixels.js'
import type { Problem, Rule } from '../rule.js'

/**
 * The area is empty. Outside the area and its join nothing changed.
 * Each solid pixel in the join that is next to a clear pixel has an ink color.
 */
export const clearArea: Rule = (context, spec) => {
  const name = spec.piece()
  const areas = spec.boxes('areas')
  const join = spec.number('join', 1)
  const ink = spec.colorOrColors('ink')
  const { before, after } = context.pair(name)
  const { width, height } = after
  const area = boxMask(width, height, areas)
  const zone = dilate(area, width, height, join)
  let solidInArea = 0
  let outside = 0
  let notInk = 0
  for (let i = 0; i < width * height; i++) {
    if (area[i] === 1 && isSolid(after, i)) {
      solidInArea++
    }
    if (zone[i] !== 1 && keyAt(before, i) !== keyAt(after, i)) {
      outside++
    }
    if (
      zone[i] === 1 &&
      isSolid(after, i) &&
      !ink.includes(hexAt(after, i)) &&
      neighbours(width, height, i, false).some((near) => !isSolid(after, near))
    ) {
      notInk++
    }
  }
  const problems: Problem[] = []
  if (outside > 0) {
    problems.push({ message: `${name}: ${outside} pixels changed outside the area and its join`, damage: true })
  }
  if (solidInArea > 0) {
    problems.push({ message: `${name}: the area is not empty (${solidInArea} solid pixels)`, key: 'clear-area-gone' })
  }
  if (notInk > 0) {
    problems.push({
      message: `${name}: ${notInk} solid pixels next to a clear pixel have not the ink color`,
      key: 'clear-area-outline',
    })
  }
  return problems
}

/**
 * Outside the areas nothing changed. In the areas no color of `from` is left,
 * and each changed pixel is a solid pixel before and after, with a color of `to`.
 */
export const recolorArea: Rule = (context, spec) => {
  const name = spec.piece()
  const areas = spec.boxes('areas')
  const from = spec.colors('from')
  const to = spec.colors('to')
  const { before, after } = context.pair(name)
  const { width, height } = after
  const area = boxMask(width, height, areas)
  let outside = 0
  let left = 0
  let wrong = 0
  for (let i = 0; i < width * height; i++) {
    const changed = keyAt(before, i) !== keyAt(after, i)
    if (area[i] !== 1) {
      if (changed) {
        outside++
      }
      continue
    }
    if (isSolid(after, i) && from.includes(hexAt(after, i))) {
      left++
    }
    if (changed && !(isSolid(before, i) && isSolid(after, i) && to.includes(hexAt(after, i)))) {
      wrong++
    }
  }
  const problems: Problem[] = []
  if (outside > 0) {
    problems.push({ message: `${name}: ${outside} pixels changed outside the areas`, damage: true })
  }
  if (left > 0) {
    problems.push({ message: `${name}: ${left} pixels in the areas still have a color to change` })
  }
  if (wrong > 0) {
    problems.push({ message: `${name}: ${wrong} pixels in the areas changed to a wrong color or to a clear pixel` })
  }
  return problems
}

/**
 * The piece has at least `min` pixels of the colors in the areas.
 */
export const hasColorAt: Rule = (context, spec) => {
  const name = spec.piece()
  const areas = spec.boxes('areas')
  const colors = spec.colors('colors')
  const min = spec.number('min', 1)
  const image = context.piece('after', name)
  const area = boxMask(image.width, image.height, areas)
  let count = 0
  for (let i = 0; i < image.width * image.height; i++) {
    if (area[i] === 1 && isSolid(image, i) && colors.includes(hexAt(image, i))) {
      count++
    }
  }
  return count < min ? [{ message: `${name}: ${count} pixels of the colors in the areas, ${min} needed` }] : []
}
