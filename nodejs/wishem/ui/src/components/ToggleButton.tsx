import type { ReactElement, ReactNode } from 'react'
import type { Native } from './native.js'

export interface ToggleButtonProps extends Omit<Native<'button'>, 'type' | 'onClick' | 'aria-pressed' | 'className'> {
  pressed: boolean
  /**
   * A click, Enter, or Space. The value is the other state.
   */
  onPressedChange: (pressed: boolean) => void
  /**
   * Shows after the label. It is a part of the name.
   */
  count?: number
  children: ReactNode
}

const baseClass = [
  'inline-flex items-center justify-center rounded-sm border px-3 py-1.5 text-control font-medium whitespace-nowrap',
  'cursor-pointer',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
  'st-hover:bg-[color-mix(in_srgb,var(--fg)_8%,var(--surface))]',
  'st-active:translate-y-px st-active:bg-[color-mix(in_srgb,var(--fg)_14%,var(--surface))]',
  'disabled:cursor-not-allowed disabled:opacity-45',
].join(' ')

const notPressedClass = 'border-control-border bg-surface text-fg-muted'
const pressedClass = 'border-accent bg-ground text-fg'

/**
 * A button with two states, with `aria-pressed`. It has the look of the neutral `Button`. Pressed, it shows a check
 * mark before the label, and a text in `fg` on the surface `ground` with an `accent` border. Not pressed, the check
 * mark has an empty place of the same width, so that the button keeps its size.
 */
export const ToggleButton = ({
  pressed,
  onPressedChange,
  count,
  children,
  ...rest
}: ToggleButtonProps): ReactElement => (
  <button
    {...rest}
    type='button'
    aria-pressed={pressed}
    className={`${baseClass} ${pressed ? pressedClass : notPressedClass}`}
    onClick={() => {
      onPressedChange(!pressed)
    }}
  >
    <span aria-hidden='true' className='inline-block w-4'>
      {pressed ? '✓' : ''}
    </span>
    {children}
    {count !== undefined && (
      <>
        {' '}
        <span className='ml-1.5 font-mono'>{count}</span>
      </>
    )}
  </button>
)
