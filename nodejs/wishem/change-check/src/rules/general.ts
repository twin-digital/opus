import { Buffer } from 'node:buffer'
import { InputError } from '@thrashplay/wishem-art-judge'
import { CheckFault, hexAt } from '../pixels.js'
import type { Problem, Rule } from '../rule.js'

/**
 * Each piece of the start folder is in the folder after the request, and no other piece is there.
 * Each piece that the request does not name is the same byte for byte as before the request.
 * Each named piece has the size of its start piece, no half clear pixel, and only the colors of the palette.
 * The pieces that the request names are the field `named`, or the pieces of its other rules.
 */
export const general: Rule = (context, spec) => {
  const palette = spec.colors('palette')
  const named = spec.pieces('named') ?? context.named
  const start = context.names('start')
  const after = context.names('after')
  const problems: Problem[] = []
  const missing = start.filter((name) => !after.includes(name))
  const extra = after.filter((name) => !start.includes(name))
  if (missing.length > 0) {
    problems.push({ message: `pieces are missing: ${missing.join(', ')}`, damage: true })
  }
  if (extra.length > 0) {
    problems.push({ message: `pieces are new: ${extra.join(', ')}`, damage: true })
  }
  for (const name of start.filter((item) => after.includes(item))) {
    if (!named.includes(name)) {
      if (
        !context.has('before', name) ||
        !Buffer.from(context.bytes('before', name)).equals(context.bytes('after', name))
      ) {
        problems.push({ message: `${name}: the piece changed, and the request does not name it`, damage: true })
      }
      continue
    }
    try {
      const image = context.piece('after', name)
      const wanted = context.piece('start', name)
      if (image.width !== wanted.width || image.height !== wanted.height) {
        problems.push({
          message: `${name}: the size is ${image.width} x ${image.height}, it must be ${wanted.width} x ${wanted.height}`,
        })
      }
      let half = 0
      let outside = 0
      for (let i = 0; i < image.width * image.height; i++) {
        const alpha = image.data[i * 4 + 3] ?? 0
        if (alpha !== 0 && alpha !== 255) {
          half++
        } else if (alpha === 255 && !palette.includes(hexAt(image, i))) {
          outside++
        }
      }
      if (half > 0) {
        problems.push({ message: `${name}: ${half} pixels are half clear` })
      }
      if (outside > 0) {
        problems.push({ message: `${name}: ${outside} pixels have a color that is not in the palette` })
      }
    } catch (error) {
      if (!(error instanceof CheckFault || error instanceof InputError)) {
        throw error
      }
      problems.push({ message: error.message })
    }
  }
  return problems
}
