import { AppBar } from '../components/AppBar.js'
import type { Props } from './AppBar.view.gen.js'
import { outcomeText } from '../outcome-text.js'
import { startBuild, useBuildPart } from '../tools/page-parts.js'

const AppBarView = ({ title, wishem }: Props) => {
  const part = useBuildPart()
  const state = part?.state
  return (
    <AppBar
      title={title ?? ''}
      project={part?.project}
      build={
        state === undefined ? undefined : (
          {
            state: state.status,
            folder: state.status === 'done' ? state.folder : undefined,
            lines: state.status === 'failed' ? state.lines : undefined,
          }
        )
      }
      onBuild={
        part === undefined ? undefined : (
          () => {
            void wishem.submit(startBuild())
          }
        )
      }
      onRename={async (next) => {
        const outcome = await wishem.setField('title', next)
        return outcome.ok ? { saved: true } : { saved: false, reason: outcomeText(outcome) }
      }}
      onResetTitle={async () => {
        const outcome = await wishem.send('reset-title')
        return outcome.ok ? { reset: true } : { reset: false, reason: outcomeText(outcome) }
      }}
    />
  )
}

export default AppBarView
