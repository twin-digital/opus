import { act } from 'react'

/**
 * Presses a pointer on an element as a person does.
 */
export const pressElement = (element: Element): void => {
  act(() => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
    }
  })
}
