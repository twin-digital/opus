import { useLayoutEffect, useRef } from 'react'
import { Button } from './Button.js'
import { PromptBox } from './PromptBox.js'
import { UndoCheck, type UndoCheckProps } from './UndoCheck.js'
import { WishTurn, type WishTurnProps } from './WishTurn.js'

export interface WishDockProps {
  turns: readonly (WishTurnProps & { key: string })[]
  working: boolean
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
  onSend: (text: string) => void
  onStop: () => void
  onUndo: () => void
}

const PLACEHOLDER = 'Describe a change to your game or to the workbench.'

/**
 * The region `Wishes`: the header with `Undo last wish`, the conversation, an optional undo check, and the prompt
 * box. The conversation and the check scroll inside the maximum height `--dock-max-height`.
 *
 * Focus moves when `check` changes between unset and set, and after a new `boxKey`. It moves at no other time.
 */
export const WishDock = ({
  turns,
  working,
  disabledReason,
  sendLine,
  canUndo,
  undoBusy,
  undoLine,
  check,
  boxKey,
  draft,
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
      boxRef.current?.querySelector('textarea')?.focus()
    }
  }, [checkOpen, canUndo])

  useLayoutEffect(() => {
    if (previousBoxKey.current === boxKey) {
      return
    }
    previousBoxKey.current = boxKey
    boxRef.current?.querySelector('textarea')?.focus()
  }, [boxKey])

  return (
    <aside
      aria-label='Wishes'
      className='flex max-h-(--dock-max-height) flex-col gap-3 overflow-hidden border-t border-line bg-surface p-4'
    >
      <div className='flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2'>
        <span className='font-mono text-label font-medium text-fg-muted uppercase'>Wishes</span>
        <Button ref={undoRef} loading={undoBusy} disabled={!canUndo && !undoBusy} onClick={onUndo}>
          Undo last wish
        </Button>
      </div>
      {undoLine !== undefined && <p className='shrink-0 text-small break-words text-danger-text'>{undoLine}</p>}
      <div
        role='log'
        aria-label='Conversation'
        tabIndex={0}
        ref={logRef}
        className='grid min-h-12 flex-1 content-start gap-3 overflow-y-auto'
      >
        {turns.length === 0 ?
          <p className='text-ui text-fg-muted'>No wishes yet. Type a wish below.</p>
        : turns.map(({ key, ...props }) => <WishTurn key={key} {...props} />)}
      </div>
      {check && (
        <div ref={checkRef} className='max-h-[calc(var(--dock-max-height)/3)] min-h-10 overflow-y-auto'>
          <UndoCheck {...check} />
        </div>
      )}
      <div ref={boxRef} className='shrink-0'>
        <PromptBox
          key={boxKey}
          label='Wish'
          placeholder={PLACEHOLDER}
          minLines={2}
          maxLines={6}
          defaultValue={draft}
          working={working}
          disabled={disabledReason !== undefined}
          disabledReason={disabledReason}
          onSend={onSend}
          onStop={onStop}
        />
      </div>
      {sendLine !== undefined && <p className='shrink-0 text-small break-words text-danger-text'>{sendLine}</p>}
    </aside>
  )
}
