import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { UndoCheck, type UndoCheckProps } from './UndoCheck.js'

const COPY_NOTE = 'A copy of each code file stays in .wishem/replaced/.'
const MODEL_NOTE = 'The model changes get no copy.'

describe('UndoCheck', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === name)
  const items = () => Array.from(view.container.querySelectorAll('li')).map((item) => item.textContent)

  const draw = (props: Partial<UndoCheckProps> = {}) => {
    const onUndoAll = vi.fn()
    const onCancel = vi.fn()
    view.draw(<UndoCheck items={['product: scripts/Count.ts']} onUndoAll={onUndoAll} onCancel={onCancel} {...props} />)
    return { onUndoAll, onCancel }
  }

  it('shows the title and both buttons', () => {
    draw()
    expect(text()).toContain('The undo also removes later changes')
    expect(button('Cancel')).toBeDefined()
    expect(button('Undo all')).toBeDefined()
  })

  it('scrolls the items and not the title or the buttons', () => {
    draw()
    const list = view.container.querySelector('ul')
    expect(list?.parentElement?.className).toContain('overflow-y-auto')
    expect(list?.parentElement?.contains(button('Cancel') ?? null)).toBe(false)
    expect(list?.parentElement?.contains(button('Undo all') ?? null)).toBe(false)
  })

  it('shows a hand edit and a model change with both notes', () => {
    draw({ items: ['product: scripts/Count.ts', 'the model of the product'] })
    expect(items()).toEqual(['product: scripts/Count.ts', 'the model of the product'])
    expect(text()).toContain(COPY_NOTE)
    expect(text()).toContain(MODEL_NOTE)
  })

  it('shows a repeated path one time and both notes for a code item and a path', () => {
    draw({ items: ['the code of the workbench', 'product: scripts/Count.ts', 'product: scripts/Count.ts'] })
    expect(items()).toEqual(['the code of the workbench', 'product: scripts/Count.ts'])
    expect(text()).toContain(COPY_NOTE)
    expect(text()).toContain(MODEL_NOTE)
  })

  it('shows the item `the product constructs` and no note', () => {
    draw({ items: ['the product constructs'] })
    expect(items()).toEqual(['the product constructs'])
    expect(text()).not.toContain(COPY_NOTE)
    expect(text()).not.toContain(MODEL_NOTE)
  })

  it('shows the note of the model alone for the code of the workbench and the product constructs', () => {
    draw({ items: ['the code of the workbench', 'the product constructs'] })
    expect(text()).toContain(MODEL_NOTE)
    expect(text()).not.toContain(COPY_NOTE)
  })

  it('shows the note of the copies alone for path items', () => {
    draw({ items: ['workbench: scripts/AppBar.ts'] })
    expect(text()).toContain(COPY_NOTE)
    expect(text()).not.toContain(MODEL_NOTE)
  })

  it('shows each item in the mono typeface', () => {
    draw()
    expect(view.container.querySelector('li')?.className).toContain('font-mono')
  })

  it('reports each button', () => {
    const { onUndoAll, onCancel } = draw()
    act(() => {
      button('Undo all')?.click()
    })
    expect(onUndoAll).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    act(() => {
      button('Cancel')?.click()
    })
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onUndoAll).toHaveBeenCalledTimes(1)
  })

  it('shows the loading state of `Undo all` and sends nothing while busy', () => {
    const { onUndoAll } = draw({ busy: true })
    const undoAll = button('Undo all')
    expect(undoAll?.getAttribute('aria-busy')).toBe('true')
    act(() => {
      undoAll?.click()
    })
    expect(onUndoAll).not.toHaveBeenCalled()
  })

  it('is not busy by default', () => {
    draw()
    expect(button('Undo all')?.getAttribute('aria-busy')).toBeNull()
  })

  it('moves no focus at the first draw', () => {
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    draw()
    expect(document.activeElement).toBe(other)
    other.remove()
  })

  describe('plain text', () => {
    const HTML =
      '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="#">link</a>'
    const tags = () => Array.from(view.container.querySelectorAll('*')).map((element) => element.tagName)

    it('shows an item with HTML as text and adds no element', () => {
      draw({ items: ['PLAIN'] })
      const plain = tags()
      draw({ items: [HTML] })
      expect(tags()).toEqual(plain)
      expect(items()).toEqual([HTML])
      expect(text()).toContain(HTML)
      expect(Object.hasOwn(window, 'injected')).toBe(false)
    })

    it('shows each note as text with no element inside it', () => {
      draw({ items: ['product: scripts/Count.ts', HTML, 'the model of the product'] })
      const notes = Array.from(view.container.querySelectorAll('p'))
      expect(notes.length).toBeGreaterThan(0)
      for (const note of notes) {
        expect(note.children).toHaveLength(0)
        expect(text()).toContain(note.textContent)
      }
      expect(view.container.querySelectorAll('img, script, a')).toHaveLength(0)
    })
  })
})
