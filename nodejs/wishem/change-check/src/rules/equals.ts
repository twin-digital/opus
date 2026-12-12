import { keyAt } from '../pixels.js'
import type { Rule } from '../rule.js'

/**
 * The piece has the same pixels as the same piece in an earlier state (`start` or `before`).
 */
export const equals: Rule = (context, spec) => {
  const name = spec.piece()
  const state = spec.oneOf('state', ['start', 'before'])
  const now = context.piece('after', name)
  const earlier = context.piece(state, name)
  if (now.width !== earlier.width || now.height !== earlier.height) {
    return [{ message: `${name}: the size is not the size at the ${state}` }]
  }
  let different = 0
  for (let i = 0; i < now.width * now.height; i++) {
    if (keyAt(now, i) !== keyAt(earlier, i)) {
      different++
    }
  }
  return different > 0 ? [{ message: `${name}: ${different} pixels differ from the piece at the ${state}` }] : []
}
