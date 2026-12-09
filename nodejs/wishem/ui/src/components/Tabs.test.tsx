import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Tabs, type TabItem } from './Tabs.js'

const items: TabItem[] = [
  { id: 'wish', label: 'Wish' },
  { id: 'code', label: 'Code' },
  { id: 'notes', label: 'Notes' },
]

interface HarnessProps {
  list?: TabItem[]
  start?: string
  onSelect?: (id: string) => void
}

describe('Tabs', () => {
  const view = useRender()

  const Harness = ({ list = items, start = 'wish', onSelect }: HarnessProps) => {
    const [selected, setSelected] = useState(start)
    return (
      <Tabs
        label='Details'
        items={list}
        selected={selected}
        onSelect={(id) => {
          onSelect?.(id)
          setSelected(id)
        }}
      >
        <p>Panel of {selected}</p>
      </Tabs>
    )
  }

  const tabs = () => Array.from(view.container.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
  const press = (element: Element | undefined, key: string) => {
    act(() => {
      element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  }

  it('draws a named tab list, one tab for each item, and the panel of the selected tab', () => {
    view.draw(<Harness />)
    const list = view.container.querySelector('[role="tablist"]')
    expect(list?.getAttribute('aria-label')).toBe('Details')
    expect(tabs().map((tab) => tab.textContent)).toEqual(['Wish', 'Code', 'Notes'])
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    const panels = view.container.querySelectorAll('[role="tabpanel"]')
    expect(panels).toHaveLength(1)
    expect(panels[0].textContent).toBe('Panel of wish')
  })

  it('sets aria-controls only on the selected tab, and it names the panel', () => {
    view.draw(<Harness start='code' />)
    expect(tabs().map((tab) => tab.hasAttribute('aria-controls'))).toEqual([false, true, false])
    const panel = view.container.querySelector('[role="tabpanel"]')
    expect(panel?.id).toBeTruthy()
    expect(tabs()[1]?.getAttribute('aria-controls')).toBe(panel?.id)
    expect(panel?.getAttribute('aria-labelledby')).toBe(tabs()[1]?.id)
  })

  it('puts only the selected tab in the focus order', () => {
    view.draw(<Harness start='code' />)
    expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1])
  })

  it('selects a tab on a press', () => {
    const onSelect = vi.fn()
    view.draw(<Harness onSelect={onSelect} />)
    act(() => {
      tabs()[2]?.click()
    })
    expect(onSelect).toHaveBeenCalledWith('notes')
    expect(view.container.querySelector('[role="tabpanel"]')?.textContent).toBe('Panel of notes')
  })

  it('moves the focus and the selection with Right and Left, and wraps', () => {
    view.draw(<Harness start='notes' />)
    press(tabs()[2], 'ArrowRight')
    expect(document.activeElement).toBe(tabs()[0])
    expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true')
    press(tabs()[0], 'ArrowLeft')
    expect(document.activeElement).toBe(tabs()[2])
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true')
    press(tabs()[2], 'ArrowLeft')
    expect(document.activeElement).toBe(tabs()[1])
  })

  it('moves to the first and the last tab with Home and End', () => {
    view.draw(<Harness start='code' />)
    press(tabs()[1], 'End')
    expect(document.activeElement).toBe(tabs()[2])
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true')
    press(tabs()[2], 'Home')
    expect(document.activeElement).toBe(tabs()[0])
    expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true')
  })

  it('skips a disabled tab, which does not take focus', () => {
    const list = [items[0], { ...items[1], disabled: true }, items[2]] as TabItem[]
    view.draw(<Harness list={list} />)
    expect(tabs()[1]?.disabled).toBe(true)
    press(tabs()[0], 'ArrowRight')
    expect(document.activeElement).toBe(tabs()[2])
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true')
    press(tabs()[2], 'ArrowLeft')
    expect(document.activeElement).toBe(tabs()[0])
  })

  it('skips disabled tabs at the ends for Home and End', () => {
    const list = [{ ...items[0], disabled: true }, items[1], { ...items[2], disabled: true }] as TabItem[]
    view.draw(<Harness list={list} start='code' />)
    press(tabs()[1], 'Home')
    expect(document.activeElement).toBe(tabs()[1])
    press(tabs()[1], 'End')
    expect(document.activeElement).toBe(tabs()[1])
  })

  it('ignores other keys', () => {
    const onSelect = vi.fn()
    view.draw(<Harness onSelect={onSelect} />)
    press(tabs()[0], 'a')
    expect(onSelect).not.toHaveBeenCalled()
  })
  describe('content after a label', () => {
    it('puts the content in the tab, and its text is a part of the name of the tab', () => {
      const list: TabItem[] = [
        { id: 'wish', label: 'Wishes' },
        { id: 'problems', label: 'Problems', after: <span>2 errors</span> },
      ]
      view.draw(<Harness list={list} />)
      expect(tabs()[1]?.textContent).toBe('Problems2 errors')
      expect(tabs()[1]?.querySelector('span span')?.textContent).toBe('2 errors')
      expect(tabs()[0]?.textContent).toBe('Wishes')
    })
  })

  describe('with a panel for each item', () => {
    const PanelsHarness = () => {
      const [selected, setSelected] = useState('wish')
      return (
        <Tabs
          label='Details'
          items={items}
          selected={selected}
          onSelect={setSelected}
          panels={{
            wish: <input aria-label='Wish text' />,
            code: <p>Code panel</p>,
            notes: <p>Notes panel</p>,
          }}
        />
      )
    }
    const panelElements = () => Array.from(view.container.querySelectorAll<HTMLElement>('[role="tabpanel"]'))

    it('mounts each panel and hides each panel of a tab that is not selected', () => {
      view.draw(<PanelsHarness />)
      expect(panelElements()).toHaveLength(3)
      expect(panelElements().map((panel) => panel.hidden)).toEqual([false, true, true])
      expect(panelElements().map((panel) => panel.textContent)).toEqual(['', 'Code panel', 'Notes panel'])
    })

    it('keeps the text of a field after two changes of the tab', () => {
      view.draw(<PanelsHarness />)
      const field = view.container.querySelector<HTMLInputElement>('input')
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        set?.call(field, 'typed')
        field?.dispatchEvent(new Event('input', { bubbles: true }))
      })
      act(() => {
        tabs()[1]?.click()
      })
      act(() => {
        tabs()[0]?.click()
      })
      expect(view.container.querySelector('input')).toBe(field)
      expect(field?.value).toBe('typed')
      expect(panelElements().map((panel) => panel.hidden)).toEqual([false, true, true])
    })

    it('gives each tab aria-controls of its own panel, and each panel a name from its tab', () => {
      view.draw(<PanelsHarness />)
      const panels = panelElements()
      expect(tabs().map((tab) => tab.getAttribute('aria-controls'))).toEqual(panels.map((panel) => panel.id))
      expect(new Set(panels.map((panel) => panel.id)).size).toBe(3)
      expect(panels.map((panel) => panel.getAttribute('aria-labelledby'))).toEqual(tabs().map((tab) => tab.id))
    })
  })
})
