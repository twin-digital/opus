import { Button, Panel } from '@thrashplay/wishem-ui'

const Tool = ({ name }: { name: string | undefined }) => (
  <Panel title={name ?? 'Tool'}>
    <Button>Apply {name}</Button>
  </Panel>
)

export default Tool
