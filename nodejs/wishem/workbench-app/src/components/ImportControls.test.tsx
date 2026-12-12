// The waits: none.
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { ImportControls, type ImportControlsProps, type ImportResult } from './ImportControls.js'

const results: ImportResult[] = [
  { id: 1, name: 'ring.png', state: 'imported' },
  {
    id: 2,
    name: 'notes.txt',
    state: 'failed',
    text: 'The product imports only image/png, image/jpeg, and image/webp files.',
  },
  { id: 3, name: 'gold.png', state: 'importing' },
  { id: 4, name: 'next.png', state: 'waiting' },
]

describe('ImportControls', () => {
  const view = useRender()
  const draw = (props: Partial<ImportControlsProps> = {}) => {
    view.draw(
      <ImportControls results={[]} skipped={0} onFiles={() => undefined} onClear={() => undefined} {...props} />,
    )
  }
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((candidate) => candidate.textContent === name)
  const input = () => view.container.querySelector('input[type="file"]') as HTMLInputElement
  const status = () => view.container.querySelector('[role="status"]') as HTMLElement

  it('shows the button, and an empty status element that is not atomic', () => {
    draw()
    expect(button('Import files')).toBeDefined()
    expect(status().getAttribute('aria-atomic')).toBe('false')
    expect(status().textContent).toBe('')
    expect(button('Clear results')).toBeUndefined()
  })

  it('has a file input that is hidden, not in the tab order, and takes more than one file', () => {
    draw()
    expect(input().multiple).toBe(true)
    expect(input().accept).toBe('image/png,image/jpeg,image/webp,audio/ogg,audio/mpeg,audio/wav')
    expect(input().tabIndex).toBe(-1)
    expect(input().getAttribute('aria-hidden')).toBe('true')
  })

  it('opens the file dialog with the button', () => {
    draw()
    const click = vi.spyOn(input(), 'click')
    pressElement(button('Import files') as Element)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('shows each state in the status element', () => {
    draw({ results })
    const lines = Array.from(status().querySelectorAll('li')).map((item) => item.textContent)
    expect(lines).toEqual([
      'ring.pngImported',
      'notes.txtThe product imports only image/png, image/jpeg, and image/webp files.',
      'gold.pngImporting',
      'next.pngWaiting',
    ])
  })

  it('says how many files were not imported', () => {
    draw({ results, skipped: 1 })
    expect(status().textContent).toContain('1 file was not imported. At most 20 files at a time.')
    draw({ results, skipped: 3 })
    expect(status().textContent).toContain('3 files were not imported. At most 20 files at a time.')
  })

  it('marks the text of a failed result and the skipped line as shown errors', () => {
    draw({ results, skipped: 2 })
    const marked = Array.from(view.container.querySelectorAll('[data-shown-error]')).map((item) => item.textContent)
    expect(marked).toEqual([
      'The product imports only image/png, image/jpeg, and image/webp files.',
      '2 files were not imported. At most 20 files at a time.',
    ])
    draw({ results: results.slice(0, 1), skipped: 0 })
    expect(view.container.querySelector('[data-shown-error]')).toBeNull()
  })

  it('shows the note', () => {
    draw({ note: 'An import adds an asset to the product.' })
    expect(view.container.textContent).toContain('An import adds an asset to the product.')
  })

  it('disables the button with no onFiles', () => {
    draw({ onFiles: undefined })
    expect((button('Import files') as HTMLButtonElement).disabled).toBe(true)
  })

  it('gives the files of a selection, as a copy made before the value is cleared', () => {
    const onFiles = vi.fn()
    draw({ onFiles })
    const live = [new File(['x'], 'ring.png', { type: 'image/png' })]
    Object.defineProperty(input(), 'files', { configurable: true, value: live })
    Object.defineProperty(input(), 'value', {
      configurable: true,
      get: () => 'C:\\fakepath\\ring.png',
      set: () => {
        live.length = 0
      },
    })
    act(() => {
      input().dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(onFiles).toHaveBeenCalledTimes(1)
    expect((onFiles.mock.calls[0]?.[0] as File[]).map((file) => file.name)).toEqual(['ring.png'])
    expect(live).toHaveLength(0)
  })

  it('takes the same file two times', () => {
    const onFiles = vi.fn()
    draw({ onFiles })
    const same = new File(['x'], 'ring.png', { type: 'image/png' })
    for (let n = 0; n < 2; n += 1) {
      Object.defineProperty(input(), 'files', { configurable: true, value: [same] })
      act(() => {
        input().dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    expect(onFiles).toHaveBeenCalledTimes(2)
    expect(input().value).toBe('')
  })

  it('does nothing for an empty selection', () => {
    const onFiles = vi.fn()
    draw({ onFiles })
    Object.defineProperty(input(), 'files', { configurable: true, value: [] })
    act(() => {
      input().dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('calls onClear and moves the focus to the button Import files', () => {
    const onClear = vi.fn()
    draw({ results, onClear })
    pressElement(button('Clear results') as Element)
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(button('Import files'))
  })

  it('shows Clear results for a skipped count with no result', () => {
    draw({ skipped: 2 })
    expect(button('Clear results')).toBeDefined()
  })

  it('shows a name with markup as text', () => {
    const name = '<img src=x onerror=alert(1)>.png'
    draw({ results: [{ id: 1, name, state: 'imported' }] })
    expect(status().querySelector('img')).toBeNull()
    expect(status().textContent).toContain(name)
  })

  it('wraps a long name', () => {
    draw({ results: [{ id: 1, name: `${'a'.repeat(255)}.png`, state: 'imported' }] })
    expect(status().querySelector('li')?.className).toContain('break-words')
  })
})
