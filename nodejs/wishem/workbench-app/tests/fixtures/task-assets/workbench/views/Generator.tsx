import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, TaskStatus } from '@thrashplay/wishem-ui'

interface Props {
  readonly prompt: string | undefined
  readonly wishem: ViewTools
}

const Generator = ({ prompt, wishem }: Props) => (
  <div>
    <p>{prompt}</p>
    <Button
      onClick={() => {
        void wishem.send('generate')
      }}
    >
      generate
    </Button>
    <Button
      onClick={() => {
        void wishem.send('broken')
      }}
    >
      broken
    </Button>
    <TaskStatus task={wishem.task} />
  </div>
)

export default Generator
