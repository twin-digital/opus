import { Button } from '@thrashplay/wishem-ui'

export interface UndoBarProps {
  /**
   * The items of the last step. No value, or an empty list: no step.
   */
  items?: readonly string[]
  /**
   * The reason that the button is disabled, for example `A wish runs.` or `Not connected.`. It replaces the line of the step.
   */
  disabledReason?: string
  /**
   * The undo waits for its outcome.
   */
  busy: boolean
  /**
   * The refusal line, for example `Not undone. <problem>`. It shows below the first line in `danger-text`.
   */
  line?: string
  onUndo: () => void
}

/**
 * The bar of the last change: the button `Undo last change` and a line that names the items of the last step.
 * The lines are in a polite live region. Below 640 px the line goes below the button.
 */
export const UndoBar = ({ items, disabledReason, busy, line, onUndo }: UndoBarProps) => {
  const hasStep = items !== undefined && items.length > 0
  const first = disabledReason ?? (hasStep ? `Last change: ${items.join(', ')}.` : 'No change to undo.')
  const disabled = disabledReason !== undefined || !hasStep
  return (
    <section aria-label='Changes' tabIndex={-1} className='border-b border-line px-4 py-2 outline-none'>
      <div className='flex flex-wrap items-start gap-x-3 gap-y-2'>
        <Button disabled={disabled} loading={busy} onClick={onUndo}>
          Undo last change
        </Button>
        <div aria-live='polite' className='grid min-w-0 flex-1 basis-64 gap-1 text-small break-words'>
          <p className='text-fg-muted'>{first}</p>
          {line !== undefined && line !== '' && <p className='text-danger-text'>{line}</p>}
        </div>
      </div>
    </section>
  )
}
