import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  readonly x: number | undefined
  readonly wishem: ViewTools
}

const Ball = ({ x }: Props) => (
  <div
    role='img'
    aria-label='Ball'
    data-ball
    data-x={x}
    style={{ width: 16, height: 16, background: 'currentColor', transform: `translateX(${String(x ?? 0)}px)` }}
  />
)

export default Ball
