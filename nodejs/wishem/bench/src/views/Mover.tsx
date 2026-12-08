import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const SIZE = 16

interface Props {
  x: number | undefined
  y: number | undefined
  wishem: ViewTools
}

const Mover = ({ x, y }: Props) =>
  x === undefined || y === undefined ?
    null
  : <div
      className='mover'
      data-mover
      data-x={x}
      style={{ width: SIZE, height: SIZE, transform: `translate(${String(x)}px, ${String(y)}px)` }}
    />

export default Mover
