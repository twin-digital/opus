import { boxMask, hexAt, isSolid, keyAt, neighbours } from '../pixels.js'
import type { Problem, Rule } from '../rule.js'

const colorShares = (counts: Map<string, number>, total: number) =>
  new Map([...counts].map(([color, count]) => [color, count / total]))

/**
 * Compares the piece with a reference piece. The fixed area and each pixel outside the parts are the same.
 * For each part: the solid mask changed in at least `minChange` of the reference solid pixels;
 * the solid pixels are from `minShare` to `maxShare` of the reference; the share of each color
 * is within `colorTolerance`; and a solid pixel of the part touches a solid pixel of the fixed area.
 * The change of the parts differs by at most `spread` of the largest change.
 * The request gives each limit: `minChange`, `minShare`, `maxShare`, `colorTolerance`, and `spread`.
 * The reference is the piece `reference` after the request, or the same piece before it.
 */
export const movedParts: Rule = (context, spec) => {
  const name = spec.piece()
  const fixed = spec.boxes('fixed')
  const parts = spec.parts('parts')
  const minChange = spec.share('minChange')
  const minShare = spec.share('minShare')
  const maxShare = spec.share('maxShare')
  const colorTolerance = spec.share('colorTolerance')
  const spread = spec.share('spread')
  const referenceName = spec.optionalPiece('reference')
  const image = context.piece('after', name)
  const reference = referenceName === undefined ? context.piece('before', name) : context.piece('after', referenceName)
  if (image.width !== reference.width || image.height !== reference.height) {
    return [{ message: `${name}: the size is not the size of the reference` }]
  }
  const { width, height } = image
  const fixedMask = boxMask(width, height, fixed)
  const partsMask = boxMask(width, height, parts.flat())
  const problems: Problem[] = []
  let moved = 0
  let outside = 0
  for (let i = 0; i < width * height; i++) {
    if (keyAt(image, i) === keyAt(reference, i)) {
      continue
    }
    if (fixedMask[i] === 1) {
      moved++
    } else if (partsMask[i] !== 1) {
      outside++
    }
  }
  if (moved > 0) {
    problems.push({ message: `${name}: ${moved} pixels of the fixed area changed`, damage: true })
  }
  if (outside > 0) {
    problems.push({ message: `${name}: ${outside} pixels outside the parts changed`, damage: true })
  }
  const changes: number[] = []
  parts.forEach((areas, number) => {
    const label = `${name}: part ${number + 1}`
    const mask = boxMask(width, height, areas)
    let before = 0
    let after = 0
    let differ = 0
    let joins = false
    const was = new Map<string, number>()
    const now = new Map<string, number>()
    for (let i = 0; i < width * height; i++) {
      if (mask[i] !== 1 || fixedMask[i] === 1) {
        continue
      }
      const solidBefore = isSolid(reference, i)
      const solidAfter = isSolid(image, i)
      if (solidBefore) {
        before++
        was.set(hexAt(reference, i), (was.get(hexAt(reference, i)) ?? 0) + 1)
      }
      if (solidAfter) {
        after++
        now.set(hexAt(image, i), (now.get(hexAt(image, i)) ?? 0) + 1)
        joins ||= neighbours(width, height, i, true).some((near) => fixedMask[near] === 1 && isSolid(image, near))
      }
      if (solidBefore !== solidAfter) {
        differ++
      }
    }
    if (before === 0) {
      problems.push({ message: `${label} has no solid pixel in the reference` })
      return
    }
    const change = differ / before
    changes.push(change)
    if (change < minChange) {
      problems.push({ message: `${label} moved by ${(change * 100).toFixed(0)}%, ${minChange * 100}% needed` })
    }
    const share = after / before
    if (share < minShare || share > maxShare) {
      problems.push({ message: `${label} has ${(share * 100).toFixed(0)}% of its solid pixels` })
    }
    const wasShares = colorShares(was, before)
    const nowShares = colorShares(now, Math.max(after, 1))
    const colors = new Set([...wasShares.keys(), ...nowShares.keys()])
    if (
      [...colors].some((color) => Math.abs((wasShares.get(color) ?? 0) - (nowShares.get(color) ?? 0)) > colorTolerance)
    ) {
      problems.push({ message: `${label} has a different share of colors` })
    }
    if (!joins) {
      problems.push({ message: `${label} does not join the fixed area` })
    }
  })
  const largest = Math.max(...changes, 0)
  if (changes.length > 1 && largest > 0 && (largest - Math.min(...changes)) / largest > spread) {
    problems.push({ message: `${name}: the parts moved by different amounts` })
  }
  return problems
}
