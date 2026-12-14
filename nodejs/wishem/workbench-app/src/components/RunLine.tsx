import type { RunView } from '@thrashplay/wishem-image-pipeline'
import { Button, Callout, TaskStatus } from '@thrashplay/wishem-ui'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface RunLineProps {
  run: Pick<RunView, 'status' | 'progress' | 'error' | 'problem'>
  disabled: boolean
  /**
   * Each gives the problem of a refusal.
   */
  onStop: () => Promise<string | undefined>
  onRunAgain: () => Promise<string | undefined>
}

/**
 * The run of a component: the status with `Stop` while it works, else its error, its problem, and `Run again`.
 */
export const RunLine = ({ run, disabled, onStop, onRunAgain }: RunLineProps) => {
  const stop = usePlanAction(onStop)
  const again = usePlanAction(onRunAgain)
  const { status, progress = null, error, problem } = run
  const working = status === 'working'
  const stopped = status === 'failed' || status === 'interrupted'

  if (!working && !stopped && problem === undefined) {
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
      {!working && (
        <Button disabled={disabled || again.pending} focusableWhenDisabled={again.pending} onClick={again.run}>
          Run again
        </Button>
      )}
      <PlanProblem text={stop.error ?? again.error} />
    </div>
  )
}
