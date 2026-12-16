import { Button, ToggleButton, type ButtonVariant } from '@thrashplay/wishem-ui'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'
import { StateMatrix } from '../../StateMatrix.js'

const variants: { variant: ButtonVariant; label: string }[] = [
  { variant: 'maker', label: 'Apply' },
  { variant: 'neutral', label: 'Cancel' },
  { variant: 'quiet', label: 'Reset' },
  { variant: 'danger', label: 'Delete' },
]

const noop = () => undefined

/**
 * The toggle button not pressed, pressed, with a count, with the focus ring, and disabled.
 */
const ToggleButtons = () => (
  <Specimen label='Toggle button'>
    <div className='flex flex-wrap items-center gap-3 bg-surface p-4' data-testid='toggle-button'>
      <div data-testid='toggle-button-off'>
        <ToggleButton pressed={false} onPressedChange={noop}>
          Errors
        </ToggleButton>
      </div>
      <div data-testid='toggle-button-on'>
        <ToggleButton pressed onPressedChange={noop}>
          Errors
        </ToggleButton>
      </div>
      <div data-testid='toggle-button-count'>
        <ToggleButton pressed={false} onPressedChange={noop} count={2}>
          Warnings
        </ToggleButton>
      </div>
      <Forced state='focus' testId='toggle-button-focus'>
        <ToggleButton pressed onPressedChange={noop} count={12}>
          Messages
        </ToggleButton>
      </Forced>
      <div data-testid='toggle-button-disabled'>
        <ToggleButton pressed={false} onPressedChange={noop} disabled>
          Errors
        </ToggleButton>
      </div>
    </div>
  </Specimen>
)

/**
 * The four button variants in each state.
 */
const ButtonMatrix = () => (
  <StateMatrix
    columns={['Default', 'Hover', 'Active', 'Focus', 'Disabled', 'Loading']}
    rows={variants.map(({ variant, label }) => ({
      label: variant,
      cells: [
        <div key='default' data-testid={`button-${variant}-default`}>
          <Button variant={variant}>{label}</Button>
        </div>,
        <Forced key='hover' state='hover' testId={`button-${variant}-hover`}>
          <Button variant={variant}>{label}</Button>
        </Forced>,
        <Forced key='active' state='active' testId={`button-${variant}-active`}>
          <Button variant={variant}>{label}</Button>
        </Forced>,
        <Forced key='focus' state='focus' testId={`button-${variant}-focus`}>
          <Button variant={variant}>{label}</Button>
        </Forced>,
        <div key='disabled' data-testid={`button-${variant}-disabled`}>
          <Button variant={variant} disabled>
            {label}
          </Button>
        </div>,
        <div key='loading' data-testid={`button-${variant}-loading`}>
          <Button variant={variant} loading>
            {label}
          </Button>
        </div>,
      ],
    }))}
  />
)

/**
 * The four button variants in each state, then the toggle button.
 */
export const Buttons = () => (
  <>
    <ButtonMatrix />
    <ToggleButtons />
  </>
)
