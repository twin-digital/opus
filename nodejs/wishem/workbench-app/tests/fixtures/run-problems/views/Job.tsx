import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  wishem: ViewTools
}

const Job = ({ wishem }: Props) => (
  <button
    type='button'
    onClick={() => {
      void wishem.send('fail')
    }}
  >
    Fail task
  </button>
)

export default Job
