import { useLayoutEffect, useRef } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import { PromptBox } from './PromptBox.js'
import { UndoCheck, type UndoCheckProps } from './UndoCheck.js'
import { WishTurn, type WishTurnProps } from './WishTurn.js'

export interface WishDockProps {
  turns: readonly (WishTurnProps & { key: string })[]
  working: boolean
  /**
   * A question waits for the person. The prompt box says so instead of "working".
   */
  waiting?: boolean
  /**
   * Locks the prompt box and shows the reason, for example `Not connected` or `An undo runs.`
   */
  disabledReason?: string
  sendLine?: string
  canUndo: boolean
  undoBusy: boolean
  undoLine?: string
  check?: UndoCheckProps
  /**
   * A new value remounts the prompt box.
   */
  boxKey: number
  /**
   * The text of a new prompt box.
   */
  draft: string
  /**
   * The least height of the prompt box in lines. The default is 2.
   */
  minLines?: number
  onSend: (text: string) => void
  onStop: () => void
  onUndo: () => void
}

const PLACEHOLDER = 'Describe a change to your game or to the workbench.'

/**
 * The region `Wishes`, the panel of the tab `Wishes` of the `Dock`: the header with `Undo last wish`, the conversation,
 * an optional undo check, and the prompt box. The header and the prompt box keep their size. The conversation takes
 * the rest of the height of the `Dock` and scrolls. An open check replaces the conversation: the log stays mounted and hidden, and
 * the items of the check scroll.
 *
 * Focus moves when `check` changes between unset and set, after a new `boxKey`, and when the prompt box becomes
 * enabled after the check closed. It moves at no other time.
 */
export const WishDock = ({
  turns,
  working,
  waiting = false,
  disabledReason,
  sendLine,
  canUndo,
  undoBusy,
  undoLine,
  check,
  boxKey,
  draft,
  minLines = 2,
  onSend,
  onStop,
  onUndo,
}: WishDockProps) => {
  const logRef = useRef<HTMLDivElement>(null)
  const checkRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const checkOpen = check !== undefined
  const previousCheckOpen = useRef(checkOpen)
  const previousBoxKey = useRef(boxKey)
  const focusWhenEnabled = useRef(false)
  const last = turns.at(-1)
  const lastSignature = JSON.stringify(last)

  // The conversation shows its newest turn.
  useLayoutEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [turns.length, lastSignature])

  useLayoutEffect(() => {
    if (previousCheckOpen.current === checkOpen) {
      return
    }
    previousCheckOpen.current = checkOpen
    if (checkOpen) {
      Array.from(checkRef.current?.querySelectorAll('button') ?? [])
        .find((button) => button.textContent === 'Cancel')
        ?.focus()
    } else if (canUndo) {
      undoRef.current?.focus()
    } else {
      const area = boxRef.current?.querySelector('textarea')
      focusWhenEnabled.current = area?.disabled === true
      area?.focus()
    }
  }, [checkOpen, canUndo])

  // The text gets the focus of a closed check when the prompt box becomes enabled.
  useLayoutEffect(() => {
    const area = boxRef.current?.querySelector('textarea')
    if (focusWhenEnabled.current && area?.disabled === false) {
      focusWhenEnabled.current = false
      area.focus()
    }
  }, [disabledReason])

  useLayoutEffect(() => {
    if (previousBoxKey.current === boxKey) {
      return
    }
    previousBoxKey.current = boxKey
    boxRef.current?.querySelector('textarea')?.focus()
  }, [boxKey])

  return (
    <aside aria-label='Wishes' className='flex min-h-0 flex-1 flex-col gap-3 overflow-hidden'>
      <div className='flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2'>
        <Button ref={undoRef} loading={undoBusy} disabled={!canUndo && !undoBusy} onClick={onUndo}>
          Undo last wish
        </Button>
      </div>
      {undoLine !== undefined && (
        <p data-shown-error='' className='shrink-0 text-small break-words text-danger-text'>
          {undoLine}
        </p>
      )}
      <div
        role='log'
        aria-label='Conversation'
        tabIndex={0}
        ref={logRef}
        hidden={checkOpen}
        className='grid min-h-0 flex-1 content-start gap-3 overflow-y-auto'
      >
        {turns.length === 0 ?
          <p className='text-ui text-fg-muted'>No wishes yet. Type a wish below.</p>
        : turns.map(({ key, ...props }) => <WishTurn key={key} {...props} />)}
      </div>
      {check && (
        <div ref={checkRef} className='flex min-h-0 flex-1 flex-col'>
          <UndoCheck {...check} />
        </div>
      )}
      <div ref={boxRef} className='shrink-0'>
        <PromptBox
          key={boxKey}
          label='Wish'
          placeholder={PLACEHOLDER}
          minLines={minLines}
          maxLines={6}
          defaultValue={draft}
          working={working}
          waiting={waiting}
          disabled={disabledReason !== undefined}
          disabledReason={disabledReason}
          onSend={onSend}
          onStop={onStop}
        />
      </div>
      {sendLine !== undefined && (
        <p data-shown-error='' className='shrink-0 text-small break-words text-danger-text'>
          {sendLine}
        </p>
      )}
    </aside>
  )
}
