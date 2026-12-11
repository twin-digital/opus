import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Thumbnail, type ThumbnailProps } from './Thumbnail.js'

const HASH_1 = `sha256-${'1'.repeat(64)}`
const HASH_2 = `sha256-${'2'.repeat(64)}`
const urlOf = (hash: string) => `/bytes/${hash}`

describe('Thumbnail', () => {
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

  const draw = (props: Partial<ThumbnailProps> = {}) => {
    act(() => {
      root.render(<Thumbnail hash={HASH_1} bytesUrl={urlOf} {...props} />)
    })
  }
  const img = () => container.querySelector('img')
  const fire = (type: 'load' | 'error') => {
    act(() => {
      img()?.dispatchEvent(new Event(type))
    })
  }

  it('is loading at first: an empty square with an image that is not visible, and no text', () => {
    draw()
    expect(img()?.getAttribute('src')).toBe(urlOf(HASH_1))
    expect(container.textContent).toBe('')
    expect(img()?.classList.contains('invisible')).toBe(true)
  })

  it('keeps the loading state after load and error when it is held', () => {
    draw({ initial: 'held' })
    fire('load')
    expect(img()?.classList.contains('invisible')).toBe(true)
    fire('error')
    expect(img()?.classList.contains('invisible')).toBe(true)
    expect(container.textContent).toBe('')
  })

  it('shows the image after load', () => {
    draw()
    fire('load')
    expect(img()?.classList.contains('invisible')).toBe(false)
    expect(container.textContent).toBe('')
  })

  it('shows not shown with no img after error', () => {
    draw()
    fire('error')
    expect(img()).toBeNull()
    expect(container.textContent).toBe('not shown')
  })

  it('makes a new img for a new hash', () => {
    draw()
    const first = img()
    fire('load')
    draw({ hash: HASH_2 })
    expect(img()).not.toBe(first)
    expect(img()?.getAttribute('src')).toBe(urlOf(HASH_2))
    expect(img()?.classList.contains('invisible')).toBe(true)
  })

  it('makes a new img for a new bytesUrl after an error', () => {
    draw()
    fire('error')
    draw({ bytesUrl: (hash) => `/other/${hash}` })
    expect(img()?.getAttribute('src')).toBe(`/other/${HASH_1}`)
  })

  it('makes a new img for a new bytesUrl while the image loads', () => {
    draw()
    const first = img()
    draw({ bytesUrl: (hash) => `/other/${hash}` })
    expect(img()).not.toBe(first)
  })

  it('keeps the img and the state for the same pair in a new render', () => {
    draw()
    const first = img()
    fire('load')
    draw()
    expect(img()).toBe(first)
    expect(img()?.classList.contains('invisible')).toBe(false)
  })

  it('keeps not shown for the same pair in a new render', () => {
    draw()
    fire('error')
    draw()
    expect(img()).toBeNull()
    expect(container.textContent).toBe('not shown')
  })

  it('shows no image and does not call bytesUrl with no hash', () => {
    const bytesUrl = vi.fn(urlOf)
    draw({ hash: undefined, bytesUrl })
    expect(img()).toBeNull()
    expect(container.textContent).toBe('no image')
    expect(bytesUrl).not.toHaveBeenCalled()
  })

  it('shows not shown when bytesUrl throws', () => {
    draw({
      bytesUrl: () => {
        throw new Error('no address')
      },
    })
    expect(img()).toBeNull()
    expect(container.textContent).toBe('not shown')
  })

  it('has an empty alt, no drag, and a lazy load', () => {
    draw()
    expect(img()?.getAttribute('alt')).toBe('')
    expect(img()?.draggable).toBe(false)
    expect(img()?.getAttribute('loading')).toBe('lazy')
  })

  it('starts in not shown with initial', () => {
    draw({ initial: 'not-shown' })
    expect(img()).toBeNull()
    expect(container.textContent).toBe('not shown')
  })

  it('is a square of 48 pixels on ground with a border in line', () => {
    draw()
    const square = container.firstElementChild
    expect(square?.classList.contains('size-12')).toBe(true)
    expect(square?.classList.contains('bg-ground')).toBe(true)
    expect(square?.classList.contains('border-line')).toBe(true)
  })

  const square = () => container.firstElementChild

  it('is a square of 128 pixels with size large, and not of 48 pixels', () => {
    draw({ size: 'large' })
    expect(square()?.classList.contains('size-32')).toBe(true)
    expect(square()?.classList.contains('size-12')).toBe(false)
  })

  it('is a square of 48 pixels with size small', () => {
    draw({ size: 'small' })
    expect(square()?.classList.contains('size-12')).toBe(true)
    expect(square()?.classList.contains('size-32')).toBe(false)
  })

  it('is large in the state loading', () => {
    draw({ size: 'large', initial: 'held' })
    expect(square()?.classList.contains('size-32')).toBe(true)
    expect(img()?.classList.contains('invisible')).toBe(true)
  })

  it('is large in the state shown', () => {
    draw({ size: 'large' })
    fire('load')
    expect(square()?.classList.contains('size-32')).toBe(true)
    expect(img()?.classList.contains('invisible')).toBe(false)
  })

  it('is large in the state no image, with the same text', () => {
    draw({ size: 'large', hash: undefined })
    expect(square()?.classList.contains('size-32')).toBe(true)
    expect(container.textContent).toBe('no image')
    expect(container.querySelector('span')?.className).toContain('text-[9px]')
  })

  it('is large in the state not shown, with the same text', () => {
    draw({ size: 'large', initial: 'not-shown' })
    expect(square()?.classList.contains('size-32')).toBe(true)
    expect(container.textContent).toBe('not shown')
  })
})
