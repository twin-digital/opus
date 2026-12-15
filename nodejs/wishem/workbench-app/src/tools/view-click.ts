export interface ViewClick {
  /**
   * True only while the page dispatches a click that the check accepts, with its target inside the element.
   */
  isActive: () => boolean
  dispose: () => void
}

/**
 * Keeps the last trusted click inside the element of a view.
 */
export const viewClick = (element: HTMLElement, trusted = (event: Event) => event.isTrusted): ViewClick => {
  let last: Event | undefined
  const listener = (event: Event) => {
    if (trusted(event)) {
      last = event
    }
  }
  element.addEventListener('click', listener, true)
  return {
    isActive: () => last !== undefined && last.eventPhase !== Event.NONE,
    dispose: () => {
      element.removeEventListener('click', listener, true)
    },
  }
}
