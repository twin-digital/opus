import { copyNotes } from '@thrashplay/wishem-agent/wishes'
import { Button } from './Button.js'
import { Callout } from './Callout.js'

export interface UndoCheckProps {
  /**
   * The later changes that the undo also removes. The check shows each item one time.
   */
  items: readonly string[]
  /**
   * Shows the loading state of `Undo all`.
   */
  busy?: boolean
  onUndoAll: () => void
  onCancel: () => void
}

/**
 * The question before an undo that also removes later changes: the items, the notes of the copies, and the buttons
 * `Cancel` and `Undo all`. The items and the notes scroll when the height is short, and a keyboard can scroll them (the group `Later changes`
 * has `tabIndex` 0). The title and the buttons stay in view. It moves no focus.
 */
export const UndoCheck = ({ items, busy = false, onUndoAll, onCancel }: UndoCheckProps) => {
  const shown = [...new Set(items)]
  return (
    <Callout fill variant='warning' title='The undo also removes later changes'>
      <div className='mt-1 flex min-h-0 flex-1 flex-col gap-2'>
        <div role='group' aria-label='Later changes' tabIndex={0} className='grid min-h-0 gap-2 overflow-y-auto'>
          <ul className='grid gap-0.5'>
            {shown.map((item) => (
              <li key={item} className='font-mono text-small break-words text-fg'>
                {item}
              </li>
            ))}
          </ul>
          {copyNotes(shown).map((note) => (
            <p key={note} className='text-small text-fg-muted'>
              {note}
            </p>
          ))}
        </div>
        <div className='flex shrink-0 flex-wrap justify-end gap-2'>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant='danger' loading={busy} onClick={onUndoAll}>
            Undo all
          </Button>
        </div>
      </div>
    </Callout>
  )
}
