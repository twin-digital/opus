import type { StagePicture } from '@thrashplay/wishem-scripts'
import { dollars } from './CostLine.js'

export interface PictureOriginProps {
  notes: StagePicture['notes']
}

const textOf = (value: unknown, text: (value: string) => string): readonly string[] =>
  typeof value === 'string' && value !== '' ? [text(value)] : []

/**
 * What made a picture, from its notes: the prompt, the pictures of a refine, the references, and the price.
 */
export const PictureOrigin = ({ notes: { prompt, from, references, price } }: PictureOriginProps) => {
  const parts = [
    ...textOf(prompt, (text) => `"${text}"`),
    ...textOf(from, (labels) => `from ${labels}`),
    ...textOf(references, (names) => `references ${names}`),
    ...(typeof price === 'number' ? [dollars(price)] : []),
  ]
  return parts.length === 0 ? null : <p className='text-small break-words text-fg-muted'>{parts.join(' · ')}</p>
}
