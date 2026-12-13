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
