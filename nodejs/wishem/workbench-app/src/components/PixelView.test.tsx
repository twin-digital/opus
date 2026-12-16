// The waits: none.
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { PixelView, type PixelViewProps } from './PixelView.js'

const HASH_1 = `sha256-${'1'.repeat(64)}`
const HASH_2 = `sha256-${'2'.repeat(64)}`
const urlOf = (hash: string) => `/bytes/${hash}`
const entry = (width?: number, height?: number) => ({ mediaType: 'image/png', size: 70, width, height })
const LIMIT_TEXT = 'The pixel view shows images up to 64 × 64 px.'
const EVERY_8 = ['0', '4', '8', '12', '16', '20', '24', '28', '32', '36', '40', '44', '47']

describe('PixelView', () => {
  const view = useRender()
  const draw = (props: Partial<PixelViewProps> = {}) => {
    view.draw(<PixelView hash={HASH_1} bytesUrl={urlOf} entry={entry(2, 2)} areaWidth={400} {...props} />)
  }
  const find = (selector: string) => view.container.querySelector<HTMLElement>(selector)
  const all = (selector: string) => Array.from(view.container.querySelectorAll<HTMLElement>(selector))
  const texts = (selector: string) => all(selector).map((element) => element.textContent)
  const img = () => view.container.querySelector('img')
  const root = () => find('[data-pixel-view]') as HTMLElement
  const grid = () => find('[data-pixel-zoom]')
  const fire = (type: 'load' | 'error') => {
    act(() => {
      img()?.dispatchEvent(new Event(type))
    })
  }

  it('shows the label and the size text as mono labels in fg-muted', () => {
    draw({ entry: entry(48, 48) })
    const labels = all('[data-pixel-label] > *')
    expect(labels.map((label) => label.textContent)).toEqual(['Pixel view', '48 × 48 px'])
    const row = find('[data-pixel-label]')
    expect(row?.classList.contains('font-mono')).toBe(true)
    expect(row?.classList.contains('text-label')).toBe(true)
    expect(row?.classList.contains('text-fg-muted')).toBe(true)
  })

  it('has no description list', () => {
    draw()
    expect(all('dl, dt, dd')).toEqual([])
  })

  it('draws a 2 by 2 image at zoom 32 with one line in each direction', () => {
    draw()
    expect(grid()?.getAttribute('data-pixel-zoom')).toBe('32')
    expect(img()?.getAttribute('src')).toBe(urlOf(HASH_1))
    expect(img()?.style.width).toBe('64px')
    expect(img()?.style.height).toBe('64px')
    expect(texts('[data-pixel-col]')).toEqual(['0', '1'])
    expect(texts('[data-pixel-row]')).toEqual(['0', '1'])
    expect(all('[data-pixel-line="col"]')).toHaveLength(1)
    expect(all('[data-pixel-line="row"]')).toHaveLength(1)
  })

  it('draws 2 lines between the 3 columns of a 3 by 1 image and no line between rows', () => {
    draw({ entry: entry(3, 1) })
    expect(grid()?.getAttribute('data-pixel-zoom')).toBe('32')
    expect(texts('[data-pixel-col]')).toEqual(['0', '1', '2'])
    expect(texts('[data-pixel-row]')).toEqual(['0'])
    expect(all('[data-pixel-line="col"]')).toHaveLength(2)
    expect(all('[data-pixel-line="row"]')).toHaveLength(0)
  })

  it('numbers each fourth column and row of a 48 by 48 image at zoom 8', () => {
    draw({ entry: entry(48, 48) })
    expect(grid()?.getAttribute('data-pixel-zoom')).toBe('8')
    expect(img()?.style.width).toBe('384px')
    expect(img()?.style.height).toBe('384px')
    expect(texts('[data-pixel-col]')).toEqual(EVERY_8)
    expect(texts('[data-pixel-row]')).toEqual(EVERY_8)
    expect(all('[data-pixel-col]').map((number) => number.dataset.pixelCol)).toEqual(EVERY_8)
    expect(all('[data-pixel-row]').map((number) => number.dataset.pixelRow)).toEqual(EVERY_8)
    expect(all('[data-pixel-line="col"]')).toHaveLength(47)
    expect(all('[data-pixel-line="row"]')).toHaveLength(47)
  })

  it('centers each number on its column or row, after the border of 1 pixel', () => {
    draw({ entry: entry(8, 8) })
    const column = find('[data-pixel-col="5"]')
    expect(column?.style.left).toBe('177px')
    expect(column?.classList.contains('-translate-x-1/2')).toBe(true)
    const row = find('[data-pixel-row="7"]')
    expect(row?.style.top).toBe('241px')
    expect(row?.classList.contains('-translate-y-1/2')).toBe(true)
  })

  it('draws each line at a boundary of two pixels in control-border', () => {
    draw({ entry: entry(3, 2) })
    const columns = all('[data-pixel-line="col"]')
    expect(columns.map((line) => line.getAttribute('x1'))).toEqual(['32.5', '64.5'])
    expect(columns.map((line) => line.getAttribute('x2'))).toEqual(['32.5', '64.5'])
    expect(find('[data-pixel-line="row"]')?.getAttribute('y1')).toBe('32.5')
    expect(find('svg')?.classList.contains('stroke-control-border')).toBe(true)
  })

  it('draws the grid on ground with a border in line and no smoothing', () => {
    draw()
    expect(grid()?.classList.contains('bg-ground')).toBe(true)
    expect(grid()?.classList.contains('border')).toBe(true)
    expect(grid()?.classList.contains('border-line')).toBe(true)
    expect(img()?.classList.contains('[image-rendering:pixelated]')).toBe(true)
    expect(img()?.classList.contains('max-w-none')).toBe(true)
  })

  it('hides the image, the lines, and the numbers from a screen reader, and starts no drag', () => {
    draw()
    expect(img()?.getAttribute('alt')).toBe('')
    expect(img()?.draggable).toBe(false)
    expect(find('svg')?.getAttribute('aria-hidden')).toBe('true')
    for (const number of all('[data-pixel-col], [data-pixel-row]')) {
      expect(number.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(find('[data-pixel-label]')?.closest('[aria-hidden="true"]')).toBeNull()
  })

  it('shows the image after the load, and the grid box at its size before', () => {
    draw()
    expect(img()?.classList.contains('invisible')).toBe(true)
    expect(grid()?.style.width).toBe('64px')
    expect(grid()?.style.height).toBe('64px')
    fire('load')
    expect(img()?.classList.contains('invisible')).toBe(false)
  })

  it('ignores the events of the image when it is held', () => {
    draw({ initial: 'held' })
    fire('load')
    expect(img()?.classList.contains('invisible')).toBe(true)
    fire('error')
    expect(img()?.classList.contains('invisible')).toBe(true)
  })

  it('shows no image with no hash, and asks for no bytes', () => {
    const bytesUrl = vi.fn(urlOf)
    draw({ hash: undefined, entry: undefined, bytesUrl })
    expect(texts('[data-pixel-label] > *')).toEqual(['Pixel view'])
    expect(root().textContent).toBe('Pixel viewno image')
    expect(img()).toBeNull()
    expect(grid()).toBeNull()
    expect(bytesUrl).not.toHaveBeenCalled()
  })

  it.each([
    ['no entry', undefined],
    ['an entry with no width', entry(undefined, undefined)],
  ])('shows size unknown with %s, and asks for no bytes', (_name, unknown) => {
    const bytesUrl = vi.fn(urlOf)
    draw({ entry: unknown, bytesUrl })
    expect(root().textContent).toBe('Pixel viewsize unknown')
    expect(img()).toBeNull()
    expect(grid()).toBeNull()
    expect(bytesUrl).not.toHaveBeenCalled()
  })

  it.each([
    [128, 64],
    [65, 1],
    [1, 65],
  ])('shows the size and the limit for an image of %i by %i pixels, and asks for no bytes', (width, height) => {
    const bytesUrl = vi.fn(urlOf)
    draw({ entry: entry(width, height), bytesUrl })
    expect(root().textContent).toBe(`Pixel view${width} × ${height} px${LIMIT_TEXT}`)
    expect(img()).toBeNull()
    expect(grid()).toBeNull()
    expect(bytesUrl).not.toHaveBeenCalled()
  })

  it('draws a grid for an image of 64 by 64 pixels', () => {
    draw({ entry: entry(64, 64) })
    expect(grid()).not.toBeNull()
    expect(root().textContent).not.toContain(LIMIT_TEXT)
  })

  it('shows not shown with the size and no img after the load fails', () => {
    draw()
    fire('error')
    expect(root().textContent).toBe('Pixel view2 × 2 pxnot shown')
    expect(img()).toBeNull()
    expect(grid()).toBeNull()
  })

  it('shows not shown with initial not-shown', () => {
    draw({ initial: 'not-shown' })
    expect(root().textContent).toContain('not shown')
    expect(img()).toBeNull()
  })

  it('shows not shown when bytesUrl throws', () => {
    draw({
      bytesUrl: () => {
        throw new Error('no address')
      },
    })
    expect(root().textContent).toContain('not shown')
    expect(img()).toBeNull()
  })

  it('loads a failed image again for a new link', () => {
    draw()
    fire('error')
    draw({ bytesUrl: (hash) => `/other/${hash}` })
    expect(img()?.getAttribute('src')).toBe(`/other/${HASH_1}`)
    expect(img()?.classList.contains('invisible')).toBe(true)
  })

  it('changes the grid in the same root element for a new hash and entry', () => {
    draw()
    const first = root()
    const firstImage = img()
    fire('load')
    draw({ hash: HASH_2, entry: entry(3, 1) })
    expect(root()).toBe(first)
    expect(img()).not.toBe(firstImage)
    expect(img()?.getAttribute('src')).toBe(urlOf(HASH_2))
    expect(img()?.classList.contains('invisible')).toBe(true)
    expect(texts('[data-pixel-label] > *')).toEqual(['Pixel view', '3 × 1 px'])
    expect(texts('[data-pixel-col]')).toEqual(['0', '1', '2'])
    expect(texts('[data-pixel-row]')).toEqual(['0'])
  })

  it('makes the grid area a region that a keyboard can scroll when the grid does not fit', () => {
    draw({ entry: entry(64, 8), areaWidth: 200 })
    expect(grid()?.getAttribute('data-pixel-zoom')).toBe('4')
    expect(grid()?.style.width).toBe('256px')
    const region = find('[role="region"]')
    expect(region?.getAttribute('aria-label')).toBe('Pixel view')
    expect(region?.getAttribute('tabindex')).toBe('0')
    expect(region?.classList.contains('overflow-x-auto')).toBe(true)
    expect(region?.contains(grid())).toBe(true)
  })

  it('has no region and no tab stop when the grid fits', () => {
    draw({ entry: entry(50, 8), areaWidth: 200 })
    expect(find('[role="region"]')).toBeNull()
    expect(find('[tabindex]')).toBeNull()
  })

  describe('with no areaWidth', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    it('measures the grid area less the room of the border and of the outer numbers, and follows its size', () => {
      let width = 398
      let resize: () => void = () => undefined
      const disconnect = vi.fn()
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width)
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resize = callback
          }
          observe = vi.fn()
          disconnect = disconnect
        },
      )
      draw({ entry: entry(48, 48), areaWidth: undefined })
      expect(grid()?.getAttribute('data-pixel-zoom')).toBe('8')
      width = 397
      act(() => {
        resize()
      })
      expect(grid()?.getAttribute('data-pixel-zoom')).toBe('7')
      draw({ hash: undefined, entry: undefined, areaWidth: undefined })
      expect(disconnect).toHaveBeenCalled()
    })
  })
})
