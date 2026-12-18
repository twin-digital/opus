import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture } from './picture.tsx'

interface Props {
  x: number | undefined
  y: number | undefined
  timer: number | undefined
  frame: number | undefined
  image: string | undefined
  image2: string | undefined
  image3: string | undefined
  image4: string | undefined
  wishem: ViewTools
}

// The art slots explosion to explosion-4: 64 by 64 pixels. It shows the asset of `frame` while the timer is more than 0.
const Explosion = ({ x, y, timer, frame, image, image2, image3, image4, wishem }: Props) =>
  timer !== undefined && timer > 0 ?
    <Picture
      image={[image, image2, image3, image4][frame ?? 0] ?? image}
      x={x}
      y={y}
      width={64}
      height={64}
      wishem={wishem}
    />
  : null

export default Explosion
