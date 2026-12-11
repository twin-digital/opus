import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot player-ship: 16 by 16 pixels.
const Player = ({ x, y, image, wishem }: Props) => (
  <Picture image={image} x={x} y={y} width={16} height={16} wishem={wishem} />
)

export default Player
