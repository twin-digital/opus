import { Field, Panel, TextInput } from '@thrashplay/wishem-ui'
import type { ReactNode } from 'react'

const Mirror = ({ preview }: { preview: ReactNode }) => (
  <Panel title='Mirror'>
    <Field label='Size'>
      <TextInput />
    </Field>
    {preview}
  </Panel>
)

export default Mirror
