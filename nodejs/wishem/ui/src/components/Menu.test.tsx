import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Menu, type MenuItem } from './Menu.js'
import { ThemeScope } from './ThemeScope.js'

const items: MenuItem[] = [
  { id: 'rename', label: 'Rename', shortcut: 'F2' },
  { id: 'replace', label: 'Replace' },
  { id: 'duplicate', label: 'Duplicate', disabled: true },
  { id: 'remove', label: 'Remove', shortcut: 'Delete' },
]

describe('Menu', () => {
  const view = useRender()
  const { draw } = view

  const target = () => view.container.querySelector<HTMLElement>('[data-testid="target"]') as HTMLElement
  const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
  const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const itemOf = (label: string) => menuItems().find((item) => item.textContent.startsWith(label)) as HTMLElement

  const drawMenu = (props: Partial<Parameters<typeof Menu>[0]> = {}, inside?: React.ReactNode) => {
    const onSelect = props.onSelect ?? vi.fn()
    draw(
      <div>
        <button type='button' data-testid='outside'>
          Outside
        </button>
        <Menu label='Actions of hero.png' items={items} onSelect={onSelect} {...props}>
          {(menuTarget) => (
            <div {...menuTarget} data-testid='target' tabIndex={0}>
              hero.png
              {inside}
            </div>
          )}
        </Menu>
      </div>,
    )
    return onSelect
  }

  /**
   * Dispatches an event on an element and tells whether the caller may still see a default action.
   */
  const fire = (element: Element, event: Event) => {
    let notPrevented = true
    act(() => {
      notPrevented = element.dispatchEvent(event)
    })
    return !notPrevented
  }

  const rightClick = (element: Element) =>
    fire(
      element,
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 30 }),
    )

  const key = (element: Element, init: KeyboardEventInit) =>
    fire(element, new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))

  const press = (element: Element) => {
    act(() => {
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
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

  const highlighted = () => document.querySelector<HTMLElement>('[role="menuitem"][data-highlighted]')

  it('opens with a right click, prevents the event, and names the menu and its items', async () => {
    drawMenu()
    expect(menu()).toBeNull()
    expect(rightClick(target())).toBe(true)
    await settle()
    expect(
      menu()?.getAttribute('aria-label') ??
        document.getElementById(menu()?.getAttribute('aria-labelledby') ?? '')?.textContent,
    ).toBe('Actions of hero.png')
    expect(menuItems().map((item) => item.textContent)).toEqual(['RenameF2', 'Replace', 'Duplicate', 'RemoveDelete'])
  })

  it.each([
    ['input', () => document.createElement('input')],
    ['textarea', () => document.createElement('textarea')],
    [
      'contenteditable',
      () => {
        const div = document.createElement('div')
        div.contentEditable = 'true'
        // jsdom has no isContentEditable
        Object.defineProperty(div, 'isContentEditable', { value: true })
        return div
      },
    ],
  ])('does not open or prevent a contextmenu from a %s in the target', async (_name, make) => {
    drawMenu()
    const child = make()
    target().append(child)
    expect(rightClick(child)).toBe(false)
    await settle()
    expect(menu()).toBeNull()
  })

  it('does not open or prevent Shift+F10 on an input in the target', async () => {
    drawMenu()
    const input = document.createElement('input')
    target().append(input)
    expect(key(input, { key: 'F10', shiftKey: true })).toBe(false)
    await settle()
    expect(menu()).toBeNull()
  })

  it('does not open or prevent when disabled or with no items', async () => {
    drawMenu({ disabled: true })
    expect(rightClick(target())).toBe(false)
    expect(key(target(), { key: 'F10', shiftKey: true })).toBe(false)
    await settle()
    expect(menu()).toBeNull()
    drawMenu({ items: [] })
    expect(rightClick(target())).toBe(false)
    expect(key(target(), { key: 'ContextMenu' })).toBe(false)
    await settle()
    expect(menu()).toBeNull()
  })

  it.each([
    ['Shift+F10', { key: 'F10', shiftKey: true }],
    ['the menu key', { key: 'ContextMenu' }],
  ])('opens with %s, prevents the event, and highlights the first enabled item', async (_name, init) => {
    drawMenu()
    act(() => {
      target().focus()
    })
    expect(key(target(), init)).toBe(true)
    await settle()
    expect(menu()).not.toBeNull()
    expect(highlighted()?.textContent).toBe('RenameF2')
    expect(document.activeElement).toBe(highlighted())
  })

  it('does not open with Ctrl+Shift+F10 or F10 alone', async () => {
    drawMenu()
    expect(key(target(), { key: 'F10', shiftKey: true, ctrlKey: true })).toBe(false)
    expect(key(target(), { key: 'F10' })).toBe(false)
    await settle()
    expect(menu()).toBeNull()
  })

  it('changes nothing with a second contextmenu while open, and still prevents it', async () => {
    drawMenu()
    rightClick(target())
    await settle()
    const first = menu()
    expect(rightClick(target())).toBe(true)
    await settle()
    expect(menu()).toBe(first)
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1)
  })

  it('closes on a click on an item and calls onSelect once, after the focus is back on the target', async () => {
    let focusAtCall: Element | null = null
    const onSelect = vi.fn(() => {
      focusAtCall = document.activeElement
    })
    drawMenu({ onSelect })
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    press(itemOf('Replace'))
    expect(onSelect).not.toHaveBeenCalled()
    await settle()
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('replace')
    expect(focusAtCall).toBe(target())
    expect(menu()).toBeNull()
  })

  it('keeps the focus that onSelect gives to an input', async () => {
    const input = document.createElement('input')
    document.body.append(input)
    const onSelect = vi.fn(() => {
      input.focus()
    })
    drawMenu({ onSelect })
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    press(itemOf('Rename'))
    await settle()
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('rename')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(input)
    input.remove()
  })

  it('closes on a click outside, calls nothing, and does not focus the target', async () => {
    const onSelect = drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    const outside = view.container.querySelector<HTMLElement>('[data-testid="outside"]') as HTMLElement
    press(outside)
    await settle()
    expect(menu()).toBeNull()
    expect(onSelect).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(target())
  })

  it('calls nothing for a click on a disabled item and stays open', async () => {
    const onSelect = drawMenu()
    rightClick(target())
    await settle()
    press(itemOf('Duplicate'))
    await settle()
    expect(onSelect).not.toHaveBeenCalled()
    expect(menu()).not.toBeNull()
  })

  it('closes with Escape, calls nothing, and focuses the target', async () => {
    const onSelect = drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    key(document.activeElement as Element, { key: 'Escape' })
    await settle()
    expect(menu()).toBeNull()
    expect(onSelect).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(target())
  })

  it('skips a disabled item with Down Arrow', async () => {
    drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    expect(highlighted()?.textContent).toBe('Replace')
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    expect(highlighted()?.textContent).toBe('RemoveDelete')
    key(document.activeElement as Element, { key: 'ArrowUp' })
    await settle()
    expect(highlighted()?.textContent).toBe('Replace')
  })

  it('moves to the first enabled item with Home', async () => {
    drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    key(document.activeElement as Element, { key: 'Home' })
    await settle()
    expect(highlighted()?.textContent).toBe('RenameF2')
  })

  it('moves to the last enabled item with End', async () => {
    drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    key(document.activeElement as Element, { key: 'End' })
    await settle()
    expect(highlighted()?.textContent).toBe('RemoveDelete')
  })

  it('keeps the highlighted item when the parent renders again', async () => {
    drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    expect(highlighted()?.textContent).toBe('RemoveDelete')
    drawMenu()
    await settle()
    expect(highlighted()?.textContent).toBe('RemoveDelete')
    expect(document.activeElement).toBe(itemOf('Remove'))
  })

  it('shows the shortcut text and sets aria-keyshortcuts', async () => {
    drawMenu()
    rightClick(target())
    await settle()
    expect(itemOf('Rename').getAttribute('aria-keyshortcuts')).toBe('F2')
    expect(itemOf('Rename').textContent).toContain('F2')
    expect(itemOf('Replace').hasAttribute('aria-keyshortcuts')).toBe(false)
  })

  it('shows with the open prop, with no item focused, in the nearest theme scope', async () => {
    draw(
      <ThemeScope theme='light' testId='outer'>
        <ThemeScope theme='dark' testId='inner'>
          <Menu label='Actions' items={items} onSelect={vi.fn()} open>
            {(menuTarget) => (
              <div {...menuTarget} data-testid='target'>
                hero.png
              </div>
            )}
          </Menu>
        </ThemeScope>
      </ThemeScope>,
    )
    await settle()
    expect(menu()).not.toBeNull()
    expect(highlighted()).toBeNull()
    expect(menuItems()).toContain(document.querySelector('[role="menuitem"]'))
    expect(menuItems().some((item) => document.activeElement === item)).toBe(false)
    expect(view.container.querySelector('[data-testid="inner"]')?.contains(menu())).toBe(true)
  })

  it('anchors the open prop menu to the target element', async () => {
    const rect = vi.fn(() => DOMRect.fromRect({ x: 10, y: 20, width: 100, height: 30 }))
    draw(
      <Menu label='Actions' items={items} onSelect={vi.fn()} open>
        {(menuTarget) => (
          <div
            {...menuTarget}
            ref={(element) => {
              if (element !== null) {
                element.getBoundingClientRect = rect
              }
              menuTarget.ref(element)
            }}
            data-testid='target'
          >
            hero.png
          </div>
        )}
      </Menu>,
    )
    await settle()
    expect(rect).toHaveBeenCalled()
  })

  it('moves to the last enabled item with ArrowUp from the popup itself', async () => {
    drawMenu()
    act(() => {
      target().focus()
    })
    key(target(), { key: 'F10', shiftKey: true })
    await settle()
    act(() => {
      menu()?.focus()
    })
    expect(document.activeElement).toBe(menu())
    key(menu() as Element, { key: 'ArrowUp' })
    await settle()
    expect(document.activeElement).toBe(itemOf('Remove'))
  })
  it('adds no element beside the target while it is open, in a list that permits only its items', async () => {
    draw(
      <ThemeScope theme='dark'>
        <ul role='listbox' aria-label='Files'>
          <Menu label='Actions of hero.png' items={items} onSelect={vi.fn()}>
            {(menuTarget) => (
              <li {...menuTarget} role='option' aria-selected={false} data-testid='target' tabIndex={0}>
                hero.png
              </li>
            )}
          </Menu>
        </ul>
      </ThemeScope>,
    )
    rightClick(target())
    await settle()
    expect(menu()).not.toBeNull()
    const list = view.container.querySelector('[role="listbox"]') as HTMLElement
    expect(Array.from(list.children)).toEqual([target()])
    expect(view.container.querySelector('[data-theme]')?.contains(menu())).toBe(true)
  })

  describe('type-ahead', () => {
    const openMenu = async () => {
      drawMenu()
      act(() => {
        target().focus()
      })
      key(target(), { key: 'F10', shiftKey: true })
      await settle()
      expect(document.activeElement).toBe(itemOf('Rename'))
    }

    const type = async (init: KeyboardEventInit | string) => {
      const event = typeof init === 'string' ? { key: init } : init
      const prevented = key(document.activeElement as Element, event)
      await settle()
      return prevented
    }

    it('stays on the item for a letter that only a disabled item has', async () => {
      await openMenu()
      expect(await type('d')).toBe(true)
      expect(document.activeElement).toBe(itemOf('Rename'))
    })

    it('searches again after a letter with no match', async () => {
      await openMenu()
      await type('d')
      await type('r')
      expect(document.activeElement).toBe(itemOf('Replace'))
    })

    it('matches the typed text in one burst', async () => {
      await openMenu()
      await type('r')
      await type('e')
      await type('m')
      expect(document.activeElement).toBe(itemOf('Remove'))
    })

    it('goes through the items with a repeated letter, with a wrap', async () => {
      await openMenu()
      await type('r')
      expect(document.activeElement).toBe(itemOf('Replace'))
      await type('r')
      expect(document.activeElement).toBe(itemOf('Remove'))
      await type('r')
      expect(document.activeElement).toBe(itemOf('Rename'))
    })

    it('starts again from the focused item after the reset time', async () => {
      await openMenu()
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      try {
        await type('r')
        await type('e')
        expect(document.activeElement).toBe(itemOf('Replace'))
        act(() => {
          vi.advanceTimersByTime(600)
        })
        await type('r')
        expect(document.activeElement).toBe(itemOf('Remove'))
      } finally {
        vi.useRealTimers()
      }
    })

    it('does not move for a letter with Ctrl down', async () => {
      await openMenu()
      await type({ key: 'r', ctrlKey: true })
      expect(document.activeElement).toBe(itemOf('Rename'))
    })
  })

  describe('keys in the open menu', () => {
    const drawInList = () => {
      const ancestor = vi.fn()
      const onSelect = vi.fn()
      draw(
        <div onKeyDown={ancestor}>
          <Menu label='Actions of hero.png' items={items} onSelect={onSelect}>
            {(menuTarget) => (
              <div {...menuTarget} data-testid='target' tabIndex={0}>
                hero.png
              </div>
            )}
          </Menu>
        </div>,
      )
      return { ancestor, onSelect }
    }

    const openWithKeyboard = async (ancestor: ReturnType<typeof vi.fn>) => {
      act(() => {
        target().focus()
      })
      key(target(), { key: 'F10', shiftKey: true })
      await settle()
      ancestor.mockClear()
    }

    it('does not send Enter to an ancestor, and chooses the item', async () => {
      const { ancestor, onSelect } = drawInList()
      await openWithKeyboard(ancestor)
      key(document.activeElement as Element, { key: 'Enter' })
      await settle()
      expect(onSelect).toHaveBeenCalledExactlyOnceWith('rename')
      expect(ancestor).not.toHaveBeenCalled()
    })

    it('does not send Delete to an ancestor, and keeps the menu open', async () => {
      const { ancestor, onSelect } = drawInList()
      await openWithKeyboard(ancestor)
      key(document.activeElement as Element, { key: 'End' })
      await settle()
      expect(document.activeElement).toBe(itemOf('Remove'))
      ancestor.mockClear()
      key(document.activeElement as Element, { key: 'Delete' })
      await settle()
      expect(onSelect).not.toHaveBeenCalled()
      expect(menu()).not.toBeNull()
      expect(ancestor).not.toHaveBeenCalled()
    })

    it('does not send ArrowDown or a letter to an ancestor', async () => {
      const { ancestor } = drawInList()
      await openWithKeyboard(ancestor)
      key(document.activeElement as Element, { key: 'ArrowDown' })
      key(document.activeElement as Element, { key: 'r' })
      await settle()
      expect(ancestor).not.toHaveBeenCalled()
    })

    it('does not send Escape to an ancestor, and focuses the target', async () => {
      const { ancestor, onSelect } = drawInList()
      await openWithKeyboard(ancestor)
      key(document.activeElement as Element, { key: 'Escape' })
      await settle()
      expect(menu()).toBeNull()
      expect(onSelect).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(target())
      expect(ancestor).not.toHaveBeenCalled()
    })

    it('does not send Escape after a right click to an ancestor, and focuses the target', async () => {
      const { ancestor, onSelect } = drawInList()
      act(() => {
        target().focus()
      })
      rightClick(target())
      await settle()
      ancestor.mockClear()
      key(document.activeElement as Element, { key: 'Escape' })
      await settle()
      expect(menu()).toBeNull()
      expect(onSelect).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(target())
      expect(ancestor).not.toHaveBeenCalled()
    })

    it('sends Shift+F10 on the target to an ancestor with defaultPrevented', () => {
      const { ancestor } = drawInList()
      act(() => {
        target().focus()
      })
      key(target(), { key: 'F10', shiftKey: true })
      expect(ancestor).toHaveBeenCalledOnce()
      expect((ancestor.mock.calls[0]?.[0] as { defaultPrevented: boolean }).defaultPrevented).toBe(true)
    })
  })
})
