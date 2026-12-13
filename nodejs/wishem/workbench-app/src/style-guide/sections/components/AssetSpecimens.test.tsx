import { describe, expect, it } from 'vitest'
import { useRender } from '../../../test/render.js'
import { AssetSpecimens } from './AssetSpecimens.js'

describe('the specimens of the name form of an asset', () => {
  const view = useRender()
  const specimen = (name: string) =>
    Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement

  it('shows the form open over the row, and outside the options of the listbox', () => {
    view.draw(<AssetSpecimens />)
    const open = specimen('Asset list, name form')
    const form = open.querySelector('[data-asset-name-form]')
    expect(form).not.toBeNull()
    expect(form?.querySelector('input')?.labels?.[0]?.textContent).toBe('Asset name')
    expect(open.querySelector('[role="listbox"]')?.contains(form)).toBe(false)
    // A text input inside an option is the axe violation nested-interactive.
    for (const option of open.querySelectorAll('[role="option"]')) {
      expect(option.querySelector('input, button, a, select, textarea')).toBeNull()
    }
  })

  it('shows the form while it sends, and after a refusal', () => {
    view.draw(<AssetSpecimens />)
    const sending = specimen('Asset name form, sending')
    expect(sending.querySelector('input')?.readOnly).toBe(true)
    expect(sending.querySelector('[data-spinner]')).not.toBeNull()
    const refused = specimen('Asset name form, refused')
    expect(refused.querySelector('input')?.value).toBe('Hero')
    expect(refused.querySelector('[role="alert"]')?.textContent).toBe(
      'The name is not saved. The workbench refused the name.',
    )
  })
})

describe('the specimens of Replace image', () => {
  const view = useRender()
  const specimen = (name: string) =>
    Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement
  const button = (name: string) =>
    Array.from(specimen(name).querySelectorAll<HTMLButtonElement>('button')).find(
      (candidate) => candidate.textContent === 'Replace image',
    )

  it('shows Replace image enabled', () => {
    view.draw(<AssetSpecimens />)
    expect(button('Asset header, Replace image')?.disabled).toBe(false)
    expect(button('Asset header, Replace image')?.getAttribute('aria-busy')).toBeNull()
  })

  it('shows Replace image while it uploads', () => {
    view.draw(<AssetSpecimens />)
    expect(button('Asset header, Replace image, loading')?.getAttribute('aria-busy')).toBe('true')
  })

  it('shows Replace image disabled', () => {
    view.draw(<AssetSpecimens />)
    expect(button('Asset header, Replace image, disabled')?.disabled).toBe(true)
  })

  it('shows the alert of a refusal', () => {
    view.draw(<AssetSpecimens />)
    expect(specimen('Asset header, Replace image, refused').querySelector('[role="alert"]')?.textContent).toBe(
      'The image is not replaced. The field accepts only image/png files.',
    )
  })
})

describe('the specimens of the row menu of an asset', () => {
  const view = useRender()
  const specimen = (name: string) =>
    Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement
  const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))

  it('holds the menu open with Replace image enabled, and then disabled', () => {
    view.draw(<AssetSpecimens />)
    expect(specimen('Asset list, row menu')).not.toBeUndefined()
    expect(specimen('Asset list, row menu, Replace image disabled')).not.toBeUndefined()
    const replace = menuItems().filter((item) => item.textContent.startsWith('Replace image'))
    expect(replace.map((item) => item.hasAttribute('data-disabled'))).toEqual([false, true])
    expect(document.querySelectorAll('[role="menu"][aria-label="Asset actions"]')).toHaveLength(2)
  })
})
