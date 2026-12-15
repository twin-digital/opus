import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ProductPanelSpecimens } from './ProductPanelSpecimens.js'

describe('ProductPanelSpecimens', () => {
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

  it('shows the field row of a list of components in each state', () => {
    view.draw(<ProductPanelSpecimens />)
    const lines = (name: string) => Array.from(specimen(name).querySelectorAll('ol li')).map((line) => line.textContent)
    const toggle = (name: string) => specimen(name).querySelector('button[aria-expanded]')
    expect(lines('Field row, component list')).toHaveLength(3)
    expect(lines('Field row, component list')).not.toContain('Not found')
    expect(specimen('Field row, component list, empty').textContent).toContain('No components.')
    expect(lines('Field row, component list, not found')).toHaveLength(3)
    expect(lines('Field row, component list, not found').filter((line) => line === 'Not found')).toHaveLength(1)
    expect(lines('Field row, component list, twelve items')).toHaveLength(8)
    expect(toggle('Field row, component list, twelve items')?.textContent).toBe('Show all 12')
    expect(lines('Field row, component list, twelve items, all shown')).toHaveLength(12)
    expect(toggle('Field row, component list, twelve items, all shown')?.textContent).toBe('Show the first 8')
    const narrow = specimen('Field row, component list, narrow')
    expect(narrow.querySelector('[data-testid="component-list-narrow"]')?.className).toContain('w-[390px]')
    expect(lines('Field row, component list, narrow')).toContain('Not found')
  })
})
