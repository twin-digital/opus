import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  alive: boolean | undefined
  image: string | undefined
  wishem: ViewTools
}

// The art slot shield-block: 8 by 8 pixels. A removed block draws nothing.
const ShieldBlock = ({ x, y, alive, image, wishem }: Props) =>
  alive === true ? <Picture image={image} x={x} y={y} width={8} height={8} wishem={wishem} /> : null

export default ShieldBlock
