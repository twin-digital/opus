import { AppBar } from '../components/AppBar.js'
import type { Props } from './AppBar.view.gen.js'
import { outcomeText } from '../outcome-text.js'
import { EXPORT_DOWNLOAD_PATH, startBuild, startExport, useBuildPart, useExportPart } from '../tools/page-parts.js'

const AppBarView = ({ title, wishem }: Props) => {
  const part = useBuildPart()
  const state = part?.state
  const exporter = useExportPart()
  const exported = exporter?.state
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
      exportState={
        exported === undefined ? undefined : (
          {
            state: exported.status,
            step: exported.status === 'running' ? exported.step : undefined,
            file: exported.status === 'done' ? exported.file : undefined,
            lines: exported.status === 'failed' ? exported.lines : undefined,
          }
        )
      }
      onExport={
        exporter === undefined ? undefined : (
          () => {
            void wishem.submit(startExport())
          }
        )
      }
      exportHref={EXPORT_DOWNLOAD_PATH}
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
