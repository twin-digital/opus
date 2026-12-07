import type { ReactElement } from 'react'

interface Props {
  round: number | undefined
  seen: number | undefined
  wishem: { send(name: string): Promise<unknown> }
}

const Stage = ({ round, seen, wishem }: Props): ReactElement => (
  <div>
    <button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      generate
    </button>
    <span>round {round ?? 0}</span> <span>seen {seen ?? 0}</span>
  </div>
)

export default Stage
