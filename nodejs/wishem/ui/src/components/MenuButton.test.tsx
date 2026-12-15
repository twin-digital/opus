import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { MenuButton, type MenuButtonItem } from './MenuButton.js'
import { ThemeScope } from './ThemeScope.js'

const items: MenuButtonItem[] = [
  { id: 'off', label: 'Off', disabled: true },
  { id: 'build', label: 'Build' },
  { id: 'skip', label: 'Skip', disabled: true },
  { id: 'export', label: 'Export' },
  { id: 'guide', label: 'Guide', href: '/guide/' },
]

describe('MenuButton', () => {
  const view = useRender()
  const { draw } = view

  const trigger = () => view.container.querySelector<HTMLButtonElement>('button') as HTMLButtonElement
  const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
  const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const itemOf = (label: string) => menuItems().find((item) => item.textContent === label) as HTMLElement
  const highlighted = () => document.querySelector<HTMLElement>('[role="menuitem"][data-highlighted]')

  const drawButton = (props: Partial<Parameters<typeof MenuButton>[0]> = {}) => {
    const onSelect = props.onSelect ?? vi.fn()
    draw(<MenuButton label='Project' items={items} onSelect={onSelect} {...props} />)
    return onSelect
  }

  const key = (element: Element, init: KeyboardEventInit) => {
    act(() => {
      element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    })
  }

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

  const openWithKeyboard = async () => {
    drawButton()
    act(() => {
      trigger().focus()
    })
    key(trigger(), { key: 'ArrowDown' })
    await settle()
  }

  it('has the label and aria-haspopup menu', () => {
    drawButton()
    expect(trigger().textContent).toContain('Project')
    expect(trigger().getAttribute('aria-haspopup')).toBe('menu')
    expect(menu()).toBeNull()
  })

  it('hides the caret from the accessible name', () => {
    drawButton()
    expect(trigger().querySelector('[aria-hidden="true"]')?.textContent).toBe('▾')
  })

  it('opens with a click, with the role menu and the name of the label', async () => {
    drawButton()
    press(trigger())
    await settle()
    expect(menu()?.getAttribute('aria-label')).toBe('Project')
    expect(menuItems().map((item) => item.textContent)).toEqual(['Off', 'Build', 'Skip', 'Export', 'Guide'])
  })

  it.each([
    ['Enter', 'Enter'],
    ['Space', ' '],
    ['Down Arrow', 'ArrowDown'],
  ])('opens with %s and highlights the first item that is not disabled', async (_name, keyName) => {
    drawButton()
    act(() => {
      trigger().focus()
    })
    key(trigger(), { key: keyName })
    if (menu() === null && keyName !== 'ArrowDown') {
      // The web browser turns Enter and Space on a button into a click.
      press(trigger())
    }
    await settle()
    expect(menu()).not.toBeNull()
    expect(highlighted()?.textContent).toBe('Build')
    expect(document.activeElement).toBe(highlighted())
  })

  it('moves the highlight with Down Arrow and skips a disabled item', async () => {
    await openWithKeyboard()
    key(document.activeElement as Element, { key: 'ArrowDown' })
    await settle()
    expect(highlighted()?.textContent).toBe('Export')
  })

  it('moves to the first and last item with Home and End', async () => {
    await openWithKeyboard()
    key(document.activeElement as Element, { key: 'End' })
    await settle()
    expect(highlighted()?.textContent).toBe('Guide')
    key(document.activeElement as Element, { key: 'Home' })
    await settle()
    expect(highlighted()?.textContent).toBe('Build')
  })

  it('closes with Escape, calls nothing, and gives the focus to the button', async () => {
    const onSelect = vi.fn()
    drawButton({ onSelect })
    act(() => {
      trigger().focus()
    })
    key(trigger(), { key: 'ArrowDown' })
    await settle()
    key(document.activeElement as Element, { key: 'Escape' })
    await settle()
    expect(menu()).toBeNull()
    expect(onSelect).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger())
  })

  it('calls onSelect one time with the ID on a click, closes, and gives the focus to the button', async () => {
    const onSelect = drawButton()
    press(trigger())
    await settle()
    press(itemOf('Export'))
    await settle()
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('export')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it('calls nothing on a click on a disabled item', async () => {
    const onSelect = drawButton()
    press(trigger())
    await settle()
    press(itemOf('Skip'))
    await settle()
    expect(onSelect).not.toHaveBeenCalled()
    expect(menu()).not.toBeNull()
  })

  it('renders an item with href as a link and calls no onSelect', async () => {
    const onSelect = drawButton()
    press(trigger())
    await settle()
    const link = itemOf('Guide')
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe('/guide/')
    link.addEventListener('click', (event) => {
      event.preventDefault()
    })
    press(link)
    await settle()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('gives a disabled button', () => {
    drawButton({ disabled: true })
    expect(trigger().disabled).toBe(true)
  })

  it('shows the menu with no interaction with open, in the nearest ThemeScope', async () => {
    draw(
      <ThemeScope theme='dark' testId='scope'>
        <MenuButton label='Project' items={items} onSelect={vi.fn()} open />
      </ThemeScope>,
    )
    await settle()
    expect(menu()).not.toBeNull()
    expect(menu()?.closest('[data-testid="scope"]')).not.toBeNull()
  })
})
