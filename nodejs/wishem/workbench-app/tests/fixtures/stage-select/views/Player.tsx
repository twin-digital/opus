import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  jumps: number | undefined
  wishem: ViewTools
}

const Player = ({ jumps = 0, wishem }: Props) => (
  <div>
    <p>Jumps {jumps}</p>
    <button
      type='button'
      onClick={() => {
        void wishem.send('jump')
      }}
    >
      Jump
    </button>
  </div>
)

export default Player
