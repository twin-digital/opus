import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Dock, type DockTab } from './Dock.js'

const tabs: DockTab[] = [
  { id: 'wishes', label: 'Wishes', panel: <input aria-label='Draft' /> },
  { id: 'problems', label: 'Problems', after: <b>2 errors</b>, panel: <p>The rows</p> },
]

describe('Dock', () => {
  const view = useRender()
  const tabButtons = () => Array.from(view.container.querySelectorAll<HTMLElement>('[role="tab"]'))

  it('has the tab list Dock with a tab for each entry', () => {
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} folded={false} onFold={vi.fn()} />)
    expect(view.container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Dock')
    expect(tabButtons().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false'])
  })

  it('shows the content after the label in the name of the tab', () => {
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} folded={false} onFold={vi.fn()} />)
    expect(tabButtons()[1].textContent).toBe('Problems2 errors')
  })

  it('keeps each panel mounted and hides the panel that is not selected', () => {
    view.draw(<Dock tabs={tabs} selected='problems' onSelect={vi.fn()} folded={false} onFold={vi.fn()} />)
    const panels = Array.from(view.container.querySelectorAll<HTMLElement>('[role="tabpanel"]'))
    expect(panels.map((panel) => panel.hidden)).toEqual([true, false])
    expect(view.container.querySelector('input')).not.toBeNull()
  })

  it('keeps the text of a panel when the selection changes', () => {
    const select = vi.fn()
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} folded={false} onFold={vi.fn()} />)
    const input = view.container.querySelector('input') as HTMLInputElement
    input.value = 'draft'
    view.draw(<Dock tabs={tabs} selected='problems' onSelect={select} folded={false} onFold={vi.fn()} />)
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} folded={false} onFold={vi.fn()} />)
    expect((view.container.querySelector('input') as HTMLInputElement).value).toBe('draft')
    expect(view.container.querySelector('input')).toBe(input)
  })

  it('calls onSelect with the id of the tab that is pressed', () => {
    const select = vi.fn()
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} folded={false} onFold={vi.fn()} />)
    act(() => {
      tabButtons()[1].click()
    })
    expect(select).toHaveBeenCalledWith('problems')
  })

  it('has the frame of the dock: the top border, the surface, and the maximum height', () => {
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} folded={false} onFold={vi.fn()} />)
    const root = view.container.firstElementChild as HTMLElement
    for (const name of ['border-t', 'border-line', 'bg-surface', 'max-h-(--dock-max-height)']) {
      expect(root.className.split(' ')).toContain(name)
    }
  })

  describe('the fold', () => {
    const foldButton = () => view.container.querySelector<HTMLButtonElement>('button:not([role="tab"])')
    const drawFolded = (folded: boolean, onFold = vi.fn(), height?: number) => {
      view.draw(
        <Dock
          tabs={tabs}
          selected='wishes'
          onSelect={vi.fn()}
          folded={folded}
          onFold={onFold}
          {...(height === undefined ? {} : { height })}
        />,
      )
      return onFold
    }
    const slot = () => view.container.querySelector<HTMLElement>('[role="tablist"]')?.parentElement?.parentElement

    it('has the button Fold dock with aria-expanded true while the dock is open', () => {
      drawFolded(false)
      expect(foldButton()?.textContent).toBe('Fold dock')
      expect(foldButton()?.getAttribute('aria-expanded')).toBe('true')
    })

    it('has the button Open dock with aria-expanded false while the dock is folded', () => {
      drawFolded(true)
      expect(foldButton()?.textContent).toBe('Open dock')
      expect(foldButton()?.getAttribute('aria-expanded')).toBe('false')
    })

    it('calls onFold with the new state when the button is pressed', () => {
      const fold = drawFolded(false)
      act(() => {
        foldButton()?.click()
      })
      expect(fold).toHaveBeenCalledWith(true)
      const open = drawFolded(true)
      act(() => {
        foldButton()?.click()
      })
      expect(open).toHaveBeenCalledWith(false)
    })

    it('hides the panel slot of a folded dock and keeps each panel mounted', () => {
      drawFolded(false)
      expect(slot()?.className).not.toContain('[&>div>[role=tabpanel]]:hidden')
      const input = view.container.querySelector('input')
      drawFolded(true)
      expect(slot()?.className).toContain('[&>div>[role=tabpanel]]:hidden')
      expect(slot()?.dataset.folded).toBe('')
      expect(view.container.querySelectorAll('[role="tabpanel"]')).toHaveLength(2)
      expect(view.container.querySelector('input')).toBe(input)
    })

    it('keeps the tab list while the dock is folded', () => {
      drawFolded(true)
      expect(view.container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Dock')
      expect(tabButtons()).toHaveLength(2)
    })
  })

  describe('the height', () => {
    const root = () => view.container.firstElementChild as HTMLElement
    const drawHeight = (height: number | undefined, folded = false) => {
      view.draw(
        <Dock
          tabs={tabs}
          selected='wishes'
          onSelect={vi.fn()}
          folded={folded}
          onFold={vi.fn()}
          {...(height === undefined ? {} : { height })}
        />,
      )
    }

    it('gives style.height and no maximum height with a height', () => {
      drawHeight(300)
      expect(root().style.height).toBe('300px')
      expect(root().className.split(' ')).not.toContain('max-h-(--dock-max-height)')
    })

    it('keeps the maximum height and sets no height with no height', () => {
      drawHeight(undefined)
      expect(root().style.height).toBe('')
      expect(root().className.split(' ')).toContain('max-h-(--dock-max-height)')
    })

    it('sets no height on a folded dock', () => {
      drawHeight(300, true)
      expect(root().style.height).toBe('')
    })
  })
})
