import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AssetHeader, type AssetHeaderProps } from './AssetHeader.js'

const HASH = `sha256-${'1'.repeat(64)}`
const urlOf = (hash: string) => `/bytes/${hash}`
const entry = { mediaType: 'image/png', size: 70, width: 2, height: 2 }

describe('AssetHeader', () => {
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

  const draw = (props: Partial<AssetHeaderProps> = {}) => {
    act(() => {
      root.render(<AssetHeader hash={HASH} bytesUrl={urlOf} entry={entry} uses={1} {...props} />)
    })
  }
  const terms = () => Array.from(container.querySelectorAll('dt')).map((term) => term.textContent)
  const values = () => Array.from(container.querySelectorAll('dd')).map((value) => value.textContent)

  it('shows the large thumbnail of the hash', () => {
    draw()
    const image = container.querySelector('img')
    expect(image?.getAttribute('src')).toBe(`/bytes/${HASH}`)
    expect(image?.parentElement?.classList.contains('size-32')).toBe(true)
  })

  it('shows the terms and the values of an image', () => {
    draw()
    expect(terms()).toEqual(['Media type', 'Size', 'Uses'])
    expect(values()).toEqual(['image/png', '2 × 2 px', '1 use'])
  })

  it('draws the terms as mono labels in fg-muted and the values as UI text in fg', () => {
    draw()
    const term = container.querySelector('dt')
    expect(term?.classList.contains('font-mono')).toBe(true)
    expect(term?.classList.contains('text-fg-muted')).toBe(true)
    const value = container.querySelector('dd')
    expect(value?.classList.contains('text-ui')).toBe(true)
    expect(value?.classList.contains('text-fg')).toBe(true)
  })

  it('wraps the list below the picture in a narrow column', () => {
    draw()
    const classes = container.firstElementChild?.classList
    expect(classes?.contains('flex')).toBe(true)
    expect(classes?.contains('flex-wrap')).toBe(true)
  })

  it('shows no image, none, and none with no hash', () => {
    draw({ hash: undefined, entry: undefined, uses: 0 })
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('no image')
    expect(values()).toEqual(['none', 'none', '0 uses'])
  })

  it('shows unknown for a hash with no entry', () => {
    draw({ entry: undefined, uses: 3 })
    expect(values()).toEqual(['unknown', 'unknown', '3 uses'])
  })

  it('shows the media type and unknown for an entry with no picture size', () => {
    draw({ entry: { mediaType: 'image/png', size: 70 } })
    expect(values()).toEqual(['image/png', 'unknown', '1 use'])
  })

  it('shows the new facts when the entry arrives', () => {
    draw({ entry: undefined })
    draw()
    expect(values()).toEqual(['image/png', '2 × 2 px', '1 use'])
  })
})
