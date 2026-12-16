import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  active: boolean | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot enemy-shot: 10 by 20 pixels. A shot that is not on the stage draws nothing.
const EnemyShot = ({ x, y, active, image, wishem }: Props) =>
  active === true ? <Picture image={image} x={x} y={y} width={10} height={20} wishem={wishem} /> : null

export default EnemyShot
