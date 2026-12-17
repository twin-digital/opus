import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssetItem } from './assets.js'
import { AssetList, type AssetListProps } from './AssetList.js'
import type { ChangeOutcome } from './FieldRow.js'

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
  const options = () => Array.from(container.querySelectorAll<HTMLElement>('[role="option"]'))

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

  it('is a listbox named Assets, and an item holds no focusable element', () => {
    draw()
    const list = container.querySelector('ul')
    expect(list?.getAttribute('role')).toBe('listbox')
    expect(list?.getAttribute('aria-label')).toBe('Assets')
    expect(options()).toHaveLength(2)
    for (const item of entries()) {
      expect(item.getAttribute('role')).toBe('option')
      expect(item.querySelectorAll('button, a, input, select, textarea, [tabindex]')).toHaveLength(0)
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

  describe('the cost of all images', () => {
    it.each([
      ['items', items],
      ['no item', []],
    ])('shows the total with %s', (_, list) => {
      draw({ items: list, cost: 1.92 })
      expect(container.textContent).toContain('Cost of all images: $1.92')
    })

    it.each([0, undefined])('shows no line with the total %s', (cost) => {
      draw({ cost })
      expect(container.textContent).not.toContain('Cost of all images')
    })
  })

  describe('selection and keys', () => {
    const third: AssetItem = { ...first, id: 'a_3c9d-cccc', shortId: 'a_3c9d', label: 'Third' }
    const three = [first, second, third]
    const tabIndexes = () => options().map((option) => option.tabIndex)
    const press = (key: string, target: Element | null = document.activeElement) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      act(() => {
        target?.dispatchEvent(event)
      })
      return event
    }
    const focusOption = (index: number) => {
      act(() => {
        options()[index]?.focus()
      })
    }

    it('marks only the selected option with aria-selected, and gives it the accent look', () => {
      draw({ items: three, selected: second.id })
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
      expect(options().map((option) => option.getAttribute('data-asset-option'))).toEqual(three.map((i) => i.id))
      const labels = options().map((option) => option.querySelector('[data-asset-label]')?.className ?? '')
      expect(labels.map((l) => l.includes('text-accent-text'))).toEqual([false, true, false])
      expect(labels[0]).toContain('text-fg')
      expect(options().map((option) => option.classList.contains('border-accent'))).toEqual([false, true, false])
      expect(options()[0]?.classList.contains('border-transparent')).toBe(true)
      expect(options()[0]?.classList.contains('hover:bg-ground')).toBe(true)
    })

    it('has no selected option with no selected prop, and with an ID that is not shown', () => {
      draw({ items: three })
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false'])
      draw({ items: three, selected: 'a_unknown' })
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false'])
    })

    it('has one tab stop: the first option, with nothing selected and no focus', () => {
      draw({ items: three })
      expect(tabIndexes()).toEqual([0, -1, -1])
    })

    it('has the selected option as the tab stop', () => {
      draw({ items: three, selected: third.id })
      expect(tabIndexes()).toEqual([-1, -1, 0])
    })

    it('has the option that last had the focus as the tab stop when the selected option is not shown', () => {
      draw({ items: three })
      focusOption(1)
      expect(tabIndexes()).toEqual([-1, 0, -1])
      draw({ items: three, selected: 'a_unknown' })
      expect(tabIndexes()).toEqual([-1, 0, -1])
    })

    it('has the selected option as the tab stop before the active option', () => {
      draw({ items: three, selected: third.id })
      focusOption(1)
      expect(tabIndexes()).toEqual([-1, -1, 0])
    })

    it('moves the focus with Down and Up, and stops at the ends', () => {
      draw({ items: three })
      focusOption(0)
      expect(press('ArrowUp').defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(options()[0])
      press('ArrowDown')
      expect(document.activeElement).toBe(options()[1])
      press('ArrowDown')
      expect(document.activeElement).toBe(options()[2])
      expect(press('ArrowDown').defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(options()[2])
      press('ArrowUp')
      expect(document.activeElement).toBe(options()[1])
    })

    it('calls onRemove with the ID of the option on Delete, and prevents the default', () => {
      const onRemove = vi.fn()
      draw({ items: three, onRemove })
      focusOption(1)
      expect(press('Delete').defaultPrevented).toBe(true)
      expect(onRemove).toHaveBeenCalledExactlyOnceWith(second.id)
    })

    it('does nothing on Delete with no onRemove', () => {
      draw({ items: three })
      focusOption(1)
      expect(press('Delete').defaultPrevented).toBe(false)
    })

    it('moves the focus to the first and the last option with Home and End', () => {
      draw({ items: three })
      focusOption(1)
      expect(press('End').defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(options()[2])
      expect(press('Home').defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(options()[0])
    })

    it('follows the roving tab stop after a move', () => {
      draw({ items: three })
      focusOption(0)
      press('ArrowDown')
      expect(tabIndexes()).toEqual([-1, 0, -1])
    })

    it('selects the focused option with Enter one time, and with Space one time', () => {
      const calls: string[] = []
      draw({
        items: three,
        onSelect: (id) => {
          calls.push(id)
        },
      })
      focusOption(0)
      press('ArrowDown')
      press('ArrowDown')
      expect(calls).toEqual([])
      expect(press('Enter').defaultPrevented).toBe(true)
      expect(calls).toEqual([third.id])
      expect(press(' ').defaultPrevented).toBe(true)
      expect(calls).toEqual([third.id, third.id])
    })

    it('calls onSelect with the ID of a clicked option, and focuses it', () => {
      const calls: string[] = []
      draw({
        items: three,
        onSelect: (id) => {
          calls.push(id)
        },
      })
      act(() => {
        options()[1]?.click()
      })
      expect(calls).toEqual([second.id])
      expect(document.activeElement).toBe(options()[1])
      expect(tabIndexes()).toEqual([-1, 0, -1])
    })

    it('calls no onSelect for a move, and a move changes no aria-selected', () => {
      const calls: string[] = []
      draw({
        items: three,
        selected: first.id,
        onSelect: (id) => {
          calls.push(id)
        },
      })
      focusOption(0)
      for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home']) {
        press(key)
      }
      expect(calls).toEqual([])
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    })

    it('moves the focus and calls nothing with no onSelect', () => {
      draw({ items: three })
      focusOption(0)
      press('ArrowDown')
      expect(document.activeElement).toBe(options()[1])
      press('Enter')
      press(' ')
      act(() => {
        options()[2]?.click()
      })
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false'])
    })

    it('does not handle a key that is not for the list', () => {
      draw({ items: three })
      focusOption(0)
      const event = press('a')
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(options()[0])
    })

    it('moves the focus to the tab stop option when the focused option goes away', () => {
      draw({ items: three, selected: first.id })
      focusOption(2)
      draw({ items: [first, second], selected: first.id })
      expect(document.activeElement).toBe(options()[0])
      expect(tabIndexes()).toEqual([0, -1])
    })

    it('moves the focus to the first option when the focused option goes away and nothing is selected', () => {
      draw({ items: three })
      focusOption(1)
      draw({ items: [first, third] })
      expect(document.activeElement).toBe(options()[0])
    })

    it('moves the focus to the list when each item goes away', () => {
      draw({ items: three })
      focusOption(1)
      draw({ items: [] })
      expect(document.activeElement).toBe(container.firstElementChild)
    })

    it('moves no focus when the focus left an option for the page and the option goes away later', () => {
      draw({ items: three })
      focusOption(1)
      act(() => {
        options()[1]?.blur()
      })
      expect(document.activeElement).toBe(document.body)
      draw({ items: [first, third] })
      expect(document.activeElement).toBe(document.body)
    })

    it('moves no focus when the focus is outside the list while an option goes away', () => {
      const outside = document.createElement('button')
      document.body.append(outside)
      draw({ items: three })
      focusOption(1)
      act(() => {
        outside.focus()
      })
      draw({ items: [first, third] })
      expect(document.activeElement).toBe(outside)
      outside.remove()
    })

    it('moves the focus to the tab stop option when the long list closes on the focused option', () => {
      const many = Array.from({ length: 12 }, (_, index) => ({
        ...first,
        id: `a_${index + 1}`,
        shortId: `a_${index + 1}`,
      }))
      draw({ items: many, initialShowAll: true })
      focusOption(0)
      const toggle = container.querySelector<HTMLButtonElement>('button[aria-expanded]')
      expect(toggle?.getAttribute('aria-expanded')).toBe('true')
      act(() => {
        toggle?.click()
      })
      expect(options()).toHaveLength(8)
      expect(document.activeElement).toBe(options()[0])
    })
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
          Add image
        </button>
      </>
    )

    it.each([0, 8])('shows each item and no line with %i items', (count) => {
      draw({ items: numbered(count) })
      expect(shownIds()).toEqual(count === 0 ? [] : range(1, count))
      expect(container.querySelector('button')).toBeNull()
      expect(container.textContent).not.toContain(' shown')
      expect(container.querySelector('[aria-describedby]')).toBeNull()
      const above = container.querySelector('ul')?.previousElementSibling?.previousElementSibling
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
      expect(buttons).toEqual(['Off', 'Add image'])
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

  describe('a run-only item', () => {
    const added: AssetItem = { ...second, enabled: true, runOnly: true }
    const press = (node: HTMLElement, key: string) => {
      act(() => {
        node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      })
    }
    const texts = () => Array.from(container.querySelectorAll('li span.rounded-full')).map((badge) => badge.textContent)

    it('shows the badge Added in run and aria-disabled', () => {
      draw({ items: [first, added] })
      expect(texts()).toEqual(['Added in run'])
      expect(options()[1]?.getAttribute('aria-disabled')).toBe('true')
      expect(options()[0]?.hasAttribute('aria-disabled')).toBe(false)
    })

    it('shows both badges for a disabled run-only item', () => {
      draw({ items: [first, { ...added, enabled: false }] })
      expect(texts().sort()).toEqual(['Added in run', 'Disabled'])
    })

    it('focuses the option on a click and does not select', () => {
      const calls: string[] = []
      draw({ items: [first, added], onSelect: (id) => calls.push(id) })
      act(() => {
        options()[1]?.click()
      })
      expect(document.activeElement).toBe(options()[1])
      expect(calls).toEqual([])
    })

    it('does not select on Enter or Space', () => {
      const calls: string[] = []
      draw({ items: [first, added], onSelect: (id) => calls.push(id) })
      act(() => {
        options()[1]?.focus()
      })
      press(options()[1], 'Enter')
      press(options()[1], ' ')
      expect(calls).toEqual([])
    })

    it('moves the focus to it with the arrow key', () => {
      draw({ items: [first, added] })
      act(() => {
        options()[0]?.focus()
      })
      press(options()[0], 'ArrowDown')
      expect(document.activeElement).toBe(options()[1])
    })

    it('selects an item with no runOnly as before', () => {
      const calls: string[] = []
      draw({ items: [first, added], onSelect: (id) => calls.push(id) })
      act(() => {
        options()[0]?.click()
      })
      expect(calls).toEqual([first.id])
      expect(options()[0]?.hasAttribute('aria-disabled')).toBe(false)
    })
  })

  describe('the filter', () => {
    const many = (count: number): AssetItem[] =>
      Array.from({ length: count }, (_, index) => ({
        id: `a_${String(index + 1).padStart(2, '0')}`,
        label: index % 5 === 0 ? 'Tile' : 'Image',
        shortId: `a_${String(index + 1).padStart(2, '0')}`,
        enabled: true,
        uses: 0,
      }))
    const box = () => container.querySelector<HTMLInputElement>('input[type=search]')
    const type = (text: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      act(() => {
        setter?.call(box(), text)
        box()?.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    const labels = () => options().map((option) => option.querySelector('[data-asset-label]')?.textContent)
    const count = () => container.querySelector('[data-assets-header] > span:nth-child(2)')?.textContent
    const status = () => container.querySelector('[role=status]')?.textContent
    const toggle = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')

    it('shows a box named Filter assets below the header, and above the controls', () => {
      draw({ controls: <button type='button'>Import PNG</button> })
      expect(box()?.getAttribute('aria-label')).toBe('Filter assets')
      expect(count()).toBe('2')
      expect(status()).toBe('')
      const header = container.querySelector('[data-assets-header]') as Node
      const import_ = container.querySelector('button') as Node
      expect(header.compareDocumentPosition(box() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect((box() as Node).compareDocumentPosition(import_)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows the matched options, the count, and the status', () => {
      draw()
      type('sound')
      expect(labels()).toEqual(['Image, Sound'])
      expect(count()).toBe('1 of 2')
      expect(status()).toBe('1 of 2 assets shown')
    })

    it('matches a term of the item, such as a file name with its extension', () => {
      draw({ items: [{ ...first, terms: ['Image', 'ring.png'] }, second] })
      type('ring.png')
      expect(options().map((option) => option.dataset.assetOption)).toEqual([first.id])
    })

    it('uses the label and the ID with no terms', () => {
      draw()
      type('a_77aa12bc-bbbb')
      expect(options().map((option) => option.dataset.assetOption)).toEqual([second.id])
    })

    it('shows each match of a long list, with no limit line', () => {
      draw({ items: many(23) })
      expect(options()).toHaveLength(8)
      type('tile')
      expect(labels()).toEqual(['Tile', 'Tile', 'Tile', 'Tile', 'Tile'])
      expect(toggle()).toBeNull()
      expect(container.textContent).not.toContain('Show all')
      expect(count()).toBe('5 of 23')
      expect(status()).toBe('5 of 23 assets shown')
    })

    it('shows each match when more than 8 assets match', () => {
      draw({ items: many(23).map((item) => ({ ...item, label: 'Tile' })) })
      type('tile')
      expect(options()).toHaveLength(23)
      expect(toggle()).toBeNull()
      expect(count()).toBe('23 of 23')
      expect(status()).toBe('23 of 23 assets shown')
    })

    it('shows a message and no list when no option matches', () => {
      draw()
      type('zzz')
      expect(container.querySelector('ul')).toBeNull()
      expect(container.textContent).toContain('No asset matches the filter.')
      expect(count()).toBe('0 of 2')
    })

    it('shows the items again when the text clears, and keeps the long list state', () => {
      draw({ items: many(23) })
      act(() => {
        toggle()?.click()
      })
      expect(options()).toHaveLength(23)
      type('tile')
      const clear = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Clear filter')
      act(() => {
        clear?.click()
      })
      expect(box()?.value).toBe('')
      expect(options()).toHaveLength(23)
      expect(count()).toBe('23')
      expect(container.textContent).toContain('23 of 23 shown')
      expect(toggle()?.textContent).toBe('Show the last 8')
    })

    it('moves the tab stop to a shown option when the selected option is hidden', () => {
      draw({ selected: first.id })
      type('sound')
      expect(options().map((option) => option.getAttribute('tabindex'))).toEqual(['0'])
      expect(options()[0]?.getAttribute('aria-selected')).toBe('false')
    })

    it('moves the focus among the shown options only', () => {
      draw({ items: many(23) })
      type('tile')
      act(() => {
        options()[0]?.focus()
      })
      act(() => {
        options()[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
      })
      expect(document.activeElement).toBe(options()[4])
    })

    it('shows no box with no item', () => {
      draw({ items: [] })
      expect(box()).toBeNull()
    })

    it('starts with initialFilter', () => {
      draw({ initialFilter: 'sound' })
      expect(box()?.value).toBe('sound')
      expect(labels()).toEqual(['Image, Sound'])
    })
  })
  describe('rename', () => {
    const third: AssetItem = { ...first, id: 'a_3c9d-cccc', shortId: 'a_3c9d', label: 'Third' }
    const three = [first, second, third]
    const saved: ChangeOutcome = { saved: true }
    const press = (key: string, target: Element | null = document.activeElement) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      act(() => {
        target?.dispatchEvent(event)
      })
      return event
    }
    const focusOption = (index: number) => {
      act(() => {
        options()[index]?.focus()
      })
    }
    const form = () => container.querySelector<HTMLElement>('[data-asset-name-form]')
    const field = () => container.querySelector<HTMLInputElement>('input[type="text"]:not([aria-label])')
    const type = (text: string) => {
      act(() => {
        const input = field()
        if (input) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
    }
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }
    const many = (count: number): AssetItem[] =>
      Array.from({ length: count }, (_, index) => ({
        id: `a_${String(index + 1).padStart(2, '0')}`,
        label: 'Tile',
        shortId: `a_${String(index + 1).padStart(2, '0')}`,
        enabled: true,
        uses: 0,
      }))
    const onRename = () => vi.fn<NonNullable<AssetListProps['onRename']>>(() => Promise.resolve(saved))

    it('opens the form over the row on F2, as a sibling of the listbox and not inside an option', () => {
      draw({ items: three, onRename: onRename() })
      focusOption(1)
      expect(press('F2').defaultPrevented).toBe(true)
      expect(form()).not.toBeNull()
      expect(container.querySelector('ul')?.contains(form())).toBe(false)
      expect(options().some((option) => option.contains(form()))).toBe(false)
      expect(field()?.labels?.[0]?.textContent).toBe('Asset name')
      expect(field()?.value).toBe('Image, Sound')
      expect(document.activeElement).toBe(field())
      expect(options()).toHaveLength(3)
    })

    it('hides the content of the option under the form from a screen reader', () => {
      draw({ items: three, onRename: onRename() })
      focusOption(1)
      press('F2')
      expect(options()[1]?.querySelector('[data-asset-text]')?.getAttribute('aria-hidden')).toBe('true')
      expect(options()[0]?.querySelector('[data-asset-text]')?.getAttribute('aria-hidden')).toBeNull()
    })

    it('opens the form on a double click, and selects on the first click', () => {
      const onSelect = vi.fn()
      draw({ items: three, onRename: onRename(), onSelect })
      act(() => {
        options()[2]?.click()
        options()[2]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(onSelect).toHaveBeenCalledWith(third.id)
      expect(field()?.value).toBe('Third')
    })

    it('opens the asset on a double click when canOpen allows it, else opens the form', () => {
      const onOpen = vi.fn()
      draw({ items: three, onRename: onRename(), onOpen, canOpen: (id) => id === second.id })
      act(() => {
        options()[1]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(onOpen).toHaveBeenCalledExactlyOnceWith(second.id)
      expect(form()).toBeNull()
      act(() => {
        options()[2]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(onOpen).toHaveBeenCalledTimes(1)
      expect(field()?.value).toBe('Third')
    })

    it('uses the name of names as the first text, else the label', () => {
      draw({ items: three, onRename: onRename(), names: { [second.id]: 'Hero' } })
      focusOption(1)
      press('F2')
      expect(field()?.value).toBe('Hero')
    })

    it('does nothing on F2 and a double click with no onRename', () => {
      draw({ items: three })
      focusOption(1)
      expect(press('F2').defaultPrevented).toBe(false)
      act(() => {
        options()[1]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(form()).toBeNull()
    })

    it('calls onRename with the ID and the trimmed text, closes, and gives the focus to the option', async () => {
      const rename = onRename()
      draw({ items: three, onRename: rename })
      focusOption(1)
      press('F2')
      type(' Hero ')
      press('Enter', field())
      expect(rename).toHaveBeenCalledExactlyOnceWith(second.id, 'Hero')
      await flush()
      expect(form()).toBeNull()
      expect(document.activeElement).toBe(options()[1])
    })

    it('closes on Escape with no call, and gives the focus to the option', () => {
      const rename = onRename()
      draw({ items: three, onRename: rename })
      focusOption(2)
      press('F2')
      type('Other')
      press('Escape', field())
      expect(rename).not.toHaveBeenCalled()
      expect(form()).toBeNull()
      expect(document.activeElement).toBe(options()[2])
    })

    it('keeps the arrow keys of the listbox out of the form', () => {
      draw({ items: three, onRename: onRename() })
      focusOption(0)
      press('F2')
      press('ArrowDown', field())
      expect(form()).not.toBeNull()
      expect(document.activeElement).toBe(field())
    })

    it('opens the form at first for the prop renaming', () => {
      draw({ items: three, onRename: onRename(), renaming: second.id })
      expect(field()?.value).toBe('Image, Sound')
    })

    it('closes the form when the asset goes away', () => {
      const rename = onRename()
      draw({ items: three, onRename: rename, renaming: second.id })
      expect(form()).not.toBeNull()
      draw({ items: [first, third], onRename: rename, renaming: second.id })
      expect(form()).toBeNull()
    })

    it('closes the form when the long list hides the asset', () => {
      const long = many(23)
      draw({ items: long, onRename: onRename(), renaming: long[0]?.id })
      expect(form()).toBeNull()
    })
  })
  describe('the row menu', () => {
    const saved: ChangeOutcome = { saved: true }
    const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
    const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const itemOf = (label: string) => menuItems().find((item) => item.textContent.startsWith(label)) as HTMLElement
    const settle = async () => {
      await act(async () => {
        for (let frame = 0; frame < 6; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      })
    }
    const focusOption = (index: number) => {
      act(() => {
        options()[index]?.focus()
      })
    }
    const fire = (element: Element, event: Event) => {
      let notPrevented = true
      act(() => {
        notPrevented = element.dispatchEvent(event)
      })
      return !notPrevented
    }
    const rightClick = (element: Element) =>
      fire(
        element,
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 }),
      )
    const key = (element: Element, init: KeyboardEventInit) =>
      fire(element, new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    const press = (element: Element) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    const actions = () => ({
      onRename: vi.fn<NonNullable<AssetListProps['onRename']>>(() => Promise.resolve(saved)),
      onRemove: vi.fn<NonNullable<AssetListProps['onRemove']>>(),
      onReplace: vi.fn<NonNullable<AssetListProps['onReplace']>>(),
    })

    it.each([
      ['a right click', (option: Element) => rightClick(option)],
      ['Shift+F10', (option: Element) => key(option, { key: 'F10', shiftKey: true })],
      ['the menu key', (option: Element) => key(option, { key: 'ContextMenu' })],
    ])('opens Asset actions with %s on an option', async (_name, open) => {
      draw({ ...actions(), canReplace: () => true })
      focusOption(0)
      expect(open(options()[0] as Element)).toBe(true)
      await settle()
      expect(menu()?.getAttribute('aria-label')).toBe('Asset actions')
      expect(menuItems().map((item) => item.textContent)).toEqual(['RenameF2', 'Replace image', 'RemoveDelete'])
      expect(menuItems().map((item) => item.getAttribute('aria-keyshortcuts'))).toEqual(['F2', null, 'Delete'])
    })

    it.each([
      ['Rename', 'onRename'],
      ['Replace image', 'onReplace'],
      ['Remove', 'onRemove'],
    ] as const)('calls the action of %s with the focus back on the option', async (label, name) => {
      const given = actions()
      const focusAt = vi.fn()
      given[name].mockImplementation(() => {
        focusAt(document.activeElement)
        return Promise.resolve(saved)
      })
      draw({ ...given, canReplace: () => true })
      focusOption(1)
      rightClick(options()[1])
      await settle()
      press(itemOf(label))
      await settle()
      if (name === 'onRename') {
        // The form takes the focus after the item: it opens over the row of the option.
        expect(container.querySelector('[data-asset-name-form]')).not.toBeNull()
        expect(document.activeElement).toBe(container.querySelector('[data-asset-name-form] input'))
      } else {
        expect(given[name]).toHaveBeenCalledExactlyOnceWith(second.id)
        expect(focusAt).toHaveBeenCalledExactlyOnceWith(options()[1])
      }
    })

    it('disables Replace image when canReplace gives false for the asset', async () => {
      const given = actions()
      draw({ ...given, canReplace: (id) => id !== first.id })
      rightClick(options()[0])
      await settle()
      expect(itemOf('Replace image').hasAttribute('data-disabled')).toBe(true)
      press(itemOf('Replace image'))
      await settle()
      expect(given.onReplace).not.toHaveBeenCalled()
    })

    it('disables Replace image with no onReplace', async () => {
      draw({ onRename: actions().onRename, canReplace: () => true })
      rightClick(options()[0])
      await settle()
      expect(itemOf('Replace image').hasAttribute('data-disabled')).toBe(true)
    })

    it('does not open with no onRename and no onRemove, and leaves the event to the browser', async () => {
      draw({ onReplace: vi.fn(), canReplace: () => true })
      focusOption(0)
      expect(rightClick(options()[0] as Element)).toBe(false)
      expect(key(options()[0] as Element, { key: 'F10', shiftKey: true })).toBe(false)
      await settle()
      expect(menu()).toBeNull()
    })

    it('opens with only onRemove', async () => {
      draw({ onRemove: vi.fn() })
      rightClick(options()[0])
      await settle()
      expect(menu()).not.toBeNull()
    })

    it('holds the menu open below the option for menuOpen', async () => {
      draw({ ...actions(), canReplace: () => true, menuOpen: second.id })
      await settle()
      expect(menu()).not.toBeNull()
    })

    it('holds only options in the listbox while a row menu is open', async () => {
      draw({ ...actions(), canReplace: () => true, menuOpen: second.id })
      await settle()
      expect(menu()).not.toBeNull()
      const list = document.querySelector('[role="listbox"]') as HTMLElement
      expect(Array.from(list.children, (child) => child.getAttribute('role'))).toEqual(
        Array.from(list.children, () => 'option'),
      )
    })

    it('keeps the arrow keys of the listbox while the menu is closed', () => {
      draw({ ...actions() })
      focusOption(0)
      key(options()[0], { key: 'ArrowDown' })
      expect(document.activeElement).toBe(options()[1])
      key(options()[1], { key: 'ArrowUp' })
      expect(document.activeElement).toBe(options()[0])
      expect(menu()).toBeNull()
    })

    it('still opens the name form on F2 and calls onRemove on Delete', () => {
      const given = actions()
      draw({ ...given })
      focusOption(0)
      key(options()[0], { key: 'Delete' })
      expect(given.onRemove).toHaveBeenCalledExactlyOnceWith(first.id)
      key(options()[0], { key: 'F2' })
      expect(container.querySelector('[data-asset-name-form]')).not.toBeNull()
    })
  })

  describe('a revealed asset', () => {
    const many: AssetItem[] = Array.from({ length: 10 }, (_, index) => ({
      id: `a_${String(index)}`,
      label: `Image ${String(index)}`,
      shortId: `a_${String(index)}`,
      enabled: true,
      uses: 0,
    }))
    const scrolled: Element[] = []
    beforeEach(() => {
      scrolled.length = 0
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this)
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })
    const marked = () =>
      Array.from(container.querySelectorAll('[data-problem-mark]')).map((node) => node.getAttribute('data-asset'))

    it('shows all assets, then scrolls to the asset and marks it', () => {
      draw({ items: many, revealed: { asset: 'a_0', n: 1, severity: 'error' } })
      expect(options()).toHaveLength(10)
      expect(marked()).toEqual(['a_0'])
      expect(scrolled.map((node) => node.getAttribute('data-asset'))).toEqual(['a_0'])
      expect(container.querySelector('[data-asset="a_0"]')?.className).toContain('outline-danger-text')
    })

    it('moves the mark at the next reveal, and keeps all assets', () => {
      draw({ items: many, revealed: { asset: 'a_0', n: 1, severity: 'error' } })
      draw({ items: many, revealed: { asset: 'a_9', n: 2, severity: 'warning' } })
      expect(marked()).toEqual(['a_9'])
      expect(options()).toHaveLength(10)
      expect(container.querySelector('[data-asset="a_9"]')?.className).toContain('outline-warning-text')
    })

    it('shows no mark with no reveal', () => {
      draw({ items: many })
      expect(marked()).toEqual([])
      expect(options()).toHaveLength(8)
    })
  })
})
