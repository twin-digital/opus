import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  count: number | undefined
  wishem: ViewTools
}

const Count = ({ count, wishem }: Props) =>
  count === undefined ? null : (
    <div>
      <p>Count {count}</p>
      <button
        type='button'
        onClick={() => {
          void wishem.send('reset')
        }}
      >
        Reset count
      </button>
    </div>
  )

export default Count
