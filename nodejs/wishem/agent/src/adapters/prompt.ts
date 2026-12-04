import type { WishPlace } from '../wishes/wish-list.js'
import type { WishRequest } from './types.js'

const placeText = (place: WishPlace): string =>
  place.kind === 'wish-box' ?
    'the wish box'
  : `the panel of the component type ${place.componentType} of the ${place.target}`

const indent = (text: string): string => text.replaceAll('\n', '\n    ')

/**
 * The prompt of a wish for the standard input of an adapter. A line with no value is not written.
 */
export const wishPrompt = (request: WishRequest): string => {
  const lines = [`The place of the wish: ${placeText(request.place)}.`]
  if (request.selection.length > 0) {
    lines.push(`The selection: ${request.selection.join(', ')}.`)
  }
  if (request.turns.length > 0) {
    lines.push('The last turns:')
    for (const turn of request.turns) {
      lines.push(`- Wish: ${indent(turn.wish)}`, `  Reply: ${indent(turn.reply)}`)
    }
  }
  lines.push('The wish:', request.text)
  return lines.join('\n')
}
