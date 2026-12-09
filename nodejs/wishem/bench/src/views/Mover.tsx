import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const SIZE = 16

interface Props {
  x: number | undefined
  y: number | undefined
  frame?: number
  wishem: ViewTools
}

const Mover = ({ x, y, frame }: Props) =>
  x === undefined || y === undefined ?
    null
  : <div
      className='mover'
      data-mover
      data-x={x}
      data-y={y}
      data-frame={frame}
      style={{ width: SIZE, height: SIZE, transform: `translate(${String(x)}px, ${String(y)}px)` }}
    />

export default Mover
