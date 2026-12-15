import { Button } from '@thrashplay/wishem-ui'
import { useEffect, useRef, type ReactNode } from 'react'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface ConfirmDialogProps {
  /**
   * The accessible name of the dialog.
   */
  title: string
  /**
   * The question or the news.
   */
  message: ReactNode
  /**
   * The button that confirms, and its action. It gives the problem of a refusal. With no value, the dialog has the
   * button `Close` only.
   */
  confirm?: { label: string; run: () => Promise<string | undefined> }
  onClose: () => void
  /**
   * Draws the dialog in the flow of the page and not as a modal, for the style guide.
   */
  inline?: boolean
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: { state: 'working' | 'failed'; reason?: string }
}

/**
 * A modal dialog with a message, `Cancel`, and a button that confirms. A confirm that works disables `Cancel`. A
 * refused confirm shows its problem. Escape cancels. The dialog holds the focus, and the browser gives it back to
 * the control that opened the dialog.
 */
export const ConfirmDialog = ({ title, message, confirm, onClose, inline, initial }: ConfirmDialogProps) => {
  const dialog = useRef<HTMLDialogElement>(null)
  const action = usePlanAction(
    async () => {
      const problem = await confirm?.run()
      if (problem === undefined) {
        onClose()
      }
      return problem
    },
    initial === undefined ? undefined
    : initial.state === 'working' ? { state: 'waiting' }
    : { state: 'refused', reason: initial.reason },
  )

  useEffect(() => {
    if (!inline && dialog.current?.open === false) {
      dialog.current.showModal()
    }
  }, [inline])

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
        if (!action.pending) {
          onClose()
        }
      }}
      onClose={() => {
        // A browser can close the dialog with no cancelable event, for example at a second Escape.
        if (action.pending) {
          dialog.current?.showModal()
        } else {
          onClose()
        }
      }}
    >
      <div className='grid gap-3'>
        <p className='text-control break-words'>{message}</p>
        <PlanProblem text={action.error} />
        <div className='flex flex-wrap justify-end gap-2'>
          {confirm === undefined ?
            <Button variant='maker' onClick={onClose}>
              Close
            </Button>
          : <>
              <Button variant='quiet' disabled={action.pending} onClick={onClose}>
                Cancel
              </Button>
              <Button variant='danger' loading={action.pending} onClick={action.run}>
                {confirm.label}
              </Button>
            </>
          }
        </div>
      </div>
    </dialog>
  )
}
