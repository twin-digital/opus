import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  alive: boolean | undefined
  frame: number | undefined
  image: string | undefined
  image2: string | undefined
  wishem: ViewTools
}

/**
 * The art slot enemy-a, enemy-b, or enemy-c: 48 by 48 pixels. A removed enemy draws nothing. At the odd steps of the
 * formation (frame 1) an enemy draws `image2`. For the top row it is the art slot enemy-a-2.
 */
const Enemy = ({ x, y, alive, frame, image, image2, wishem }: Props) =>
  alive === true ?
    <Picture image={frame === 1 ? (image2 ?? image) : image} x={x} y={y} width={48} height={48} wishem={wishem} />
  : null

export default Enemy
