import type { ReactNode } from 'react'
import type { RunView } from '@thrashplay/wishem-image-pipeline'
import { Button, Callout, TaskStatus } from '@thrashplay/wishem-ui'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface RunLineProps {
  run: Pick<RunView, 'status' | 'progress' | 'error' | 'problem'>
  disabled: boolean
  /**
   * Disables the run button only.
   */
  runDisabled?: boolean
  /**
   * Each gives the problem of a refusal.
   */
  onStop: () => Promise<string | undefined>
  onRunAgain: () => Promise<string | undefined>
  /**
   * The label of the run button.
   */
  label?: string
  /**
   * Shows the run button also with no failed run and no problem.
   */
  always?: boolean
  /**
   * A control after the run button.
   */
  after?: ReactNode
  /**
   * A line after the problem.
   */
  note?: string
}

/**
 * The run of a component: the status with `Stop` while it works, else the run button. Then its error and its problem.
 */
export const RunLine = ({
  run,
  disabled,
  runDisabled = false,
  onStop,
  onRunAgain,
  label = 'Run again',
  always = false,
  after,
  note,
}: RunLineProps) => {
  const stop = usePlanAction(onStop)
  const again = usePlanAction(onRunAgain)
  const { status, progress = null, error, problem } = run
  const working = status === 'working'
  const stopped = status === 'failed' || status === 'interrupted'
  const runnable = !working && (always || stopped || problem !== undefined)

  if (!working && !runnable && !after && note === undefined) {
    return null
  }
  return (
    <div className='flex min-w-0 flex-wrap items-center gap-2'>
      {working && (
        <>
          <TaskStatus task={{ event: null, status, progress, error: null, outOfDate: false, cycle: null }} />
          <Button disabled={disabled || stop.pending} focusableWhenDisabled={stop.pending} onClick={stop.run}>
            Stop
          </Button>
        </>
      )}
      {runnable && (
        <Button
          disabled={disabled || runDisabled || again.pending}
          focusableWhenDisabled={again.pending}
          onClick={again.run}
        >
          {label}
        </Button>
      )}
      {after}
      <PlanProblem text={stop.error ?? again.error} />
      {error !== undefined && (
        <div className='basis-full'>
          <Callout variant='danger'>{error}</Callout>
        </div>
      )}
      {problem !== undefined && (
        <div className='basis-full'>
          <Callout variant='warning'>{problem}</Callout>
        </div>
      )}
      {note !== undefined && <p className='basis-full text-ui text-fg-muted'>{note}</p>}
    </div>
  )
}
