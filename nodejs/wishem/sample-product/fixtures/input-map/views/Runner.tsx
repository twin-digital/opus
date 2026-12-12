import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  moveX: number | undefined
  moveY: number | undefined
  x: number | undefined
  sword: boolean | undefined
  swings: number | undefined
  pad: boolean | undefined
  wishem: ViewTools
}

const short = (value = 0) => String(Number(value.toFixed(2)))

const Runner = ({ moveX, moveY, x = 0, sword = false, swings = 0, pad = false }: Props) => (
  <p>{`x ${x.toFixed(1)} · move ${short(moveX)},${short(moveY)} · sword ${String(sword)} · swings ${String(swings)}${pad ? ' · Controller ready' : ''}`}</p>
)

export default Runner
