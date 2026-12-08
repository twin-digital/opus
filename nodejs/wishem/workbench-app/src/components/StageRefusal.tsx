import { Callout } from '@thrashplay/wishem-ui'

export const STAGE_REFUSAL_TEXT =
  'The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.'

export interface StageRefusalProps {
  /**
   * Whether to show the message. When false, the region is empty.
   */
  shown: boolean
}

/**
 * The message below the stage after the stage refuses an input. The polite live region takes no focus. It adds no
 * space while it is empty. The message node stays the same while it shows, so a burst of refusals gives one
 * announcement.
 */
export const StageRefusal = ({ shown }: StageRefusalProps) => (
  <div role='status' aria-label='Stage message' className={shown ? 'mt-4' : undefined}>
    {shown && <Callout variant='warning'>{STAGE_REFUSAL_TEXT}</Callout>}
  </div>
)
