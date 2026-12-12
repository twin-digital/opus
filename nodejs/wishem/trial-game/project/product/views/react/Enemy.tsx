import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  alive: boolean | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot enemy-a, enemy-b, or enemy-c: 48 by 48 pixels. A removed enemy draws nothing.
const Enemy = ({ x, y, alive, image, wishem }: Props) =>
  alive === true ? <Picture image={image} x={x} y={y} width={48} height={48} wishem={wishem} /> : null

export default Enemy
