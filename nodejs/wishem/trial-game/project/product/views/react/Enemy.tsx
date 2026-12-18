import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  alive: boolean | undefined
  frame: number | undefined
  image: string | undefined
  image2: string | undefined
  image3: string | undefined
  image4: string | undefined
  wishem: ViewTools
}

/**
 * The art slots enemy-a, enemy-b, or enemy-c: 64 by 64 pixels. A removed enemy draws nothing. An enemy draws
 * `image` to `image4` at the frames 0 to 3 of the formation, and `image` when the asset of the frame is empty.
 */
const Enemy = ({ x, y, alive, frame, image, image2, image3, image4, wishem }: Props) =>
  alive === true ?
    <Picture
      image={[image, image2, image3, image4][frame ?? 0] ?? image}
      x={x}
      y={y}
      width={64}
      height={64}
      wishem={wishem}
    />
  : null

export default Enemy
