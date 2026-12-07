import type { ReactElement } from 'react'

const COMPONENT = 'c_1d2e3f4a-5b6c-4d7e-9f8a-9b0c1d2e3f4a'

interface Props {
  image: string | undefined
  wishem: {
    send(name: string): Promise<unknown>
    submit(input: { type: string; payload?: unknown }): Promise<unknown>
    bytesUrl(hash: string | undefined): string | undefined
  }
}

const Shot = ({ image, wishem }: Props): ReactElement => (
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

export default Shot
