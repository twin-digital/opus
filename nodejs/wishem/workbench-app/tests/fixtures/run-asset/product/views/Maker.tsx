import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  readonly wishem: ViewTools
}

const Maker = ({ wishem }: Props) => (
  <div>
    <button
      onClick={() => {
        void wishem.send('make')
      }}
    >
      Make
    </button>
  </div>
)

export default Maker
