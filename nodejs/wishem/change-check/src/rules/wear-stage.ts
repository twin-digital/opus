import { countSolid, isSolid, keyAt, neighbours } from '../pixels.js'
import type { Problem, Rule } from '../rule.js'

/**
 * The solid pixels of the piece are a part of the solid pixels of the earlier stage.
 * Their number, over the solid pixels of the base piece, is from `min` to `max`.
 * A pixel that stays has the same color, except next to a pixel that the stage removed.
 * The earlier stage and the base piece are in the folder after the request. The base is the earlier stage if not set.
 */
export const wearStage: Rule = (context, spec) => {
  const name = spec.piece()
  const earlierName = spec.piece('earlier')
  const baseName = spec.optionalPiece('base') ?? earlierName
  const min = spec.share('min')
  const max = spec.share('max')
  const image = context.piece('after', name)
  const earlier = context.piece('after', earlierName)
  const base = context.piece('after', baseName)
  if (image.width !== earlier.width || image.height !== earlier.height) {
    return [{ message: `${name}: the size is not the size of ${earlierName}` }]
  }
  const total = image.width * image.height
  const removed = new Set<number>()
  let added = 0
  for (let i = 0; i < total; i++) {
    if (isSolid(earlier, i) && !isSolid(image, i)) {
      removed.add(i)
    }
    if (!isSolid(earlier, i) && isSolid(image, i)) {
      added++
    }
  }
  let changed = 0
  for (let i = 0; i < total; i++) {
    if (
      isSolid(earlier, i) &&
      isSolid(image, i) &&
      keyAt(earlier, i) !== keyAt(image, i) &&
      !neighbours(image.width, image.height, i, true).some((near) => removed.has(near))
    ) {
      changed++
    }
  }
  const baseCount = countSolid(base)
  const share = baseCount === 0 ? 0 : countSolid(image) / baseCount
  const problems: Problem[] = []
  if (added > 0) {
    problems.push({ message: `${name}: ${added} solid pixels are not in ${earlierName}` })
  }
  if (share < min || share > max) {
    problems.push({
      message: `${name}: it has ${(share * 100).toFixed(0)}% of the solid pixels of ${baseName}, from ${min * 100}% to ${max * 100}% needed`,
    })
  }
  if (changed > 0) {
    problems.push({ message: `${name}: ${changed} pixels that stay changed away from the new edge`, damage: true })
  }
  return problems
}
