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
 * `Cancel` and `Undo all`. It moves no focus.
 */
export const UndoCheck = ({ items, busy = false, onUndoAll, onCancel }: UndoCheckProps) => {
  const shown = [...new Set(items)]
  return (
    <Callout variant='warning' title='The undo also removes later changes'>
      <div className='mt-1 grid gap-2'>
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
        <div className='flex flex-wrap justify-end gap-2'>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant='danger' loading={busy} onClick={onUndoAll}>
            Undo all
          </Button>
        </div>
      </div>
    </Callout>
  )
}
