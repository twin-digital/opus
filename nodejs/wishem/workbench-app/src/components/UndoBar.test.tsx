import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UndoBar, type UndoBarProps } from './UndoBar.js'

describe('UndoBar', () => {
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

  const draw = (props: Partial<UndoBarProps> = {}) => {
    act(() => {
      root.render(<UndoBar busy={false} onUndo={() => undefined} {...props} />)
    })
  }
  const button = () => container.querySelector('button') as HTMLButtonElement
  const live = () => container.querySelector('[aria-live="polite"]') as HTMLElement

  it('is a section with the label Changes and a bottom border', () => {
    draw()
    const section = container.querySelector('section')
    expect(section?.getAttribute('aria-label')).toBe('Changes')
    expect(section?.getAttribute('tabindex')).toBe('-1')
    expect(section?.className).toContain('border-b')
    expect(section?.className).toContain('border-line')
  })

  it('with items shows the line and an enabled button', () => {
    draw({ items: ['the model of the product', 'a script'] })
    expect(button().textContent).toBe('Undo last change')
    expect(button().disabled).toBe(false)
    expect(live().textContent).toBe('Last change: the model of the product, a script.')
    expect(live().querySelector('.text-fg-muted')).not.toBeNull()
  })

  it('with no items shows No change to undo. and a disabled button', () => {
    draw()
    expect(button().disabled).toBe(true)
    expect(live().textContent).toBe('No change to undo.')
  })

  it('with a reason shows the reason in place of the line and disables the button', () => {
    draw({ items: ['a script'], disabledReason: 'A wish runs.' })
    expect(button().disabled).toBe(true)
    expect(live().textContent).toBe('A wish runs.')
  })

  it('while busy shows the loading state', () => {
    draw({ items: ['a script'], busy: true })
    expect(button().getAttribute('aria-busy')).toBe('true')
    expect(button().hasAttribute('data-loading')).toBe(true)
  })

  it('shows a refusal line below the line in danger-text', () => {
    draw({ items: ['a script'], line: 'Not undone. The last change is not the same now.' })
    expect(button().disabled).toBe(false)
    const lines = Array.from(live().querySelectorAll('p'))
    expect(lines.map((line) => line.textContent)).toEqual([
      'Last change: a script.',
      'Not undone. The last change is not the same now.',
    ])
    expect(lines[1]?.className).toContain('text-danger-text')
  })

  it('calls onUndo one time for one press', () => {
    const onUndo = vi.fn()
    draw({ items: ['a script'], onUndo })
    act(() => {
      button().click()
    })
    expect(onUndo).toHaveBeenCalledTimes(1)
  })

  it('does not call onUndo when disabled or busy', () => {
    const onUndo = vi.fn()
    draw({ onUndo })
    act(() => {
      button().click()
    })
    draw({ items: ['a script'], busy: true, onUndo })
    act(() => {
      button().click()
    })
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('wraps the line below the button and breaks long words', () => {
    draw({ items: ['a script'] })
    expect(container.querySelector('section > div')?.className).toContain('flex-wrap')
    expect(live().className).toContain('break-words')
  })
})
