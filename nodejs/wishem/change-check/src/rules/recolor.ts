import { oklab, hexToRgb } from '@thrashplay/wishem-art-judge'
import { hexAt, isSolid, keyAt } from '../pixels.js'
import type { Problem, Rule } from '../rule.js'

const lightness = (hex: string) => oklab(hexToRgb(hex)).L

/**
 * The outline is the same. Each pixel of the colors `from` has a color of `to`. Each other pixel is the same.
 * The order of the colors of `from` from light to dark is kept.
 */
export const recolor: Rule = (context, spec) => {
  const name = spec.piece()
  const from = spec.colors('from')
  const to = spec.colors('to')
  const { before, after } = context.pair(name)
  const problems: Problem[] = []
  let outline = 0
  let wrong = 0
  let damaged = 0
  const results = new Map<string, number[]>()
  for (let i = 0; i < before.width * before.height; i++) {
    const was = hexAt(before, i)
    if (isSolid(before, i) !== isSolid(after, i)) {
      outline++
    }
    if (!from.includes(was)) {
      if (keyAt(before, i) !== keyAt(after, i)) {
        damaged++
      }
      continue
    }
    const now = hexAt(after, i)
    if (!isSolid(after, i) || !to.includes(now)) {
      wrong++
    } else {
      results.set(was, [...(results.get(was) ?? []), lightness(now)])
    }
  }
  if (damaged > 0) {
    problems.push({ message: `${name}: ${damaged} pixels changed that are not of the colors to change`, damage: true })
  }
  if (outline > 0) {
    problems.push({ message: `${name}: the outline changed (${outline} pixels)` })
  }
  if (wrong > 0) {
    problems.push({ message: `${name}: ${wrong} pixels of the colors to change have no color of the new group` })
  }
  const present = [...results.keys()]
  const broken = present.some((a) =>
    present.some(
      (b) => lightness(a) > lightness(b) && Math.min(...(results.get(a) ?? [])) <= Math.max(...(results.get(b) ?? [])),
    ),
  )
  if (broken) {
    problems.push({ message: `${name}: the order of the colors from light to dark is not kept` })
  }
  return problems
}
