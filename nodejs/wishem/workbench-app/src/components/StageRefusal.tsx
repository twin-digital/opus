import { Callout } from './Callout.js'

export const STAGE_REFUSAL_TEXT =
  'The stage takes only custom events. Ask the agent to use a custom event for this input.'

export interface StageRefusalProps {
  /** The number of inputs that the stage refused. With 0, the region is empty. */
  refused: number
}

/**
 * The message below the stage after the stage refuses an input. The polite live region takes no focus. Each refusal
 * replaces the message, so the region holds at most one.
 */
export const StageRefusal = ({ refused }: StageRefusalProps) => (
  <div role='status' aria-label='Stage message'>
    {refused > 0 && (
      <Callout key={refused} variant='warning'>
        {STAGE_REFUSAL_TEXT}
      </Callout>
    )}
  </div>
)
