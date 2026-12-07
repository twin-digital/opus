import type { ReactElement } from 'react'

interface Props {
  note: string | undefined
  image: string | undefined
  wishem: {
    send(name: string): Promise<unknown>
    bytesUrl(hash: string | undefined): string | undefined
  }
}

const Keyed = ({ note, image, wishem }: Props): ReactElement => (
  <div>
    <output>{note}</output>
    {['shout', 'leak', 'noisy', 'put', 'generate', 'stash'].map((name) => (
      <button
        key={name}
        onClick={() => {
          void wishem.send(name)
        }}
      >
        {name}
      </button>
    ))}
    <img alt='image' src={wishem.bytesUrl(image)} />
  </div>
)

export default Keyed
