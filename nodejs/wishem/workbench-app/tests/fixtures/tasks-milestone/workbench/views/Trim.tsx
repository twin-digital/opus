import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { TaskStatus, Thumbnail } from '@thrashplay/wishem-ui'

interface Props {
  readonly image: string | undefined
  readonly round: number | undefined
  readonly size: number | undefined
  readonly seen: number | undefined
  readonly wishem: ViewTools
}

const Trim = ({ image, round, size, seen, wishem }: Props) => (
  <div>
    {/* eslint-disable-next-line @typescript-eslint/unbound-method -- a tool is a plain function */}
    <Thumbnail hash={image} bytesUrl={wishem.bytesUrl as (hash: string) => string} />
    <p>Round {round}</p>
    <p>Size {size}</p>
    <p>Seen {seen}</p>
    <TaskStatus task={wishem.task} />
  </div>
)

export default Trim
