import { useStructureAction, type InitialAction, type StructureAction } from './use-structure-action.js'

/**
 * The state of a control of the image tab: pending while its plan runs, and the problem of a refused plan.
 * `send` runs the plan and gives the problem of a refusal.
 */
export const usePlanAction = (send: () => Promise<string | undefined>, initial?: InitialAction): StructureAction =>
  useStructureAction(
    'Not saved.',
    async () => {
      const problem = await send()
      return problem === undefined ? { saved: true } : { saved: false, reason: problem }
    },
    initial,
  )

/**
 * The problem of a refused plan, at its control.
 */
export const PlanProblem = ({ text }: { text: string | undefined }) =>
  text === undefined ? null : (
    <p role='alert' data-shown-error='' className='basis-full text-ui break-words text-danger-text'>
      {text}
    </p>
  )
