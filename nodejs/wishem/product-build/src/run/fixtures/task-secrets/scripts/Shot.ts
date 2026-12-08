import { task } from '@thrashplay/wishem-scripts'
import type { ScriptEvent, ScriptRefs } from '@thrashplay/wishem-scripts'

type Props = Readonly<Record<string, string>>

export default {
  // Writes each value of the context in capitals, which the secret guard accepts.
  shout: task<Props, ScriptEvent, ScriptRefs, 'fake-image'>((_props, { secrets }) =>
    Promise.resolve({ note: Object.values(secrets).join(' ').toUpperCase() }),
  ),
  // Writes the value, which the secret guard refuses.
  leak: task<Props, ScriptEvent, ScriptRefs, 'fake-image'>((_props, { secrets }) =>
    Promise.resolve({ note: secrets['fake-image'] }),
  ),
}
