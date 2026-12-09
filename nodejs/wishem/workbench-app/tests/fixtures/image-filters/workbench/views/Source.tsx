import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, TaskStatus } from '@thrashplay/wishem-ui'

interface Props {
  readonly wishem: ViewTools
}

const Source = ({ wishem }: Props) => (
  <div>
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

export default Source
