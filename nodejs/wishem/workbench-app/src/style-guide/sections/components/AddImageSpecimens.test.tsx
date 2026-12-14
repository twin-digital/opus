// The waits: the open menu, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { AddImageSpecimens } from './AddImageSpecimens.js'

describe('AddImageSpecimens', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll<HTMLElement>(selector))
  const values = (name: string) => all(name, 'input').map((input) => (input as HTMLInputElement).value)
  const disabled = (name: string) =>
    all(name, 'input, button').map((control) => (control as HTMLButtonElement).disabled)

  it('shows the menu closed, open, and disabled', async () => {
    view.draw(<AddImageSpecimens />)
    await vi.waitFor(
      () => {
        expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(2)
      },
      { timeout: 2000 },
    )
    expect(disabled('Add image menu')).toEqual([false])
    expect(disabled('Add image menu, disabled')).toEqual([true])
    expect(all('Add image menu, open', 'button')[0]?.getAttribute('aria-expanded')).toBe('true')
  })

  it('shows each state of the dialog, inline', () => {
    view.draw(<AddImageSpecimens />)
    expect(view.container.querySelectorAll('dialog[open]')).toHaveLength(5)
    expect(values('New image dialog, empty')).toEqual(['', '', ''])
    expect(values('New image dialog, with values')).toEqual(['block', '16', '16'])
    expect(specimen('New image dialog, size not valid').textContent).toContain('From 1 to 1024')
    expect(disabled('New image dialog, creating')).toEqual([true, true, true, true, true])
    expect(all('New image dialog, failed', '[role="alert"]')[0]?.textContent).toContain('Not saved.')
  })
})
