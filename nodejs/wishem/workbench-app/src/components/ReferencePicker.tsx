import { Button, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useId, useRef } from 'react'

export interface PickerOption {
  id: string
  name: string
  hash?: string
  /**
   * The name of the stage of a picture.
   */
  group?: string
  /**
   * Why a person cannot pick the option. With a value, the option is disabled.
   */
  reason?: string
}

export interface ReferencePickerProps {
  title: string
  options: readonly PickerOption[]
  /**
   * The text with no option.
   */
  empty: string
  bytesUrl: (hash: string) => string
  onPick: (id: string) => void
  onClose: () => void
  /**
   * Draws the dialog in the flow of the page and not as a modal, for the style guide.
   */
  inline?: boolean
}

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * A dialog with one button for each option. A pick closes it, and so do `Cancel` and Escape.
 */
export const ReferencePicker = ({ title, options, empty, bytesUrl, onPick, onClose, inline }: ReferencePickerProps) => {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    if (!inline && dialog.current?.open === false) {
      dialog.current.showModal()
    }
  }, [inline])

  const groups = [...new Set(options.map(({ group }) => group))]

  const optionOf = (option: PickerOption, index: number) => {
    const reason = option.reason === undefined ? undefined : `${id}-reason-${index}`
    return (
      <li key={option.id} className='grid justify-items-start gap-1'>
        <Button
          variant='quiet'
          disabled={option.reason !== undefined}
          focusableWhenDisabled
          aria-describedby={reason}
          onClick={() => {
            onPick(option.id)
            onClose()
          }}
        >
          <span className='flex min-w-0 items-center gap-2'>
            <Thumbnail hash={option.hash} bytesUrl={bytesUrl} />
            <span className='min-w-0 text-ui break-words whitespace-normal'>{option.name}</span>
          </span>
        </Button>
        {reason !== undefined && (
          <p id={reason} className='text-small break-words text-fg-muted'>
            {option.reason}
          </p>
        )}
      </li>
    )
  }

  return (
    <dialog
      ref={dialog}
      open={inline}
      aria-label={title}
      className={`w-full max-w-full rounded-md border border-line bg-surface p-4 text-fg min-[720px]:max-w-sm ${
        inline ? 'static m-0' : 'm-auto shadow-md backdrop:bg-night/60'
      }`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
        }
      }}
    >
      <div className='grid gap-3'>
        <p className='text-control font-semibold'>{title}</p>
        {options.length === 0 && <p className='text-small text-fg-muted'>{empty}</p>}
        {groups.map((group) => (
          <div key={group ?? ''} role='group' aria-label={group ?? title} className='grid gap-1'>
            {group !== undefined && <span className={label}>{group}</span>}
            <ul className='grid gap-1'>
              {options.map((option, index) => (option.group === group ? optionOf(option, index) : null))}
            </ul>
          </div>
        ))}
        <div className='flex justify-end'>
          <Button variant='quiet' onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </dialog>
  )
}
