// The waits: none.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { AssetSpecimens } from './AssetSpecimens.js'

const EVERY_8 = ['0', '4', '8', '12', '16', '20', '24', '28', '32', '36', '40', '44', '47']

describe('the specimens of the pixel view', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    return all.find((section) => section.getAttribute('aria-label') === name)
  }
  const pixelView = (name: string) => specimen(name)?.querySelector<HTMLElement>('[data-pixel-view]')
  const numbers = (name: string, side: 'col' | 'row') =>
    Array.from(pixelView(name)?.querySelectorAll(`[data-pixel-${side}]`) ?? []).map((number) => number.textContent)

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(398)
    view.draw(<AssetSpecimens />)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['Pixel view', '48 × 48 px', EVERY_8],
    ['Pixel view, two pixels', '2 × 2 px', ['0', '1']],
    ['Pixel view, narrow', '48 × 48 px', EVERY_8],
  ])('%s shows its size and its numbers', (name, size, labels) => {
    expect(pixelView(name)?.textContent).toContain(size)
    expect(numbers(name, 'col')).toEqual(labels)
    expect(numbers(name, 'row')).toEqual(labels)
  })

  it.each([
    ['Pixel view, large image', 'Pixel view128 × 64 pxThe pixel view shows images up to 64 × 64 px.'],
    ['Pixel view, no image', 'Pixel viewno image'],
    ['Pixel view, not shown', 'Pixel view48 × 48 pxnot shown'],
    ['Pixel view, size unknown', 'Pixel viewsize unknown'],
  ])('%s shows its text and no image', (name, text) => {
    expect(pixelView(name)?.textContent).toBe(text)
    expect(pixelView(name)?.querySelector('img')).toBeNull()
  })

  it('has images of data URLs only', () => {
    const sources = Array.from(view.container.querySelectorAll('[data-pixel-view] img')).map((image) =>
      image.getAttribute('src'),
    )
    expect(sources).toHaveLength(4)
    for (const source of sources) {
      expect(source).toMatch(/^data:image\/png;base64,/)
    }
  })

  it('draws the narrow specimen in a column of at most 358 pixels', () => {
    const column = specimen('Pixel view, narrow')?.querySelector('[data-testid="pixel-view-narrow"]')
    expect(column?.classList.contains('w-full')).toBe(true)
    expect(column?.classList.contains('max-w-[358px]')).toBe(true)
    expect(column?.querySelector('[data-pixel-view]')).not.toBeNull()
  })
})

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
