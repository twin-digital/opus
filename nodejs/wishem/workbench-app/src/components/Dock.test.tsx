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
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} />)
    expect(view.container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Dock')
    expect(tabButtons().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false'])
  })

  it('shows the content after the label in the name of the tab', () => {
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} />)
    expect(tabButtons()[1].textContent).toBe('Problems2 errors')
  })

  it('keeps each panel mounted and hides the panel that is not selected', () => {
    view.draw(<Dock tabs={tabs} selected='problems' onSelect={vi.fn()} />)
    const panels = Array.from(view.container.querySelectorAll<HTMLElement>('[role="tabpanel"]'))
    expect(panels.map((panel) => panel.hidden)).toEqual([true, false])
    expect(view.container.querySelector('input')).not.toBeNull()
  })

  it('keeps the text of a panel when the selection changes', () => {
    const select = vi.fn()
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} />)
    const input = view.container.querySelector('input') as HTMLInputElement
    input.value = 'draft'
    view.draw(<Dock tabs={tabs} selected='problems' onSelect={select} />)
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} />)
    expect((view.container.querySelector('input') as HTMLInputElement).value).toBe('draft')
    expect(view.container.querySelector('input')).toBe(input)
  })

  it('calls onSelect with the id of the tab that is pressed', () => {
    const select = vi.fn()
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={select} />)
    act(() => {
      tabButtons()[1].click()
    })
    expect(select).toHaveBeenCalledWith('problems')
  })

  it('has the frame of the dock: the top border, the surface, and the maximum height', () => {
    view.draw(<Dock tabs={tabs} selected='wishes' onSelect={vi.fn()} />)
    const root = view.container.firstElementChild as HTMLElement
    for (const name of ['border-t', 'border-line', 'bg-surface', 'max-h-(--dock-max-height)']) {
      expect(root.className.split(' ')).toContain(name)
    }
  })
})
