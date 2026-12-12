import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  active: boolean | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot player-shot: 4 by 16 pixels. A shot that is not on the stage draws nothing.
const PlayerShot = ({ x, y, active, image, wishem }: Props) =>
  active === true ? <Picture image={image} x={x} y={y} width={4} height={16} wishem={wishem} /> : null

export default PlayerShot
