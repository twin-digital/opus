import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  readonly image: string | undefined
  readonly wishem: ViewTools
}

const Shot = ({ image, wishem }: Props) => (
  <div>
    <img alt='image' src={wishem.bytesUrl(image)} />
    <button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      Generate
    </button>
    <button
      onClick={() => {
        void wishem.stopTask()
      }}
    >
      Stop
    </button>
    <p>{wishem.task.status}</p>
    <p>{wishem.task.error}</p>
    <p>{wishem.task.outOfDate ? 'out of date' : null}</p>
  </div>
)

export default Shot
