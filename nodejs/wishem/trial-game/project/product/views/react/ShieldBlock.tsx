import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  alive: boolean | undefined
  hits: number | undefined
  image: string | undefined
  image2: string | undefined
  image3: string | undefined
  wishem: ViewTools
}

/**
 * The art slots shield-block, shield-block-2, and shield-block-3: 16 by 16 pixels, for 0, 1, and 2 hits. A removed block
 * draws nothing.
 */
const ShieldBlock = ({ x, y, alive, hits = 0, image, image2, image3, wishem }: Props) =>
  alive === true ?
    <Picture
      image={[image, image2, image3][Math.min(2, Math.max(0, hits))] ?? image}
      x={x}
      y={y}
      width={16}
      height={16}
      wishem={wishem}
    />
  : null

export default ShieldBlock
