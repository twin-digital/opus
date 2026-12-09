import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, TaskStatus } from '@thrashplay/wishem-ui'

interface Props {
  readonly prompt: string | undefined
  readonly image: string | undefined
  readonly wishem: ViewTools
}

const Generator = ({ prompt, image, wishem }: Props) => (
  <div>
    <p>{prompt}</p>
    <img alt='image' width={64} height={64} src={wishem.bytesUrl(image)} />
    <Button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      Generate
    </Button>
    {/* eslint-disable-next-line @typescript-eslint/unbound-method -- a tool is a plain function */}
    <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
  </div>
)

export default Generator
