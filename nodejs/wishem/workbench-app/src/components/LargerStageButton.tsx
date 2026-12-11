import { Button } from '@thrashplay/wishem-ui'

export interface LargerStageButtonProps {
  pressed: boolean
  /**
   * Gets the other state.
   */
  onPress: (pressed: boolean) => void
}

/**
 * The toggle `Larger stage` at the start of the run area. While it is pressed, the left column is hidden.
 */
export const LargerStageButton = ({ pressed, onPress }: LargerStageButtonProps) => (
  <span className='inline-flex self-start rounded-sm [&>button[aria-pressed=true]]:bg-[color-mix(in_srgb,var(--fg)_14%,var(--surface))] [&>button[aria-pressed=true]]:text-fg'>
    <Button
      variant='quiet'
      aria-pressed={pressed}
      onClick={() => {
        onPress(!pressed)
      }}
    >
      Larger stage
    </Button>
  </span>
)
