import { Button, Callout, Spinner, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import type { ListedState, StatesRead } from '../tools/use-pipeline-states.js'
import { PlanProblem } from './use-plan-action.js'
import { useStructureAction } from './use-structure-action.js'

export interface EarlierStatesProps {
  read: StatesRead
  bytesUrl: (hash: string) => string
  /**
   * With no input port.
   */
  disabled: boolean
  /**
   * Restores the state. Gives the problem of a refusal.
   */
  onRestore: (state: ListedState) => Promise<string | undefined>
  onRetry: () => void
  /**
   * Opens the dialog of the garbage collect. With no value, the panel has no button `Collect garbage...`.
   */
  onCollect?: () => void
  /**
   * Disables `Collect garbage...`, for example while a stage works.
   */
  collectDisabled?: boolean
  /**
   * The first state, for the style guide and the tests. `row` is the position among the rows.
   */
  initial?: { state: 'restoring' | 'not-restored'; row: number; reason?: string }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (value: number) => String(value).padStart(2, '0')

/**
 * The time in the local time of the page: `D MMM, HH:mm`, for example `13 Dec, 13:47`.
 */
export const timeOf = (at: string): string => {
  const date = new Date(at)
  return `${String(date.getDate())} ${MONTHS[date.getMonth()]}, ${two(date.getHours())}:${two(date.getMinutes())}`
}

/**
 * The panel `Earlier states`: a list with a row for each state but the current one. A row has the picture, the time,
 * the changes, and `Restore`. After a restore, the focus goes to the first `Restore` of the new list, or to the item
 * `Earlier states` (the element with `data-earlier-item` in the nearest `data-layout`).
 */
export const EarlierStates = ({
  read,
  bytesUrl,
  disabled,
  onRestore,
  onRetry,
  onCollect,
  collectDisabled = false,
  initial,
}: EarlierStatesProps) => {
  const rows = read.status === 'ready' ? read.states.filter(({ current }) => !current) : []
  const [chosen, setChosen] = useState<string | undefined>(
    initial === undefined ? undefined : rows.at(initial.row)?.key,
  )
  const next = useRef<ListedState | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const readRef = useRef(read)
  readRef.current = read
  const pressed = useRef<StatesRead | undefined>(undefined)
  const action = useStructureAction(
    'Not restored.',
    async () => {
      const state = next.current
      const problem = state === undefined ? undefined : await onRestore(state)
      if (problem === undefined) {
        focusNew()
        return { saved: true }
      }
      pressed.current = undefined
      return { saved: false, reason: problem }
    },
    initial === undefined ? undefined
    : initial.state === 'restoring' ? { state: 'waiting' }
    : { state: 'refused', reason: initial.reason },
  )

  const focusNew = () => {
    if (pressed.current === undefined || pressed.current === readRef.current || readRef.current.status !== 'ready') {
      return
    }
    pressed.current = undefined
    const first = root.current?.querySelector<HTMLElement>('[data-restore]')
    ;(first ?? root.current?.closest('[data-layout]')?.querySelector<HTMLElement>('[data-earlier-item]'))?.focus()
  }

  useEffect(() => {
    focusNew()
  })

  const restore = (state: ListedState) => {
    next.current = state
    pressed.current = read
    setChosen(state.key)
    action.run()
  }

  return (
    <div ref={root} className='grid min-w-0 gap-3 p-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='font-mono text-label font-medium text-fg-muted uppercase'>Earlier states</span>
        {onCollect !== undefined && (
          <Button variant='quiet' disabled={disabled || collectDisabled || action.pending} onClick={onCollect}>
            Collect garbage...
          </Button>
        )}
      </div>
      {read.status === 'loading' && (
        <p role='status' className='flex items-center text-ui text-fg-muted'>
          <Spinner />
          Reading states
        </p>
      )}
      {read.status === 'error' && (
        <Callout variant='danger'>
          <p>The earlier states could not be read.</p>
          <div className='mt-2'>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        </Callout>
      )}
      {read.status === 'ready' && rows.length === 0 && (
        <p className='text-small text-fg-muted'>No earlier states. Each change of this image adds one.</p>
      )}
      {rows.length > 0 && (
        <ul role='list' aria-label='Earlier states' className='grid gap-2'>
          {rows.map((state) => {
            const time = timeOf(state.at)
            const mine = chosen === state.key
            return (
              <li key={state.key} className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                <Thumbnail hash={state.active} bytesUrl={bytesUrl} />
                <span className='min-w-0 flex-1 basis-32 text-ui break-words'>
                  <span>{time}</span>
                  {state.changes.length > 0 && <span className='ms-2 text-fg-muted'>{state.changes.join(', ')}</span>}
                  {state.missing === true && (
                    <span className='ms-2 font-mono text-label font-medium text-danger-text uppercase'>
                      Bytes missing
                    </span>
                  )}
                </span>
                <Button
                  data-restore=''
                  accessibleName={`Restore the state of ${time}`}
                  disabled={disabled || state.missing === true || (action.pending && !mine)}
                  loading={action.pending && mine}
                  onClick={() => {
                    restore(state)
                  }}
                >
                  Restore
                </Button>
                {mine && <PlanProblem text={action.error} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
