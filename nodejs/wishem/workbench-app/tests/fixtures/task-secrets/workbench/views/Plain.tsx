import type { ReactElement } from 'react'

interface Props {
  note: string | undefined
  wishem: {
    send(name: string): Promise<unknown>
  }
}

const Plain = ({ note, wishem }: Props): ReactElement => (
  <div>
    <output>{note}</output>
    {['recall'].map((name) => (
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

export default Plain
