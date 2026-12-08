import { act } from 'react'
import { pressElement } from './press.js'

/**
 * The button with this text or accessible name.
 */
export const buttonOf = (container: Element, name: string): HTMLButtonElement | undefined =>
  Array.from(container.querySelectorAll('button')).find(
    (button) =>
      button.getAttribute('aria-label') === name || (!button.hasAttribute('aria-label') && button.textContent === name),
  )

/**
 * The input that the label with this text names.
 */
export const inputOf = (container: Element, label: string): HTMLInputElement | undefined => {
  const id = Array.from(container.querySelectorAll('label')).find(
    (candidate) => candidate.textContent === label,
  )?.htmlFor
  return id === undefined ? undefined : (container.querySelector(`input[id="${id}"]`) ?? undefined)
}

/**
 * Types a text into an input as a person does.
 */
export const typeInto = (element: HTMLInputElement, value: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export const press = (container: Element, name: string): void => {
  const button = buttonOf(container, name)
  if (button === undefined) {
    throw new Error(`No button "${name}"`)
  }
  pressElement(button)
}

export const pressKey = (element: Element, key: string): void => {
  act(() => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

/**
 * Lets the pending requests and effects finish.
 */
export const flush = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0))
  })

/**
 * Each attribute value and each text of the page below a root, as one text.
 */
export const pageDump = (root: Element): string => {
  const parts: string[] = [root.textContent]
  for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
    for (const attribute of Array.from(element.attributes)) {
      parts.push(attribute.value)
    }
    if (element instanceof HTMLInputElement) {
      parts.push(element.value)
    }
  }
  return parts.join('\n')
}
