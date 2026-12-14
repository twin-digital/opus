import { act } from 'react'
import { vi } from 'vitest'

/**
 * A press of an element, and the end of the promises that it starts.
 */
export const pressAndSettle = async (element: Element) => {
  await act(async () => {
    ;(element as HTMLElement).click()
    await Promise.resolve()
  })
}

export const keyDown = (element: Element, key: string) => {
  act(() => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

/**
 * Moves the focus to the body, also from a disabled control, which `blur()` does not do in jsdom.
 */
export const loseFocus = () => {
  const other = document.body.appendChild(document.createElement('button'))
  act(() => {
    other.focus()
    other.remove()
  })
}

export const typeInto = (input: HTMLInputElement, value: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

/**
 * A `run` whose outcome the test gives.
 */
export const heldRun = () => {
  const ends: ((problem?: string) => void)[] = []
  const run = vi.fn(
    () =>
      new Promise<string | undefined>((resolve) => {
        ends.push(resolve)
      }),
  )
  const end = async (problem?: string) => {
    await act(async () => {
      ends.shift()?.(problem)
      await Promise.resolve()
    })
  }
  return { run, end }
}
