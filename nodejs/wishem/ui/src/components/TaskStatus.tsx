import { describeComponentCycle, type TaskView, type TaskViewStatus } from '@thrashplay/wishem-core'
import { useLayoutEffect, useRef, useState } from 'react'
import { Badge, type BadgeVariant } from './Badge.js'
import { Button } from './Button.js'
import { Spinner } from './Spinner.js'

type StopOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly problems: readonly { readonly message: string }[] }

export interface TaskStatusProps {
  task: TaskView
  /**
   * With no value, no Stop button.
   */
  onStop?: () => Promise<StopOutcome>
}

const badges: Record<TaskViewStatus, { variant: BadgeVariant; text: string }> = {
  idle: { variant: 'neutral', text: 'Idle' },
  working: { variant: 'info', text: 'Working' },
  failed: { variant: 'danger', text: 'Failed' },
  interrupted: { variant: 'warning', text: 'Interrupted' },
}

const REFUSED = 'The workbench refused the change.'

const refusalText = ({ reason, problems }: Extract<StopOutcome, { ok: false }>): string => {
  switch (reason) {
    case 'not-running':
      return 'The workbench does not run. Start it, and try again.'
    case 'unknown':
      return 'The connection ended before an answer. Look at the task after it connects.'
    case 'not-permitted':
      return 'This page cannot send changes.'
    case 'failed':
      return 'The workbench failed to apply the change.'
    case 'invalid':
      return problems[0]?.message ?? REFUSED
    default:
      return REFUSED
  }
}

interface StopButtonProps {
  event: string | null
  loading: boolean
  onClick: () => void
}

/**
 * Gives the focus to the root of its `TaskStatus` when it goes away with the focus.
 */
const StopButton = ({ event, loading, onClick }: StopButtonProps) => {
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const element = button.current
    const root = element?.closest<HTMLElement>('[data-task-status]')
    // The cleanup runs while the button is still in the document.
    return () => {
      if (element?.matches(':focus')) {
        root?.focus()
      }
    }
  }, [])
  return (
    <span className='order-3'>
      <Button
        ref={button}
        loading={loading}
        accessibleName={event === null ? 'Stop the task' : `Stop the task ${event}`}
        onClick={onClick}
      >
        Stop
      </Button>
    </span>
  )
}

/**
 * The status of the task of one component, with `Stop` while it works.
 * The `working` status has the attribute `data-task-working`, which `wishem-driver state` reads.
 * The `failed` status has the attribute `data-shown-error`, which marks an error that the page shows.
 *
 * ```tsx
 * <TaskStatus task={wishem.task} onStop={wishem.stopTask} />
 * ```
 */
export const TaskStatus = ({ task, onStop }: TaskStatusProps) => {
  const [stopping, setStopping] = useState(false)
  const [refusal, setRefusal] = useState<{ status: TaskViewStatus; text?: string }>({ status: task.status })
  // A new status removes the refusal.
  if (refusal.status !== task.status) {
    setRefusal({ status: task.status })
  }

  const working = task.status === 'working'
  const { variant, text } = badges[task.status]
  const cycle = task.cycle !== null && task.cycle.length > 0 ? task.cycle : null
  const detail =
    task.status === 'idle' ?
      ''
    : [task.event, working ? task.progress : null].filter((part) => part !== null).join(' · ')

  const stop = async (send: NonNullable<TaskStatusProps['onStop']>) => {
    setStopping(true)
    setRefusal(({ status }) => ({ status }))
    const outcome = await send()
    setStopping(false)
    if (!outcome.ok) {
      setRefusal(({ status }) => ({ status, text: `The task is not stopped. ${refusalText(outcome)}` }))
    }
  }

  return (
    <div
      data-task-status=''
      {...(working ? { 'data-task-working': '' } : {})}
      {...(task.status === 'failed' ? { 'data-shown-error': '' } : {})}
      tabIndex={-1}
      className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-sm text-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maker-text'
    >
      <div role='status' className='contents'>
        <span className='order-1 flex gap-1'>
          <Badge variant={variant}>
            {working && <Spinner />}
            {text}
          </Badge>
          {task.outOfDate && <Badge variant='warning'>Out of date</Badge>}
          {cycle && <Badge variant='warning'>Cycle</Badge>}
        </span>
        {task.error !== null && <p className='order-4 m-0 basis-full wrap-anywhere text-fg'>{task.error}</p>}
        {/* The error of a refused write holds the text of the cycle. */}
        {cycle && task.error === null && (
          <p className='order-4 m-0 min-w-0 basis-full break-words text-fg'>
            A chain of tasks makes a cycle: {describeComponentCycle(cycle)}
          </p>
        )}
        {refusal.text !== undefined && <p className='order-4 m-0 basis-full wrap-anywhere text-fg'>{refusal.text}</p>}
      </div>
      {detail !== '' && <span className='order-2 min-w-0 wrap-anywhere text-fg-muted'>{detail}</span>}
      {working && onStop && <StopButton event={task.event} loading={stopping} onClick={() => void stop(onStop)} />}
    </div>
  )
}
