import type { Image } from '@thrashplay/wishem-art-judge'
import { hexAt, isSolid } from '../pixels.js'
import type { Rule } from '../rule.js'

interface Cell {
  solid: boolean
  color: string
}

/**
 * Scales an image to a size. A pixel is solid when most pixels of its block are solid.
 * Its color is the most common color of the solid pixels of the block.
 */
const scaleTo = (source: Image, width: number, height: number): Cell[] => {
  const cells: Cell[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * source.width) / width)
      const x1 = Math.max(x0 + 1, Math.ceil(((x + 1) * source.width) / width))
      const y0 = Math.floor((y * source.height) / height)
      const y1 = Math.max(y0 + 1, Math.ceil(((y + 1) * source.height) / height))
      const counts = new Map<string, number>()
      let solid = 0
      let total = 0
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          total++
          const index = sy * source.width + sx
          if (isSolid(source, index)) {
            solid++
            counts.set(hexAt(source, index), (counts.get(hexAt(source, index)) ?? 0) + 1)
          }
        }
      }
      const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      cells.push({ solid: solid * 2 > total, color: ranked.length === 0 ? 'clear' : ranked[0][0] })
    }
  }
  return cells
}

/**
 * The piece agrees with a scaled copy of its source (the source in the folder after the request).
 * The shape overlap (solid pixels in both, over solid pixels in either) is at least `minOverlap`.
 * The share of the shared pixels with the same color is at least `minColors`.
 */
export const derivedFrom: Rule = (context, spec) => {
  const name = spec.piece()
  const source = spec.piece('source')
  const minOverlap = spec.share('minOverlap')
  const minColors = spec.share('minColors')
  const image = context.piece('after', name)
  const cells = scaleTo(context.piece('after', source), image.width, image.height)
  let both = 0
  let either = 0
  let same = 0
  cells.forEach((cell, i) => {
    const solid = isSolid(image, i)
    if (solid || cell.solid) {
      either++
    }
    if (solid && cell.solid) {
      both++
      if (hexAt(image, i) === cell.color) {
        same++
      }
    }
  })
  const overlap = either === 0 ? 0 : both / either
  const colors = both === 0 ? 0 : same / both
  const problems = []
  if (overlap < minOverlap) {
    problems.push({
      message: `${name}: the shape overlap with ${source} is ${overlap.toFixed(2)}, ${minOverlap} needed`,
    })
  }
  if (colors < minColors) {
    problems.push({ message: `${name}: the color share with ${source} is ${colors.toFixed(2)}, ${minColors} needed` })
  }
  return problems
}
