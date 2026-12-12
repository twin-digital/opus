import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  wishem: ViewTools
}

const Bomb = ({ wishem }: Props) => (
  <button
    type='button'
    onClick={() => {
      void wishem.send('boom')
    }}
  >
    Throw
  </button>
)

export default Bomb
