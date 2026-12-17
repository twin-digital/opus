import { ToggleButton } from '@thrashplay/wishem-ui'
import { LargerStageButton } from './LargerStageButton.js'

export interface StageControlsProps {
  /**
   * With a value, the button `Larger stage`.
   */
  larger?: { pressed: boolean; onPress: (pressed: boolean) => void }
  /**
   * The state of the toggle `Selection outline`.
   */
  outline: boolean
  /**
   * Gets the other state of the toggle.
   */
  onOutline: (shown: boolean) => void
}

/**
 * The row above the run bar: `Larger stage` (when the page is wide), the toggle `Selection outline`, and the hint of
 * the Alt+click. The row wraps on a narrow width.
 */
export const StageControls = ({ larger, outline, onOutline }: StageControlsProps) => (
  <div className='flex flex-wrap items-center gap-2'>
    {larger && <LargerStageButton pressed={larger.pressed} onPress={larger.onPress} />}
    <ToggleButton pressed={outline} onPressedChange={onOutline}>
      Selection outline
    </ToggleButton>
    <p className='text-small text-fg-muted'>Alt+click selects an entity.</p>
  </div>
)
