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
      <button
        type='button'
        onClick={() => {
          void wishem.send('add', { by: 5 })
        }}
      >
        Add 5
      </button>
      <button
        type='button'
        onClick={() => {
          void wishem.setField('count', 99)
        }}
      >
        Set count
      </button>
    </div>
  )

export default Count
