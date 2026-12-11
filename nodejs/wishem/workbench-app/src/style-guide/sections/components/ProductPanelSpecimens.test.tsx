import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ProductPanelSpecimens } from './ProductPanelSpecimens.js'

describe('the specimens of the section Component types', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    return all.find((section) => section.getAttribute('aria-label') === name) as HTMLElement
  }

  it('shows the section in each state', async () => {
    view.draw(<ProductPanelSpecimens />)
    await vi.waitFor(
      () => {
        expect(specimen('Component types, creating').querySelector('button[aria-busy="true"]')).not.toBeNull()
      },
      { timeout: 5000, interval: 50 },
    )
    const plain = specimen('Component types')
    expect(plain.querySelector<HTMLButtonElement>('[data-new-type]')?.disabled).toBe(false)
    expect(plain.querySelector('form')).toBeNull()
    expect(specimen('Component types, new type form').querySelector('form label')?.textContent).toBe('Label')
    expect(specimen('Component types, label error').textContent).toContain('A component type has the label Color.')
    expect(specimen('Component types, creating').querySelector('input')?.value).toBe('Player')
    expect(specimen('Component types, disabled').querySelector<HTMLButtonElement>('[data-new-type]')?.disabled).toBe(
      true,
    )
  })
})
