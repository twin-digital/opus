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
})
