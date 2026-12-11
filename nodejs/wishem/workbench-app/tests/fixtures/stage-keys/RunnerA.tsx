import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  moveX: number | undefined
  moveY: number | undefined
  x: number | undefined
  sword: boolean | undefined
  swings: number | undefined
  wishem: ViewTools
}

const short = (value = 0) => String(Number(value.toFixed(2)))

const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 0, ArrowDown: 0 }

const Runner = ({ moveX, moveY, x = 0, sword = false, swings = 0, wishem }: Props) => (
  <div>
    <p>{`x ${x.toFixed(1)} · move ${short(moveX)},${short(moveY)} · sword ${String(sword)} · swings ${String(swings)}`}</p>
    <button
      type='button'
      onKeyDown={(event) => {
        if (!(event.key in ARROWS)) {
          return
        }
        event.preventDefault()
        void wishem.send('player-input', { moveX: ARROWS[event.key], moveY: 0, sword })
      }}
      onKeyUp={(event) => {
        if (event.key in ARROWS) {
          void wishem.send('player-input', { moveX: 0, moveY: 0, sword })
        }
      }}
      onClick={() => {
        void wishem.send('player-input', { moveX: 0, moveY: 0, sword: !sword })
      }}
    >
      Move
    </button>
    <button type='button'>Jump</button>
  </div>
)

export default Runner
