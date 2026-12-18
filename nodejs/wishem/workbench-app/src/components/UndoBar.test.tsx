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
      root.render(<UndoBar onUndo={() => undefined} onRedo={() => undefined} {...props} />)
    })
  }
  const buttons = () => Array.from(container.querySelectorAll('button'))
  const undoButton = () => buttons()[0]
  const redoButton = () => buttons()[1]
  const live = () => container.querySelector('[aria-live="polite"]') as HTMLElement
  const lines = () => Array.from(live().querySelectorAll('p'))

  it('is a section with the label Changes and a bottom border', () => {
    draw()
    const section = container.querySelector('section')
    expect(section?.getAttribute('aria-label')).toBe('Changes')
    expect(section?.getAttribute('tabindex')).toBe('-1')
    expect(section?.className).toContain('border-b')
    expect(section?.className).toContain('border-line')
  })

  it('shows the seq of the last step as data-last-seq, and no attribute without it', () => {
    draw({ undo: 'set x', lastSeq: 9 })
    expect(container.querySelector('section')?.getAttribute('data-last-seq')).toBe('9')
    draw({})
    expect(container.querySelector('section')?.hasAttribute('data-last-seq')).toBe(false)
  })

  it('with both labels shows both named buttons enabled and no line', () => {
    draw({ undo: 'set x', redo: 'add Hero' })
    expect(buttons().map((button) => button.textContent)).toEqual(['Undo: set x', 'Redo: add Hero'])
    expect(undoButton().disabled).toBe(false)
    expect(redoButton().disabled).toBe(false)
    expect(live().textContent).toBe('')
  })

  it('with an undo label only disables Redo', () => {
    draw({ undo: 'set x' })
    expect(undoButton().textContent).toBe('Undo: set x')
    expect(undoButton().disabled).toBe(false)
    expect(redoButton().textContent).toBe('Redo')
    expect(redoButton().disabled).toBe(true)
  })

  it('with a redo label only disables Undo and shows the default note', () => {
    draw({ redo: 'add Hero' })
    expect(undoButton().textContent).toBe('Undo')
    expect(undoButton().disabled).toBe(true)
    expect(redoButton().textContent).toBe('Redo: add Hero')
    expect(redoButton().disabled).toBe(false)
    expect(live().textContent).toBe('No change to undo.')
    expect(lines()[0]?.className).toContain('text-fg-muted')
  })

  it('with no step disables both buttons and shows No change to undo.', () => {
    draw()
    expect(undoButton().disabled).toBe(true)
    expect(redoButton().disabled).toBe(true)
    expect(live().textContent).toBe('No change to undo.')
  })

  it('shows the note of a limit in place of the default', () => {
    draw({ note: 'Undo stops at the start of the run.' })
    expect(live().textContent).toBe('Undo stops at the start of the run.')
    expect(undoButton().disabled).toBe(true)
  })

  it('shows no note while Undo has a label', () => {
    draw({ undo: 'set x', note: 'Undo stops at a wish.' })
    expect(live().textContent).toBe('')
  })

  it('with a reason shows the reason, disables both buttons, and drops the note', () => {
    draw({ undo: 'set x', redo: 'add Hero', note: 'Undo stops at a wish.', disabledReason: 'A wish runs.' })
    expect(undoButton().disabled).toBe(true)
    expect(redoButton().disabled).toBe(true)
    expect(live().textContent).toBe('A wish runs.')
    expect(lines()[0]?.className).toContain('text-fg-muted')
  })

  it('while busy with undo, undo is loading and redo is disabled', () => {
    draw({ undo: 'set x', redo: 'add Hero', busy: 'undo' })
    expect(undoButton().getAttribute('aria-busy')).toBe('true')
    expect(undoButton().hasAttribute('data-loading')).toBe(true)
    expect(redoButton().disabled).toBe(true)
    expect(redoButton().hasAttribute('data-loading')).toBe(false)
  })

  it('while busy with redo, redo is loading and undo is disabled', () => {
    draw({ undo: 'set x', redo: 'add Hero', busy: 'redo' })
    expect(redoButton().getAttribute('aria-busy')).toBe('true')
    expect(redoButton().hasAttribute('data-loading')).toBe(true)
    expect(undoButton().disabled).toBe(true)
    expect(undoButton().hasAttribute('data-loading')).toBe(false)
  })

  it('shows a done line in fg-muted below the note', () => {
    draw({ redo: 'set x', line: { text: 'Undone: set x.', tone: 'done' } })
    expect(lines().map((line) => line.textContent)).toEqual(['No change to undo.', 'Undone: set x.'])
    expect(lines()[1]?.className).toContain('text-fg-muted')
    expect(lines()[1]?.className).not.toContain('text-danger-text')
  })

  it('shows a refusal line in danger-text', () => {
    draw({ undo: 'set x', line: { text: 'Not undone. The last change is not the same now.', tone: 'refused' } })
    expect(undoButton().disabled).toBe(false)
    expect(lines().map((line) => line.textContent)).toEqual(['Not undone. The last change is not the same now.'])
    expect(lines()[0]?.className).toContain('text-danger-text')
  })

  it('sets aria-keyshortcuts on each button', () => {
    draw({ undo: 'set x', redo: 'add Hero' })
    expect(undoButton().getAttribute('aria-keyshortcuts')).toBe('Control+Z')
    expect(redoButton().getAttribute('aria-keyshortcuts')).toBe('Control+Shift+Z Control+Y')
  })

  it('calls each handler one time for one press', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    draw({ undo: 'set x', redo: 'add Hero', onUndo, onRedo })
    act(() => {
      undoButton().click()
    })
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(onRedo).not.toHaveBeenCalled()
    act(() => {
      redoButton().click()
    })
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(onRedo).toHaveBeenCalledTimes(1)
  })

  it('calls no handler when disabled, with a reason, or busy', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const press = () => {
      act(() => {
        undoButton().click()
        redoButton().click()
      })
    }
    draw({ onUndo, onRedo })
    press()
    draw({ undo: 'set x', redo: 'add Hero', disabledReason: 'Not connected.', onUndo, onRedo })
    press()
    draw({ undo: 'set x', redo: 'add Hero', busy: 'undo', onUndo, onRedo })
    press()
    expect(onUndo).not.toHaveBeenCalled()
    expect(onRedo).not.toHaveBeenCalled()
  })

  it('wraps the buttons and the line and breaks long words', () => {
    draw({ undo: 'a'.repeat(40), redo: 'b'.repeat(40) })
    expect(container.querySelector('section > div')?.className).toContain('flex-wrap')
    expect(live().className).toContain('break-words')
  })
})
