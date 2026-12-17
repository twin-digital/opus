import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ProductPanelSpecimens } from './ProductPanelSpecimens.js'
import { StructureSpecimens } from './StructureSpecimens.js'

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

  it('shows the list of the component types in each state', () => {
    view.draw(<ProductPanelSpecimens />)
    const none = specimen('Component type list, no type')
    expect(none.textContent).toContain('No component types yet.')
    expect(none.querySelector('[data-type-count]')?.textContent).toBe('0')
    expect(none.querySelector<HTMLButtonElement>('[data-new-type]')?.disabled).toBe(false)
    const rows = (name: string) =>
      Array.from(specimen(name).querySelectorAll('[data-type-row]')).map((row) => row.textContent)
    expect(rows('Component type list')).toEqual([
      'CoinScriptView0 entities',
      'Image2 entities and 1 asset',
      'SpriteView0 entities',
    ])
    const full = specimen('Component type list')
    expect(full.querySelector('[data-loose-files]')).toBeNull()
    expect(full.querySelector('[data-force="focus"]')?.textContent).toContain('Image')
    const loose = specimen('Component type list, no component type')
    expect(rows('Component type list, no component type')).toHaveLength(2)
    expect(Array.from(loose.querySelectorAll('[data-loose-files] li')).map((item) => item.textContent)).toEqual([
      'Broken.tsxView',
      'Orphan.tsScript',
    ])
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
