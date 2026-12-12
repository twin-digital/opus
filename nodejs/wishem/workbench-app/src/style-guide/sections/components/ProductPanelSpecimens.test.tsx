import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ProductPanelSpecimens } from './ProductPanelSpecimens.js'
import { StructureSpecimens } from './StructureSpecimens.js'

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

describe('the specimens of the removal of an asset', () => {
  const view = useRender()
  const specimen = (name: string) =>
    Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement

  it('shows Remove asset enabled, loading, and disabled', async () => {
    view.draw(<ProductPanelSpecimens />)
    await vi.waitFor(() => {
      expect(specimen('Inspector, asset, Remove asset')).toBeDefined()
    })
    const button = (name: string) => specimen(name).querySelector<HTMLButtonElement>('[data-remove-asset]')
    expect(button('Inspector, asset, Remove asset')?.disabled).toBe(false)
    expect(button('Inspector, asset, Remove asset, loading')?.getAttribute('aria-busy')).toBe('true')
    expect(button('Inspector, asset, Remove asset, disabled')?.disabled).toBe(true)
  })

  it('shows the check of an asset in each state', () => {
    view.draw(<StructureSpecimens />)
    const text = (name: string) => specimen(`Remove check, asset, ${name}`).textContent
    expect(text('no use')).not.toContain('It clears')
    expect(text('two uses')).toContain('It clears 2 uses.')
    expect(text('two uses')).toContain('sprite of Player')
    expect(text('a field that it breaks')).toContain('These fields name a component that the removal removes.')
    expect(specimen('Remove check, asset, removing').querySelector('button[aria-busy="true"]')?.textContent).toContain(
      'Remove',
    )
    expect(text('refused')).toContain('The asset is not removed.')
  })
})
