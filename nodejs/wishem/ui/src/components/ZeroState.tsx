import type { ReactNode } from 'react'

export interface ZeroStateProps {
  /**
   * A short mono label, for example "Workbench".
   */
  label: string
  /**
   * One line of text, for example "Nothing to show yet."
   */
  message: string
  /**
   * A control below the text, such as a button.
   */
  action?: ReactNode
}

/**
 * Shows a label and a line of text, and an optional action below them, in the center of the space that it gets.
 */
export const ZeroState = ({ label, message, action }: ZeroStateProps) => (
  <div className='grid h-full place-content-center gap-1.5 text-center'>
    <p className='font-mono text-label font-medium text-fg-muted uppercase'>{label}</p>
    <p className='text-ui text-fg-muted'>{message}</p>
    {action !== undefined && <div className='mt-2'>{action}</div>}
  </div>
)
