import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AssetItem } from './assets.js'
import { AssetList, type AssetListProps } from './AssetList.js'

const HASH = `sha256-${'1'.repeat(64)}`
const urlOf = (hash: string) => `/bytes/${hash}`
const first: AssetItem = {
  id: 'a_5f0e1d2c-aaaa',
  label: 'Image',
  shortId: 'a_5f0e1d2c',
  enabled: true,
  uses: 1,
  hash: HASH,
}
const second: AssetItem = {
  id: 'a_77aa12bc-bbbb',
  label: 'Image, Sound',
  shortId: 'a_77aa12bc',
  enabled: false,
  uses: 0,
}
const items = [first, second]

describe('AssetList', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const draw = (props: Partial<AssetListProps> = {}) => {
    act(() => {
      root.render(<AssetList items={items} bytesUrl={urlOf} {...props} />)
    })
  }
  const entries = () => Array.from(container.querySelectorAll('li'))

  it('shows the label Assets and the count as mono labels in fg-muted', () => {
    draw()
    const labels = Array.from(container.querySelectorAll('[data-assets-header] > span'))
    expect(labels.map((label) => label.textContent)).toEqual(['Assets', '2'])
    for (const label of labels) {
      expect(label.classList.contains('font-mono')).toBe(true)
      expect(label.classList.contains('text-fg-muted')).toBe(true)
    }
  })

  it('shows one item for each asset, with the label, the short ID, and the uses', () => {
    draw()
    expect(entries().map((item) => item.textContent)).toEqual([
      'Imagea_5f0e1d2c1 use',
      'no imageImage, SoundDisableda_77aa12bc0 uses',
    ])
  })

  it('uses the singular for 1 and the plural for 0 and 2', () => {
    draw({ items: [first, { ...second, uses: 2 }, { ...second, id: 'a_3', uses: 0 }] })
    const uses = Array.from(container.querySelectorAll('[data-asset-uses]')).map((node) => node.textContent)
    expect(uses).toEqual(['1 use', '2 uses', '0 uses'])
  })

  it('shows the badge Disabled for a disabled asset only', () => {
    draw()
    const badges = Array.from(container.querySelectorAll('li span.rounded-full'))
    expect(badges.map((badge) => badge.textContent)).toEqual(['Disabled'])
    expect(entries()[1]?.contains(badges[0] ?? null)).toBe(true)
  })

  it('shows the label in fg and the short ID and the uses in fg-muted mono', () => {
    draw()
    const item = container.querySelector('li')
    expect(item?.querySelector('[data-asset-label]')?.classList.contains('text-fg')).toBe(true)
    for (const mark of ['[data-asset-id]', '[data-asset-uses]']) {
      const node = item?.querySelector(mark)
      expect(node?.classList.contains('font-mono')).toBe(true)
      expect(node?.classList.contains('text-fg-muted')).toBe(true)
    }
  })

  it('draws the thumbnail with the hash of the item, and no image for an item with no hash', () => {
    draw()
    const images = Array.from(container.querySelectorAll('img'))
    expect(images.map((image) => image.getAttribute('src'))).toEqual([urlOf(HASH)])
    expect(entries()[1]?.textContent).toContain('no image')
  })

  it('is a ul, and an item holds no focusable element', () => {
    draw()
    expect(container.querySelector('ul')).not.toBeNull()
    for (const item of entries()) {
      expect(item.querySelectorAll('button, a, input, select, textarea, [tabindex]')).toHaveLength(0)
      expect(item.hasAttribute('tabindex')).toBe(false)
    }
  })

  it('wraps a long label', () => {
    draw({ items: [{ ...first, label: 'a'.repeat(80) }] })
    expect(container.querySelector('[data-asset-label]')?.classList.contains('break-words')).toBe(true)
    expect(container.querySelector('li')?.classList.contains('min-w-0')).toBe(true)
  })

  it('shows the zero state with no asset', () => {
    draw({ items: [] })
    expect(container.textContent).toBe('AssetsNo assets yet.')
    expect(container.querySelector('ul')).toBeNull()
  })

  describe('a long list', () => {
    const numbered = (count: number): AssetItem[] =>
      Array.from({ length: count }, (_, index) => ({
        id: `a_${index + 1}`,
        label: 'Image',
        shortId: `a_${index + 1}`,
        enabled: true,
        uses: 0,
      }))
    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `a_${from + i}`)
    const shownIds = () => Array.from(container.querySelectorAll('[data-asset-id]')).map((node) => node.textContent)
    const header = () => container.querySelector('[data-assets-header]')?.textContent
    const toggle = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    const description = () => {
      const id = container.querySelector('ul')?.getAttribute('aria-describedby')
      return id ? document.getElementById(id)?.textContent : undefined
    }
    const activate = () => {
      act(() => {
        toggle()?.focus()
        // jsdom does not turn Enter into a click, as a native button does.
        toggle()?.click()
      })
    }
    const importButton = (disabled = false) => (
      <>
        <button type='button' disabled>
          Off
        </button>
        <button type='button' disabled={disabled} data-import>
          Import images
        </button>
      </>
    )

    it.each([0, 8])('shows each item and no line with %i items', (count) => {
      draw({ items: numbered(count) })
      expect(shownIds()).toEqual(count === 0 ? [] : range(1, count))
      expect(container.querySelector('button')).toBeNull()
      expect(container.textContent).not.toContain(' shown')
      expect(container.querySelector('[aria-describedby]')).toBeNull()
      const above = container.querySelector('ul')?.previousElementSibling
      expect(above?.hasAttribute('data-assets-header') ?? count === 0).toBe(true)
    })

    it.each([
      [9, 2],
      [20, 13],
    ])('shows the last 8 of %i items, in order, with the number of all items in the header', (count, from) => {
      draw({ items: numbered(count) })
      expect(shownIds()).toEqual(range(from, count))
      expect(header()).toBe(`Assets${count}`)
      expect(container.textContent).toContain(`8 of ${count} shown`)
      expect(toggle()?.textContent).toBe(`Show all ${count}`)
    })

    it('puts the line below the controls and above the list', () => {
      draw({ items: numbered(20), controls: importButton() })
      const control = container.querySelector('[data-import]') as Node
      const list = container.querySelector('ul') as Node
      expect(control.compareDocumentPosition(toggle() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect((toggle() as Node).compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('names the button, and joins it and the count text to the list', () => {
      draw({ items: numbered(20) })
      const list = container.querySelector('ul')
      expect(toggle()?.getAttribute('aria-label')).toBe('Show all 20 assets')
      expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
      expect(list?.id).toBeTruthy()
      expect(toggle()?.getAttribute('aria-controls')).toBe(list?.id)
      expect(description()).toBe('8 of 20 shown')

      activate()
      expect(toggle()?.getAttribute('aria-label')).toBe('Show the last 8 assets')
      expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
      expect(description()).toBe('20 of 20 shown')
      expect(shownIds()).toEqual(range(1, 20))

      activate()
      expect(shownIds()).toEqual(range(13, 20))
      expect(description()).toBe('8 of 20 shown')
    })

    it('starts with each item shown with initialShowAll', () => {
      draw({ items: numbered(10), initialShowAll: true })
      expect(shownIds()).toEqual(range(1, 10))
      expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
      expect(description()).toBe('10 of 10 shown')
    })

    it('applies initialShowAll at the first draw only', () => {
      draw({ items: numbered(10), initialShowAll: true })
      activate()
      draw({ items: numbered(10), initialShowAll: true })
      expect(shownIds()).toEqual(range(3, 10))
    })

    it.each([21, 9])('keeps all items shown and the focus when a long list changes to %i items', (count) => {
      draw({ items: numbered(20), controls: importButton() })
      activate()
      draw({ items: numbered(count), controls: importButton() })
      expect(shownIds()).toEqual(range(1, count))
      expect(description()).toBe(`${count} of ${count} shown`)
      expect(document.activeElement).toBe(toggle())
    })

    it.each([8, 3, 0])('shows the last 8 again after the list falls to %i items', (count) => {
      draw({ items: numbered(20) })
      activate()
      draw({ items: numbered(count) })
      draw({ items: numbered(20) })
      expect(shownIds()).toEqual(range(13, 20))
      expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
    })

    it('keeps the focus on the button after an activation', () => {
      draw({ items: numbered(20) })
      activate()
      expect(toggle()?.textContent).toBe('Show the last 8')
      expect(document.activeElement).toBe(toggle())
    })

    it.each([8, 3, 0])('moves the focus to the first enabled button of the controls at %i items', (count) => {
      draw({ items: numbered(20), controls: importButton() })
      activate()
      draw({ items: numbered(count), controls: importButton() })
      const buttons = Array.from(container.querySelectorAll('button')).map((node) => node.textContent)
      expect(buttons).toEqual(['Off', 'Import images'])
      expect(document.activeElement).toBe(container.querySelector('[data-import]'))
    })

    it('moves the focus one time only', () => {
      draw({ items: numbered(20), controls: importButton() })
      activate()
      draw({ items: numbered(3), controls: importButton() })
      const target = container.querySelector<HTMLElement>('[data-import]')
      expect(document.activeElement).toBe(target)
      act(() => {
        target?.blur()
      })
      draw({ items: numbered(3), controls: importButton() })
      expect(document.activeElement).toBe(document.body)
    })

    it.each([
      ['no controls', undefined],
      ['disabled buttons only', importButton(true)],
    ])('moves the focus to the list with %s', (_, controls) => {
      draw({ items: numbered(20), controls })
      activate()
      draw({ items: numbered(3), controls })
      const target = container.firstElementChild
      expect(document.activeElement).toBe(target)
      expect(target?.getAttribute('tabindex')).toBe('-1')
      expect(target?.classList.contains('outline-none')).toBe(true)
    })

    it('moves no focus when the button goes away without it', () => {
      draw({ items: numbered(20), controls: importButton() })
      draw({ items: numbered(3), controls: importButton() })
      expect(document.activeElement).toBe(document.body)
    })
  })
})
