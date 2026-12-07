import type { ReactElement } from 'react'

const COMPONENT = 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'

interface Props {
  image: string | undefined
  wishem: {
    send(name: string): Promise<unknown>
    submit(input: { type: string; payload?: unknown }): Promise<unknown>
    bytesUrl(hash: string | undefined): string | undefined
  }
}

const Generator = ({ image, wishem }: Props): ReactElement => (
  <div>
    <button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      generate
    </button>
    <button
      onClick={() => {
        void wishem.submit({ type: 'tasks/stop', payload: { component: COMPONENT } })
      }}
    >
      stop
    </button>
    <img alt='image' src={wishem.bytesUrl(image)} />
  </div>
)

export default Generator
