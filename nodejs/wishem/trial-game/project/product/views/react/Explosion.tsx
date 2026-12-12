import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  timer: number | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot explosion: 48 by 48 pixels. It shows while the timer is more than 0.
const Explosion = ({ x, y, timer, image, wishem }: Props) =>
  timer !== undefined && timer > 0 ? <Picture image={image} x={x} y={y} width={48} height={48} wishem={wishem} /> : null

export default Explosion
