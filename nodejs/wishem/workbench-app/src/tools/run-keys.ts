import { useEffect, useRef } from 'react'
import type { RunControl, RunState } from '../components/run-bar-types.js'

export type RunKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'isComposing'>

/**
 * The control of a run key, or `undefined` for a key that is no run key. Ctrl+P gives `run` for `Stopped` and `Failed`,
 * `resume` for `Paused`, and else `pause`. Ctrl+Shift+P gives `stop`, F10 gives `step`, and Ctrl+F10 gives `back`.
 *
 * ```ts
 * runKeyOf(event, 'Paused') // 'resume' for Ctrl+P
 * ```
 */
export const runKeyOf = (event: RunKeyEvent, status: RunState['status']): RunControl | undefined => {
  if (event.altKey || event.metaKey || event.isComposing) {
    return undefined
  }
  if (event.key === 'F10') {
    if (event.shiftKey) {
      return undefined
    }
    return event.ctrlKey ? 'back' : 'step'
  }
  if (event.ctrlKey && (event.key === 'p' || event.key === 'P')) {
    if (event.shiftKey) {
      return 'stop'
    }
    if (status === 'Stopped' || status === 'Failed') {
      return 'run'
    }
    return status === 'Paused' ? 'resume' : 'pause'
  }
  return undefined
}

const takesText = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)

/**
 * Presses the control of a run key while the component is mounted. The listener is on `window` in the capture phase, so
 * a view that stops the event does not block a run key. The listener prevents the default action of each run key that
 * it reads, with two exceptions: F10 and Ctrl+F10 in a text box keep their default action. It does not stop the event
 * and does not move the focus. Ctrl+Shift+P in a text box presses no control. A repeated key presses no control.
 *
 * ```ts
 * useRunKeys(state.status, onControl)
 * ```
 */
export const useRunKeys = (status: RunState['status'], onControl: (control: RunControl) => void): void => {
  const latest = useRef({ status, onControl })
  latest.current = { status, onControl }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const control = runKeyOf(event, latest.current.status)
      if (control === undefined) {
        return
      }
      if (takesText(event.composedPath()[0] ?? null)) {
        if (control === 'step' || control === 'back') {
          return
        }
        if (control === 'stop') {
          event.preventDefault()
          return
        }
      }
      event.preventDefault()
      if (event.repeat) {
        return
      }
      latest.current.onControl(control)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])
}
