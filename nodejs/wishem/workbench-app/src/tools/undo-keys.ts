import { useEffect, useRef } from 'react'
import type { RunKeyEvent } from './run-keys.js'

export type UndoKey = 'undo' | 'redo'

/**
 * The key of an undo or redo press, or `undefined` for a key that is neither. Ctrl+Z gives `undo`. Ctrl+Shift+Z and
 * Ctrl+Y give `redo`. A key with Alt or Meta, and a key in a composition, give none.
 *
 * ```ts
 * undoKeyOf(event) // 'undo' for Ctrl+Z
 * ```
 */
export const undoKeyOf = (event: RunKeyEvent): UndoKey | undefined => {
  if (!event.ctrlKey || event.altKey || event.metaKey || event.isComposing) {
    return undefined
  }
  const name = event.key.toLowerCase()
  if (name === 'z') {
    return event.shiftKey ? 'redo' : 'undo'
  }
  return name === 'y' && !event.shiftKey ? 'redo' : undefined
}

/**
 * True for a text box, a select, and a `contentEditable` element.
 */
export const takesText = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)

/**
 * Presses undo or redo for a key while the component is mounted. The listener is on `window` in the capture phase. In a
 * text box, a select, a `contentEditable` element, or an element in `[role="dialog"]` it does nothing and keeps the
 * default action. Else it prevents the default action and calls the handler, except for a repeated key (no call).
 *
 * ```ts
 * useUndoKeys((key) => press(key))
 * ```
 */
export const useUndoKeys = (onKey: (key: UndoKey) => void): void => {
  const latest = useRef(onKey)
  latest.current = onKey

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = undoKeyOf(event)
      if (key === undefined) {
        return
      }
      const target = event.composedPath()[0] ?? null
      if (takesText(target) || (target instanceof Element && target.closest('[role="dialog"]') !== null)) {
        return
      }
      event.preventDefault()
      if (event.repeat) {
        return
      }
      latest.current(key)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])
}
