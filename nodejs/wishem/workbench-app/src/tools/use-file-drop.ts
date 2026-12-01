import { useEffect, useRef, useState } from 'react'

const hasFiles = (event: Event): event is DragEvent & { dataTransfer: DataTransfer } => {
  const transfer = (event as DragEvent).dataTransfer
  return transfer !== null && Array.from(transfer.types).includes('Files')
}

/**
 * Takes dropped files on the whole window while `enabled`. Gives `true` while a drag of files is over the window.
 *
 * It acts only for a drag that carries `Files`, that no other listener prevented, and that no `dragstart` of the page
 * began. It prevents the default of `dragenter`, `dragover`, and `drop`, also with no `onFiles`, so that the browser
 * does not open the file. Each `drop` hides the overlay, also when a view handles it.
 * The `pointermove` ends the flag of a drag whose source the page removed.
 */
export const useFileDrop = (onFiles: ((files: File[]) => void) | undefined, enabled = true): boolean => {
  const [dragging, setDragging] = useState(false)
  const handler = useRef(onFiles)

  useEffect(() => {
    handler.current = onFiles
  })

  useEffect(() => {
    if (!enabled) {
      return
    }
    let internal = false
    const accepts = (event: Event) => !event.defaultPrevented && !internal && hasFiles(event)
    const enter = (event: DragEvent) => {
      if (!accepts(event)) {
        return
      }
      event.preventDefault()
      setDragging(true)
    }
    const over = (event: DragEvent) => {
      if (!accepts(event)) {
        return
      }
      event.preventDefault()
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy'
      }
      setDragging(true)
    }
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) {
        setDragging(false)
      }
    }
    const drop = (event: DragEvent) => {
      const act = accepts(event)
      internal = false
      if (!act) {
        return
      }
      event.preventDefault()
      // The list of the event is live: the copy goes to the handler.
      handler.current?.(Array.from(event.dataTransfer?.files ?? []))
    }
    // A capture listener hides the overlay also when a view stops the event.
    const hide = () => {
      setDragging(false)
    }
    const begin = () => {
      internal = true
    }
    const finish = () => {
      internal = false
      setDragging(false)
    }
    const move = () => {
      internal = false
    }
    const blur = () => {
      setDragging(false)
    }
    const listeners = [
      ['dragstart', begin],
      ['dragend', finish],
      ['pointermove', move],
      ['dragenter', enter],
      ['dragover', over],
      ['dragleave', leave],
      ['drop', drop],
      ['blur', blur],
    ] as const
    for (const [type, listener] of listeners) {
      window.addEventListener(type, listener as EventListener)
    }
    window.addEventListener('drop', hide, true)
    return () => {
      window.removeEventListener('drop', hide, true)
      for (const [type, listener] of listeners) {
        window.removeEventListener(type, listener as EventListener)
      }
      setDragging(false)
    }
  }, [enabled])

  return dragging
}
