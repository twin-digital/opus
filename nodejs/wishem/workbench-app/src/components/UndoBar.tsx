import { Button } from '@thrashplay/wishem-ui'

export interface UndoBarProps {
  /**
   * The label of the last step. With no value, `Undo` is disabled.
   */
  undo?: string
  /**
   * The seq of the last step. It shows as `data-last-seq` on the section, and it is not drawn.
   */
  lastSeq?: number
  /**
   * The label of the next step. With no value, `Redo` is disabled.
   */
  redo?: string
  /**
   * The text of a limit. It shows while `undo` has no value. Default: `No change to undo.`
   */
  note?: string
  /**
   * The reason that both buttons are disabled, for example `A wish runs.` or `Not connected.`. It replaces the note.
   */
  disabledReason?: string
  /**
   * The pressed button waits for its outcome. It shows its loading state, and the other button is disabled.
   */
  busy?: 'undo' | 'redo'
  /**
   * The line of an outcome. `done` shows in `text-fg-muted`, `refused` in `text-danger-text`.
   */
  line?: { text: string; tone: 'done' | 'refused' }
  onUndo: () => void
  onRedo: () => void
}

/**
 * The bar of the changes: the buttons `Undo` and `Redo` that name their step, and a line with a reason, a limit, or a
 * result. The lines are in a polite live region. Below 640 px the line goes below the buttons.
 */
export const UndoBar = ({ undo, lastSeq, redo, note, disabledReason, busy, line, onUndo, onRedo }: UndoBarProps) => {
  const blocked = disabledReason !== undefined
  const first =
    blocked ? disabledReason
    : undo === undefined ? (note ?? 'No change to undo.')
    : undefined
  const shown = line !== undefined && line.text !== '' ? line : undefined
  return (
    <section
      aria-label='Changes'
      data-last-seq={lastSeq}
      tabIndex={-1}
      className='border-b border-line px-4 py-2 outline-none'
    >
      <div className='flex flex-wrap items-start gap-x-3 gap-y-2'>
        <Button
          aria-keyshortcuts='Control+Z'
          disabled={blocked || undo === undefined || busy === 'redo'}
          loading={busy === 'undo'}
          onClick={onUndo}
        >
          <span className='min-w-0 text-left break-words whitespace-normal'>
            {undo === undefined ? 'Undo' : `Undo: ${undo}`}
          </span>
        </Button>
        <Button
          aria-keyshortcuts='Control+Shift+Z Control+Y'
          disabled={blocked || redo === undefined || busy === 'undo'}
          loading={busy === 'redo'}
          onClick={onRedo}
        >
          <span className='min-w-0 text-left break-words whitespace-normal'>
            {redo === undefined ? 'Redo' : `Redo: ${redo}`}
          </span>
        </Button>
        <div aria-live='polite' className='grid min-w-0 flex-1 basis-64 gap-1 text-small break-words'>
          {first !== undefined && <p className='text-fg-muted'>{first}</p>}
          {shown !== undefined && (
            <p className={shown.tone === 'refused' ? 'text-danger-text' : 'text-fg-muted'}>{shown.text}</p>
          )}
        </div>
      </div>
    </section>
  )
}
