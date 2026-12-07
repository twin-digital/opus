import type { ReactElement } from 'react'

interface Props {
  note: string | undefined
  wishem: {
    send(name: string): Promise<unknown>
  }
}

const Shot = ({ note, wishem }: Props): ReactElement => (
  <div>
    <output>{note}</output>
    {['shout', 'leak'].map((name) => (
      <button
        key={name}
        onClick={() => {
          void wishem.send(name)
        }}
      >
        {name}
      </button>
    ))}
  </div>
)

export default Shot
