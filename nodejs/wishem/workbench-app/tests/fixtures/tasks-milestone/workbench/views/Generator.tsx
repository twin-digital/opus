import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, TaskStatus, Thumbnail } from '@thrashplay/wishem-ui'

interface Props {
  readonly prompt: string | undefined
  readonly image: string | undefined
  readonly round: number | undefined
  readonly note: string | undefined
  readonly target: string | undefined
  readonly wishem: ViewTools
}

const Generator = ({ prompt, image, round, note, target, wishem }: Props) => (
  <div>
    <p>{prompt}</p>
    <p>Round {round}</p>
    {/* eslint-disable-next-line @typescript-eslint/unbound-method -- a tool is a plain function */}
    <Thumbnail hash={image} bytesUrl={wishem.bytesUrl as (hash: string) => string} />
    <Button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      Generate
    </Button>
    <Button
      onClick={() => {
        void wishem.send('leak')
      }}
    >
      Leak the key
    </Button>
    <p>Note: {note}</p>
    {/* eslint-disable-next-line @typescript-eslint/unbound-method -- a tool is a plain function */}
    <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
    <p>Target: {wishem.taskOf(target)?.status ?? 'none'}</p>
  </div>
)

export default Generator
