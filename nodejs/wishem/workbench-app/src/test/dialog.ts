import { vi } from 'vitest'

/**
 * jsdom has no `showModal`. The stub opens the dialog and records the call.
 */
export const stubShowModal = () => {
  const showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })
  return showModal
}
