import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  active: boolean | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot enemy-shot: 8 by 16 pixels. A shot that is not on the stage draws nothing.
const EnemyShot = ({ x, y, active, image, wishem }: Props) =>
  active === true ? <Picture image={image} x={x} y={y} width={8} height={16} wishem={wishem} /> : null

export default EnemyShot
