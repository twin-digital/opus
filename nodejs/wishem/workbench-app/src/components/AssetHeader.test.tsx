import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChangeOutcome } from './FieldRow.js'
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

  describe('Replace image', () => {
    const button = () => container.querySelector<HTMLButtonElement>('button')
    const picker = () => container.querySelector<HTMLInputElement>('input[data-replace-picker]')
    const png = new File([new Uint8Array([1])], 'gold.png', { type: 'image/png' })
    const choose = async (file: File) => {
      const input = picker()
      if (!input) {
        throw new Error('no picker')
      }
      Object.defineProperty(input, 'files', { value: [file], configurable: true })
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }))
        await Promise.resolve()
      })
    }
    const press = () => {
      act(() => {
        button()?.click()
      })
    }
    const alert = () => container.querySelector('[role="alert"]')?.textContent

    it('has the accessible name Replace image and a hidden picker with the accept', () => {
      draw({ onReplace: () => Promise.resolve({ saved: true }), accept: ['image/png', 'image/webp'] })
      expect(button()?.textContent).toBe('Replace image')
      expect(button()?.disabled).toBe(false)
      expect(picker()?.accept).toBe('image/png,image/webp')
      expect(picker()?.hidden).toBe(true)
      expect(picker()?.multiple).toBe(false)
    })

    it('opens the picker when the button is pressed, and by pickerRef', () => {
      let open: (() => void) | undefined
      draw({
        onReplace: () => Promise.resolve({ saved: true }),
        accept: ['image/png'],
        pickerRef: (value) => {
          open = value ?? undefined
        },
      })
      const click = vi.spyOn(picker() as HTMLInputElement, 'click')
      press()
      expect(click).toHaveBeenCalledTimes(1)
      act(() => {
        open?.()
      })
      expect(click).toHaveBeenCalledTimes(2)
    })

    it('is disabled with no onReplace or no accept', () => {
      draw({ accept: ['image/png'] })
      expect(button()?.disabled).toBe(true)
      draw({ onReplace: () => Promise.resolve({ saved: true }), accept: undefined })
      expect(button()?.disabled).toBe(true)
    })

    it('sends the file and shows the loading state while it waits, and a second file does nothing', async () => {
      let finish: (outcome: ChangeOutcome) => void = () => undefined
      const onReplace = vi.fn(() => new Promise<ChangeOutcome>((resolve) => (finish = resolve)))
      draw({ onReplace, accept: ['image/png'] })
      await choose(png)
      expect(onReplace).toHaveBeenCalledWith(png)
      expect(button()?.getAttribute('aria-busy')).toBe('true')
      await choose(png)
      expect(onReplace).toHaveBeenCalledTimes(1)
      await act(async () => {
        finish({ saved: true })
        await Promise.resolve()
      })
      expect(button()?.getAttribute('aria-busy')).toBeNull()
      expect(alert()).toBeUndefined()
    })

    it('shows the alert after a refusal, and the next press clears it', async () => {
      draw({ onReplace: () => Promise.resolve({ saved: false, reason: 'The file is empty.' }), accept: ['image/png'] })
      await choose(png)
      expect(alert()).toBe('The image is not replaced. The file is empty.')
      press()
      expect(alert()).toBeUndefined()
    })

    it('shows the alert of a rejected promise', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw({ onReplace: () => Promise.reject(new Error('x')), accept: ['image/png'] })
      await choose(png)
      expect(alert()).toBe('The image is not replaced. The workbench failed to apply the change.')
    })

    it('shows the first state uploading', () => {
      draw({
        onReplace: () => Promise.resolve({ saved: true }),
        accept: ['image/png'],
        initial: { phase: 'uploading' },
      })
      expect(button()?.getAttribute('aria-busy')).toBe('true')
    })

    it('shows the first state with a refusal', () => {
      draw({ initial: { error: 'The file is empty.' } })
      expect(alert()).toBe('The image is not replaced. The file is empty.')
    })
  })
})
