import { MenuButton } from '@thrashplay/wishem-ui'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface PictureMenuProps {
  /**
   * The label of the picture.
   */
  name: string
  /**
   * With no input port.
   */
  disabled: boolean
  /**
   * Why `Remove` is disabled, for example `In the output`. With no value, `Remove` works.
   */
  removeReason?: string
  /**
   * Makes the picture its own asset. Gives the problem of a refusal.
   */
  onPromote: () => Promise<string | undefined>
  onRemove: () => void
  /**
   * Holds the menu open, for the style guide.
   */
  open?: boolean
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: { state: 'promoting' | 'not-saved'; reason?: string }
}

/**
 * The menu of a picture of a stage: `Make its own asset` and `Remove`. `Remove` has its reason in the label when it is
 * disabled. The button of the menu is disabled while the promote works.
 */
export const PictureMenu = ({ name, disabled, removeReason, onPromote, onRemove, open, initial }: PictureMenuProps) => {
  const promote = usePlanAction(
    onPromote,
    initial === undefined ? undefined
    : initial.state === 'promoting' ? { state: 'waiting' }
    : { state: 'refused', reason: initial.reason },
  )
  return (
    <>
      <span data-picture-menu=''>
        <MenuButton
          label={`Menu of ${name}`}
          variant='quiet'
          disabled={disabled || promote.pending}
          open={open}
          items={[
            { id: 'promote', label: 'Make its own asset' },
            {
              id: 'remove',
              label: removeReason === undefined ? 'Remove' : `Remove · ${removeReason}`,
              disabled: removeReason !== undefined,
            },
          ]}
          onSelect={(id) => {
            if (id === 'promote') {
              promote.run()
            } else {
              onRemove()
            }
          }}
        />
      </span>
      {promote.pending && (
        <span role='status' className='font-mono text-label font-medium text-fg-muted uppercase'>
          Making an asset
        </span>
      )}
      <PlanProblem text={promote.error} />
    </>
  )
}
