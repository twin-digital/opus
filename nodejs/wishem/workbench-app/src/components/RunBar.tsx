import { useId, useRef, type KeyboardEvent } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import type { RunControl, RunState } from './run-bar-types.js'

export interface RunBarProps {
  state: RunState
  /**
   * The control that waits for its outcome.
   */
  busy?: RunControl
  /**
   * The text of the element with the role alert. A list shows one line for each item, in order.
   */
  alert?: string | readonly string[]
  /**
   * The version of the scripts that the construct runs. It gives `data-scripts-version`, which does not show.
   */
  scriptsVersion?: number
  onControl?: (control: RunControl) => void
}

const statusClass: Record<RunState['status'], string> = {
  Running: 'text-success-text',
  Paused: 'text-warning-text',
  Failed: 'text-danger-text',
  Starting: 'text-fg-muted',
  Stopped: 'text-fg-muted',
}

const KEYS: Record<RunControl, { title: string; aria: string }> = {
  run: { title: 'Ctrl+P', aria: 'Control+P' },
  pause: { title: 'Ctrl+P', aria: 'Control+P' },
  resume: { title: 'Ctrl+P', aria: 'Control+P' },
  stop: { title: 'Ctrl+Shift+P', aria: 'Control+Shift+P' },
  step: { title: 'F10', aria: 'F10' },
  back: { title: 'Ctrl+F10', aria: 'Control+F10' },
}

const labelClass = 'font-mono text-label font-medium uppercase'

/**
 * The toolbar that runs, pauses, and steps the product, with its status and its readout.
 * Each button has a tooltip with its label and its key, and `aria-keyshortcuts` with its key.
 */
export const RunBar = ({ state, busy, alert, scriptsVersion, onControl }: RunBarProps) => {
  const bar = useRef<HTMLDivElement>(null)
  const { status, enabled, readout, reason } = state
  const reasonId = useId()
  const active = status === 'Starting' || status === 'Running' || status === 'Paused'
  const controls: { control: RunControl; label: string; maker?: boolean }[] = [
    active ? { control: 'stop', label: 'Stop' } : { control: 'run', label: 'Run', maker: true },
    status === 'Paused' ? { control: 'resume', label: 'Resume', maker: true } : { control: 'pause', label: 'Pause' },
    { control: 'step', label: 'Step' },
    { control: 'back', label: 'Step back' },
  ]
  const found = controls.findIndex(({ control }) => enabled.has(control))
  const stop = Math.max(found, 0)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    const all = Array.from(bar.current?.querySelectorAll('button') ?? [])
    const isEnabled = (button: HTMLButtonElement) => button.getAttribute('aria-disabled') !== 'true'
    const enabledButtons = all.filter(isEnabled)
    if (enabledButtons.length === 0) {
      return
    }
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    // The first enabled button after (or before) the position, wrapping around.
    const neighbor = (step: 1 | -1) => {
      for (let offset = 1; offset <= all.length; offset++) {
        const candidate = all[(((at + step * offset) % all.length) + all.length) % all.length]
        if (isEnabled(candidate)) {
          return candidate
        }
      }
      return undefined
    }
    let next: HTMLButtonElement | undefined
    if (event.key === 'ArrowRight') {
      next = at < 0 ? enabledButtons[0] : neighbor(1)
    } else if (event.key === 'ArrowLeft') {
      next = at < 0 ? enabledButtons[enabledButtons.length - 1] : neighbor(-1)
    } else if (event.key === 'Home') {
      next = enabledButtons[0]
    } else if (event.key === 'End') {
      next = enabledButtons[enabledButtons.length - 1]
    } else {
      return
    }
    event.preventDefault()
    next?.focus()
  }

  const lines = (typeof alert === 'string' ? [alert] : (alert ?? [])).filter((text) => text !== '')

  return (
    <div className='grid gap-2' data-scripts-version={scriptsVersion}>
      <div
        ref={bar}
        role='toolbar'
        aria-label='Product controls'
        onKeyDown={onKeyDown}
        className='flex flex-wrap items-center gap-x-3 gap-y-2'
      >
        <span className={`${labelClass} text-fg`}>Product</span>
        <span role='status' aria-label='Run state' className={`${labelClass} ${statusClass[status]}`}>
          {status}
        </span>
        <div className='flex basis-full flex-wrap items-center gap-2'>
          {controls.map(({ control, label, maker }, index) => (
            <Button
              key={index}
              variant={maker ? 'maker' : 'neutral'}
              disabled={!enabled.has(control)}
              focusableWhenDisabled
              loading={busy === control}
              title={`${label} (${KEYS[control].title})`}
              aria-keyshortcuts={KEYS[control].aria}
              tabIndex={index === stop ? 0 : -1}
              {...(reason !== undefined && control === 'run' && { 'aria-describedby': reasonId })}
              onClick={() => onControl?.(control)}
            >
              {label}
            </Button>
          ))}
          {readout && (
            <>
              <span className={`${labelClass} text-fg-muted`}>Tick {readout.ticks}</span>
              <span className={`${labelClass} text-fg-muted`}>{readout.seconds} s</span>
            </>
          )}
        </div>
      </div>
      {reason !== undefined && (
        <p id={reasonId} className='text-sm text-fg-muted'>
          {reason}
        </p>
      )}
      {lines.length > 0 && (
        <div role='alert' className='grid gap-1 text-ui text-danger-text'>
          {lines.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
      )}
    </div>
  )
}
