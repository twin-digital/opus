import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

  describe('with fill', () => {
    const FillHarness = ({ fill, more }: { fill?: boolean; more?: string }) => (
      <Tabs
        label='Details'
        items={items}
        selected='wish'
        onSelect={() => undefined}
        fill={fill}
        more={more}
        panels={{ wish: <p>Wish panel</p> }}
      />
    )
    const classesOf = (element: Element | null | undefined) => Array.from(element?.classList ?? [])
    const root = () => view.container.firstElementChild
    const row = () => root()?.firstElementChild
    const panels = () => Array.from(view.container.querySelectorAll('[role="tabpanel"]'))

    it.each([undefined, 'More'])('takes the height, keeps the row, and lets each panel scroll (more: %s)', (more) => {
      view.draw(<FillHarness fill more={more} />)
      expect(classesOf(root())).toEqual(expect.arrayContaining(['flex', 'h-full', 'min-h-0', 'flex-col']))
      expect(classesOf(row())).toContain('shrink-0')
      expect(panels()).toHaveLength(3)
      for (const panel of panels()) {
        expect(classesOf(panel)).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-auto']))
      }
    })

    it('puts each filled panel in the focus order', () => {
      view.draw(<FillHarness fill />)
      expect(panels().map((panel) => panel.getAttribute('tabindex'))).toEqual(['0', '0', '0'])
    })

    it('gives no panel a tabindex with no fill', () => {
      view.draw(<FillHarness />)
      for (const panel of panels()) {
        expect(panel.hasAttribute('tabindex')).toBe(false)
      }
    })

    it('scrolls the row of the tabs that do not fit sideways, with room for the focus ring', () => {
      view.draw(<FillHarness fill more='More' />)
      expect(classesOf(row())).toEqual(expect.arrayContaining(['overflow-x-auto', 'min-w-0', '-my-1', 'py-1']))
      expect(classesOf(row()?.firstElementChild)).toEqual(expect.arrayContaining(['border-b', 'w-max', 'min-w-full']))
    })

    it('gives none of these classes with no fill', () => {
      view.draw(<FillHarness />)
      for (const element of [root(), row(), ...panels()]) {
        for (const name of ['flex-col', 'h-full', 'shrink-0', 'flex-1', 'overflow-auto']) {
          expect(classesOf(element)).not.toContain(name)
        }
      }
    })
  })

  describe('with a close button', () => {
    const closed: string[] = []

    beforeEach(() => {
      closed.length = 0
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    const CloseHarness = ({ start = 'ship', keepTab, more }: { start?: string; keepTab?: boolean; more?: string }) => {
      const [images, setImages] = useState(['ship', 'hero'])
      const [selected, setSelected] = useState(start)
      const list: TabItem[] = [
        { id: 'game', label: 'Game', keep: true },
        ...images.map((id) => ({
          id,
          label: id,
          close: {
            label: `Close ${id}`,
            onClose: () => {
              closed.push(id)
              if (!keepTab) {
                setImages((before) => before.filter((other) => other !== id))
              }
            },
          },
        })),
        { id: 'packages', label: 'Packages', keep: true },
      ]
      return (
        <>
          <Tabs label='Details' more={more} items={list} selected={selected} onSelect={setSelected} />
          <button
            type='button'
            data-drop=''
            onClick={() => {
              setImages((before) => before.filter((id) => id !== 'ship'))
            }}
          >
            Drop
          </button>
          <button
            type='button'
            data-drop=''
            data-drop-all=''
            onClick={() => {
              setImages([])
            }}
          >
            Drop all
          </button>
        </>
      )
    }

    const closeOf = (name: string) =>
      view.container.querySelector<HTMLButtonElement>(`button[aria-label="Close ${name}"]`)
    const tabOf = (name: string) => tabs().find((tab) => tab.textContent === name)
    const selectedTab = () => tabs().find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent
    const tabbable = () =>
      Array.from(view.container.querySelectorAll<HTMLButtonElement>('button'))
        .filter(
          (button) => button.tabIndex === 0 && !button.closest('[aria-hidden="true"]') && !('drop' in button.dataset),
        )
        .map((button) => button.getAttribute('aria-label') ?? button.textContent)
    const click = (element: Element | null | undefined) => {
      act(() => {
        ;(element as HTMLElement | null | undefined)?.click()
      })
    }

    it('gives each tab with close a button outside the tab list, and no button to the other tabs', () => {
      view.draw(<CloseHarness />)
      expect(closeOf('ship')).not.toBeNull()
      expect(closeOf('hero')).not.toBeNull()
      expect(view.container.querySelectorAll('button[aria-label^="Close "]')).toHaveLength(2)
      expect(closeOf('ship')?.closest('[role="tablist"]')).toBeNull()
      expect(view.container.querySelectorAll('[role="tablist"] button:not([role="tab"])')).toHaveLength(0)
    })

    it('puts each close button after its tab in the row', () => {
      view.draw(<CloseHarness />)
      const order = (element: HTMLElement | null | undefined) => Number(element?.style.order)
      expect(order(tabOf('ship'))).toBeGreaterThan(order(tabOf('Game')))
      expect(order(closeOf('ship'))).toBeGreaterThan(order(tabOf('ship')))
      expect(order(tabOf('hero'))).toBeGreaterThan(order(closeOf('ship')))
      expect(order(closeOf('hero'))).toBeGreaterThan(order(tabOf('hero')))
      expect(order(tabOf('Packages'))).toBeGreaterThan(order(closeOf('hero')))
    })

    it('makes only the close button of the selected tab the next stop of Tab after that tab', () => {
      view.draw(<CloseHarness start='hero' />)
      expect(tabbable()).toEqual(['hero', 'Close hero'])
    })

    it('closes with the button, and focuses and selects the tab at its place', () => {
      view.draw(<CloseHarness />)
      click(closeOf('ship'))
      expect(closed).toEqual(['ship'])
      expect(tabOf('ship')).toBeUndefined()
      expect(selectedTab()).toBe('hero')
      expect(document.activeElement).toBe(tabOf('hero'))
    })

    it('closes with Delete on the tab', () => {
      view.draw(<CloseHarness />)
      act(() => {
        tabOf('ship')?.focus()
      })
      press(tabOf('ship'), 'Delete')
      expect(closed).toEqual(['ship'])
      expect(document.activeElement).toBe(tabOf('hero'))
    })

    it('does nothing on Delete on a tab with no close', () => {
      view.draw(<CloseHarness start='game' />)
      press(tabOf('Game'), 'Delete')
      expect(closed).toEqual([])
      expect(selectedTab()).toBe('Game')
    })

    it('gives the focus to the tab at its place after the last tab with close, and keeps the selection of another', () => {
      view.draw(<CloseHarness start='game' />)
      click(closeOf('hero'))
      expect(selectedTab()).toBe('Game')
      expect(document.activeElement).toBe(tabOf('Packages'))
    })

    it('does not move the focus later when the tab stays after the close', () => {
      view.draw(<CloseHarness keepTab />)
      click(closeOf('ship'))
      expect(tabOf('ship')).not.toBeUndefined()
      act(() => {
        tabOf('Game')?.focus()
      })
      click(view.container.querySelector('[data-drop]'))
      expect(tabOf('ship')).toBeUndefined()
      expect(document.activeElement).toBe(tabOf('Game'))
    })

    it('keeps the focus of a tab when the last tab with close leaves by another cause', () => {
      view.draw(<CloseHarness start='game' />)
      const game = tabOf('Game')
      act(() => {
        game?.focus()
      })
      click(view.container.querySelector('[data-drop-all]'))
      expect(view.container.querySelectorAll('button[aria-label^="Close "]')).toHaveLength(0)
      expect(tabOf('Game')).toBe(game)
      expect(document.activeElement).toBe(game)
    })

    it('adds the close button to the copy that measures a tab', () => {
      view.draw(<CloseHarness more='More' />)
      const copies = Array.from(view.container.querySelectorAll('div[aria-hidden="true"] button'))
      expect(copies.map((copy) => copy.textContent)).toEqual(['Game', 'ship×', 'hero×', 'Packages', 'More'])
    })

    it('gives no close button to a tab in the menu More', () => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const width =
          this.tagName !== 'BUTTON' ? 399
          : this.textContent === 'More' ? 50
          : 100
        return DOMRect.fromRect({ width, height: 20 })
      })
      view.draw(<CloseHarness start='game' more='More' />)
      expect(tabs().map((tab) => tab.textContent)).toEqual(['Game', 'ship', 'Packages'])
      expect(closeOf('ship')).not.toBeNull()
      expect(closeOf('hero')).toBeNull()
    })
  })

  describe('with more', () => {
    const TAB = 100
    const MORE = 60
    const many: TabItem[] = [
      { id: 'game', label: 'Game', keep: true },
      { id: 'one', label: 'One' },
      { id: 'two', label: 'Two', after: <span>2 errors</span> },
      { id: 'three', label: 'Three' },
      { id: 'settings', label: 'Settings', keep: true },
    ]

    const MoreHarness = ({ list = many, onSelect }: { list?: TabItem[]; onSelect?: (id: string) => void }) => {
      const [selected, setSelected] = useState('game')
      return (
        <Tabs
          label='Details'
          more='More'
          items={list}
          selected={selected}
          onSelect={(id) => {
            onSelect?.(id)
            setSelected(id)
          }}
        />
      )
    }

    const labels = () => tabs().map((tab) => tab.textContent)
    const selectedLabels = () =>
      tabs()
        .filter((tab) => tab.getAttribute('aria-selected') === 'true')
        .map((tab) => tab.textContent)
    const moreButton = () => view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
    const menu = () => document.querySelector('[role="menu"]')
    const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const click = (element: Element | null | undefined) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          element?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    const settle = async () => {
      await act(async () => {
        for (let frame = 0; frame < 6; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      })
    }

    it('shows each tab and no button with no width', () => {
      view.draw(<MoreHarness />)
      expect(labels()).toEqual(['Game', 'One', 'Two2 errors', 'Three', 'Settings'])
      expect(moreButton()).toBeNull()
    })

    describe('with a width', () => {
      let available: number
      const resizes: (() => void)[] = []

      beforeEach(() => {
        available = 360
        resizes.length = 0
        vi.stubGlobal(
          'ResizeObserver',
          class {
            constructor(callback: () => void) {
              resizes.push(callback)
            }
            observe = () => undefined
            disconnect = () => undefined
          },
        )
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
          const width =
            this.tagName !== 'BUTTON' ? available
            : this.textContent === 'More' ? MORE
            : TAB
          return DOMRect.fromRect({ width, height: 20 })
        })
      })

      afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
      })

      it('puts the tabs that do not fit in a button with the type menu, after the last tab', () => {
        view.draw(<MoreHarness />)
        expect(labels()).toEqual(['Game', 'One', 'Settings'])
        expect(moreButton()?.textContent).toBe('More')
        expect(moreButton()?.getAttribute('aria-expanded')).toBe('false')
        expect(moreButton()?.closest('[role="tablist"]')).toBeNull()
        const list = view.container.querySelector('[role="tablist"]')
        expect(list?.nextElementSibling).toBe(moreButton())
      })

      it('measures copies of the buttons with no ID and no role that a screen reader does not read', () => {
        view.draw(<MoreHarness />)
        const copies = Array.from(view.container.querySelectorAll('[aria-hidden="true"] button'))
        expect(copies.map((copy) => copy.textContent)).toEqual([
          'Game',
          'One',
          'Two2 errors',
          'Three',
          'Settings',
          'More',
        ])
        expect(copies.filter((copy) => copy.id !== '' || copy.hasAttribute('role'))).toEqual([])
        expect(copies[0]?.closest('[aria-hidden="true"]')?.classList.contains('invisible')).toBe(true)
      })

      it('selects a tab of the menu, puts it in the tab list, and focuses it', async () => {
        const onSelect = vi.fn()
        view.draw(<MoreHarness onSelect={onSelect} />)
        click(moreButton())
        await settle()
        expect(moreButton()?.getAttribute('aria-expanded')).toBe('true')
        expect(menuItems().map((item) => item.textContent)).toEqual(['Two2 errors', 'Three'])
        click(menuItems()[1])
        await settle()
        expect(onSelect).toHaveBeenCalledExactlyOnceWith('three')
        expect(menu()).toBeNull()
        expect(labels()).toEqual(['Game', 'Three', 'Settings'])
        expect(selectedLabels()).toEqual(['Three'])
        expect(document.activeElement?.getAttribute('role')).toBe('tab')
        expect(document.activeElement?.textContent).toBe('Three')
      })

      it.each(['a click', 'Enter'])(
        'focuses the chosen tab when %s on it leaves no tab for the menu and removes the button',
        async (choice) => {
          available = 270
          view.draw(<MoreHarness list={many.filter((item) => item.keep === true || item.id === 'one')} />)
          act(() => {
            moreButton()?.focus()
          })
          click(moreButton())
          await settle()
          if (choice === 'Enter') {
            act(() => {
              menuItems()[0]?.focus()
            })
            press(menuItems()[0], 'Enter')
          } else {
            click(menuItems()[0])
          }
          await settle()
          expect(labels()).toEqual(['Game', 'One', 'Settings'])
          expect(selectedLabels()).toEqual(['One'])
          expect(moreButton()).toBeNull()
          expect(menu()).toBeNull()
          expect(document.activeElement).toBe(tabs()[1])
        },
      )

      it('does not move the focus back to an earlier choice when a resize removes the button', async () => {
        view.draw(<MoreHarness />)
        // The later callbacks are those of the popup.
        const [resizeTabs] = resizes
        click(moreButton())
        await settle()
        click(menuItems()[1])
        await settle()
        act(() => {
          tabs()[0]?.focus()
        })
        available = 500
        act(() => {
          resizeTabs()
        })
        await settle()
        expect(moreButton()).toBeNull()
        expect(document.activeElement).toBe(tabs()[0])
      })

      it('closes the menu with Escape, gives the focus back to the button, and keeps the selection', async () => {
        const onSelect = vi.fn()
        view.draw(<MoreHarness onSelect={onSelect} />)
        act(() => {
          moreButton()?.focus()
        })
        click(moreButton())
        await settle()
        expect(menu()?.contains(document.activeElement)).toBe(true)
        press(document.activeElement ?? undefined, 'Escape')
        await settle()
        expect(menu()).toBeNull()
        expect(document.activeElement).toBe(moreButton())
        expect(onSelect).not.toHaveBeenCalled()
      })

      it('moves with the arrow keys, Home, and End only among the tabs in the tab list', () => {
        view.draw(<MoreHarness />)
        press(tabs()[0], 'ArrowRight')
        expect(selectedLabels()).toEqual(['One'])
        press(tabs()[1], 'ArrowRight')
        expect(selectedLabels()).toEqual(['Settings'])
        press(tabs()[2], 'ArrowRight')
        expect(selectedLabels()).toEqual(['Game'])
        press(tabs()[0], 'End')
        expect(selectedLabels()).toEqual(['Settings'])
        press(tabs()[2], 'ArrowLeft')
        expect(document.activeElement?.textContent).toBe('One')
        press(document.activeElement ?? undefined, 'Home')
        expect(document.activeElement?.textContent).toBe('Game')
      })

      it('dims a disabled tab in the menu', async () => {
        view.draw(<MoreHarness list={many.map((item) => ({ ...item, disabled: item.id === 'three' }))} />)
        click(moreButton())
        await settle()
        expect(menuItems().map((item) => item.hasAttribute('data-disabled'))).toEqual([false, true])
      })

      it('shows each tab and no button when the tab list becomes wide enough', () => {
        view.draw(<MoreHarness />)
        expect(moreButton()).not.toBeNull()
        available = 500
        act(() => {
          for (const resize of resizes) {
            resize()
          }
        })
        expect(labels()).toEqual(['Game', 'One', 'Two2 errors', 'Three', 'Settings'])
        expect(moreButton()).toBeNull()
      })
    })
  })
})
