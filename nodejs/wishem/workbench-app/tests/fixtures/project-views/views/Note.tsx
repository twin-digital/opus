import { Badge } from '@thrashplay/wishem-ui'
import type { Props } from './Note.view.gen.js'

const Note = ({ text }: Props) => (
  <div>
    <p>Note: {text}</p>
    <Badge variant='info'>Project</Badge>
  </div>
)

export default Note
