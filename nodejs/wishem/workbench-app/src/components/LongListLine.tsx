import { useLayoutEffect, useRef, type ReactElement } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import { LIST_LIMIT } from './list-limit.js'

export interface LongListLineProps {
  /**
   * The ID of the row. The line sets the IDs `<id>-shown` and refers to `<id>-items`.
   */
  readonly id: string
  /**
   * The number of items in the value.
   */
  readonly count: number
  /**
   * The number of shown items.
   */
  readonly shown: number
  /**
   * True when the control shows each item.
   */
  readonly open: boolean
  /**
   * The label of the field, for the accessible name.
   */
  readonly label: string
  /**
   * The text of the button when the control shows each item. Default: `Show the last <LIST_LIMIT>`.
   */
  readonly openText?: string
  readonly onToggle: () => void
  /**
   * Called when the button unmounts while it has the focus.
   */
  readonly onFocusLost: () => void
}

/**
 * The line above a long list: the count text and the button that shows all items or only `LIST_LIMIT` items.
 * The list that the button controls has the ID `<id>-items` and the description `<id>-shown`.
 */
export const LongListLine = ({
  id,
  count,
  shown,
  open,
  label,
  openText = `Show the last ${LIST_LIMIT}`,
  onToggle,
  onFocusLost,
}: LongListLineProps): ReactElement => {
  const button = useRef<HTMLButtonElement>(null)
  const lost = useRef(onFocusLost)
  lost.current = onFocusLost

  // The cleanup runs while the button is still in the DOM.
  useLayoutEffect(
    () => () => {
      if (button.current !== null && document.activeElement === button.current) {
        lost.current()
      }
    },
    [],
  )

  const text = open ? openText : `Show all ${count}`
  return (
    <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>
      <span id={`${id}-shown`} className='text-ui text-fg-muted'>
        {`${shown} of ${count} shown`}
      </span>
      <Button
        ref={button}
        variant='quiet'
        accessibleName={`${text} ${label}`}
        aria-expanded={open}
        aria-controls={`${id}-items`}
        onClick={onToggle}
      >
        {text}
      </Button>
    </div>
  )
}
