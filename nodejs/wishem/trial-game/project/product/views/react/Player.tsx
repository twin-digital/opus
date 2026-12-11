import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot player-ship: 48 by 48 pixels.
const Player = ({ x, y, image, wishem }: Props) => (
  <Picture image={image} x={x} y={y} width={48} height={48} wishem={wishem} />
)

export default Player
