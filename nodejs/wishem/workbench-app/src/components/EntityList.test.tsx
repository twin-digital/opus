import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EntityList, type EntityListItem, type EntityListProps } from './EntityList.js'

const items: EntityListItem[] = [
  { id: 'e_99969ed3-aaaa', name: 'Color, Counter', shortId: 'e_99969ed3', enabled: true },
  { id: 'e_5f0c1d2e-bbbb', name: 'Switch', shortId: 'e_5f0c1d2e', enabled: true },
]

describe('EntityList', () => {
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

  const draw = (props: Partial<EntityListProps> = {}) => {
    act(() => {
      root.render(<EntityList items={items} onSelect={() => undefined} {...props} />)
    })
  }
  const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>('li button'))
  const create = () => container.querySelector<HTMLButtonElement>('[data-create-entity]')
  const leaves = (button?: Element) =>
    Array.from(button?.querySelectorAll('span') ?? []).filter((span) => span.children.length === 0)

  it('marks the label and the short ID of each item for the guide scripts, also for a disabled entity', () => {
    draw({ items: [items[0], { ...items[1], enabled: false }] })
    const marks = buttons().map((button) => [
      button.querySelector('[data-entity-name]')?.textContent,
      button.querySelector('[data-entity-id]')?.textContent,
    ])
    expect(marks).toEqual([
      ['Color, Counter', 'e_99969ed3'],
      ['Switch', 'e_5f0c1d2e'],
    ])
  })

  it('is a nav named Entities', () => {
    draw()
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe('Entities')
  })

  it('shows the label Entities and the count as mono labels in fg-muted', () => {
    draw()
    const labels = Array.from(container.querySelectorAll('nav > div > span.font-mono'))
    expect(labels.map((label) => label.textContent)).toEqual(['Entities', '2'])
    for (const label of labels) {
      expect(label.classList.contains('font-mono')).toBe(true)
      expect(label.classList.contains('text-fg-muted')).toBe(true)
    }
  })

  it('shows one button for each item, with the name and the short ID', () => {
    draw()
    expect(buttons().map((button) => leaves(button).map((span) => span.textContent))).toEqual([
      ['Color, Counter', 'e_99969ed3'],
      ['Switch', 'e_5f0c1d2e'],
    ])
    const [name, id] = leaves(buttons()[0])
    expect(name.classList.contains('text-fg')).toBe(true)
    expect(id.classList.contains('font-mono')).toBe(true)
    expect(id.classList.contains('text-fg-muted')).toBe(true)
  })

  it('marks only the selected item with aria-current and an accent name', () => {
    draw({ selected: 'e_5f0c1d2e-bbbb' })
    expect(buttons().map((button) => button.getAttribute('aria-current'))).toEqual([null, 'true'])
    expect(leaves(buttons()[1])[0]?.classList.contains('text-accent-text')).toBe(true)
    expect(leaves(buttons()[0])[0]?.classList.contains('text-accent-text')).toBe(false)
  })

  it('marks no item when nothing is selected', () => {
    draw()
    expect(buttons().every((button) => !button.hasAttribute('aria-current'))).toBe(true)
  })

  it('calls onSelect with the ID of a clicked item', () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    act(() => {
      buttons()[1]?.click()
    })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('e_5f0c1d2e-bbbb')
  })

  it('selects with the click that Enter and Space make, and keeps the focus on the item', () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    const button = buttons()[0]
    act(() => {
      button.focus()
    })
    // A button turns Enter and Space into a click.
    act(() => {
      button.click()
    })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('e_99969ed3-aaaa')
    expect(document.activeElement).toBe(button)
  })

  it('shows the badge Disabled after the name of a disabled entity, and in its accessible name', () => {
    draw({ items: [{ ...items[0], enabled: false }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Disabled', 'e_99969ed3'])
    expect(first.textContent).toContain('Disabled')
    expect(second.textContent).not.toContain('Disabled')
  })

  it('shows no badge for an enabled entity', () => {
    draw()
    expect(container.textContent).not.toContain('Disabled')
  })

  it('shows the zero state when there is no item', () => {
    draw({ items: [] })
    expect(container.querySelector('nav')?.getAttribute('aria-label')).toBe('Entities')
    expect(container.querySelectorAll('li button')).toHaveLength(0)
    expect(container.textContent).toContain('No entities yet.')
  })

  it('shows the badge Script error after the name of an item with a script error, and in its accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Script error', 'e_99969ed3'])
    expect(first.textContent).toContain('Script error')
    expect(leaves(first)[1].classList.contains('text-danger-text')).toBe(true)
    expect(second.textContent).not.toContain('Script error')
  })

  it('shows the badges Disabled and Script error together', () => {
    draw({ items: [{ ...items[0], enabled: false, scriptError: true }, items[1]] })
    expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Disabled',
      'Script error',
      'e_99969ed3',
    ])
  })

  it('shows the badge Script error after the name of an item with a script error, and in its accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual(['Color, Counter', 'Script error', 'e_99969ed3'])
    expect(first.textContent).toContain('Script error')
    expect(leaves(first)[1].classList.contains('text-danger-text')).toBe(true)
    expect(second.textContent).not.toContain('Script error')
  })

  it('shows the badges Disabled and Script error together', () => {
    draw({ items: [{ ...items[0], enabled: false, scriptError: true }, items[1]] })
    expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Disabled',
      'Script error',
      'e_99969ed3',
    ])
  })

  it('shows the badge Script waits after the badge Script error, and in the accessible name', () => {
    draw({ items: [{ ...items[0], scriptError: true, scriptWaits: true }, items[1]] })
    const [first, second] = buttons()
    expect(leaves(first).map((span) => span.textContent)).toEqual([
      'Color, Counter',
      'Script error',
      'Script waits',
      'e_99969ed3',
    ])
    expect(first.textContent).toContain('Script waits')
    expect(leaves(first)[2].classList.contains('text-warning-text')).toBe(true)
    expect(second.textContent).not.toContain('Script waits')
  })

  describe('Create entity', () => {
    const settle = async (promise: Promise<unknown>) => {
      await act(async () => {
        await promise.catch(() => undefined)
      })
    }

    it('is the last child of the header, after the label and the count', () => {
      draw({ onCreate: () => Promise.resolve({ saved: true }) })
      const header = container.querySelector('nav > div')
      expect(Array.from(header?.children ?? []).map((child) => child.textContent)).toEqual([
        'Entities',
        '2',
        'Create entity',
      ])
      expect(create()?.classList.contains('bg-maker')).toBe(true)
      expect(create()?.disabled).toBe(false)
    })

    it('shows the button below the text of the zero state, with no fixed height', () => {
      draw({ items: [], onCreate: () => Promise.resolve({ saved: true }) })
      expect(container.textContent).toContain('No entities yet.')
      expect(create()?.textContent).toBe('Create entity')
      expect(container.querySelector('.h-32')).toBeNull()
      const text = Array.from(container.querySelectorAll('p')).find((p) => p.textContent === 'No entities yet.')
      expect(text?.compareDocumentPosition(create() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('is disabled with no create function', () => {
      draw()
      expect(create()?.disabled).toBe(true)
      draw({ items: [] })
      expect(create()?.disabled).toBe(true)
    })

    it('calls onCreate once for a press', async () => {
      const onCreate = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ onCreate })
      act(() => {
        create()?.click()
      })
      await settle(Promise.resolve())
      expect(onCreate).toHaveBeenCalledTimes(1)
    })

    it('shows the loading state while the input waits, keeps the focus, and sends nothing for a second press', async () => {
      let finish: (outcome: { saved: true }) => void = () => undefined
      const onCreate = vi.fn(() => new Promise<{ saved: true }>((resolve) => (finish = resolve)))
      draw({ onCreate })
      act(() => {
        create()?.focus()
      })
      act(() => {
        create()?.click()
      })
      expect(create()?.getAttribute('aria-busy')).toBe('true')
      expect(create()?.disabled).toBe(false)
      expect(document.activeElement).toBe(create())
      act(() => {
        create()?.click()
      })
      expect(onCreate).toHaveBeenCalledTimes(1)
      await act(async () => {
        finish({ saved: true })
        await Promise.resolve()
      })
      expect(create()?.hasAttribute('aria-busy')).toBe(false)
      expect(document.activeElement).toBe(create())
      expect(container.querySelector('[role=alert]')).toBeNull()
    })

    it('shows the alert and the reason below the button after a refusal, and the next press clears it', async () => {
      let finish: (outcome: { saved: false; reason: string } | { saved: true }) => void = () => undefined
      const onCreate = vi.fn(() => new Promise<{ saved: false; reason: string } | { saved: true }>((r) => (finish = r)))
      draw({ onCreate })
      act(() => {
        create()?.click()
      })
      await act(async () => {
        finish({ saved: false, reason: 'The ID is in use.' })
        await Promise.resolve()
      })
      const alert = container.querySelector('[role=alert]')
      expect(alert?.textContent).toBe('The entity is not created. The ID is in use.')
      expect(alert?.classList.contains('text-danger-text')).toBe(true)
      expect(create()?.compareDocumentPosition(alert as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      act(() => {
        create()?.click()
      })
      expect(container.querySelector('[role=alert]')).toBeNull()
      await act(async () => {
        finish({ saved: true })
        await Promise.resolve()
      })
    })

    it('shows the alert for a rejected promise and a throw', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw({ onCreate: () => Promise.reject(new Error('x')) })
      await act(async () => {
        create()?.click()
        await Promise.resolve()
      })
      expect(container.querySelector('[role=alert]')?.textContent).toBe(
        'The entity is not created. The workbench failed to apply the change.',
      )
      draw({
        onCreate: () => {
          throw new Error('y')
        },
      })
      act(() => {
        create()?.click()
      })
      expect(container.querySelector('[role=alert]')?.textContent).toBe(
        'The entity is not created. The workbench failed to apply the change.',
      )
      spy.mockRestore()
    })

    it('shows the alert below the button in the zero state', async () => {
      draw({ items: [], onCreate: () => Promise.resolve({ saved: false, reason: 'No.' }) })
      await act(async () => {
        create()?.click()
        await Promise.resolve()
      })
      expect(container.querySelector('[role=alert]')?.textContent).toBe('The entity is not created. No.')
    })
    it('shows the first state waiting of the style guide', () => {
      draw({ onCreate: () => Promise.resolve({ saved: true }), initialCreate: { state: 'waiting' } })
      expect(create()?.getAttribute('aria-busy')).toBe('true')
    })

    it('shows the first state refused of the style guide', () => {
      draw({
        onCreate: () => Promise.resolve({ saved: true }),
        initialCreate: { state: 'refused', reason: 'The ID is in use.' },
      })
      expect(container.querySelector('[role=alert]')?.textContent).toBe('The entity is not created. The ID is in use.')
    })
  })

  describe('the filter', () => {
    const many: EntityListItem[] = Array.from({ length: 30 }, (_, index) => ({
      id: `e_${String(index).padStart(8, '0')}-aaaa`,
      name: [3, 11, 20].includes(index) ? `Coin ${index}` : `Door ${index}`,
      shortId: `e_${String(index).padStart(8, '0')}`,
      enabled: true,
    }))
    const box = () => container.querySelector<HTMLInputElement>('input[type=search]')
    const type = (text: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      act(() => {
        setter?.call(box(), text)
        box()?.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    const names = () => buttons().map((button) => button.querySelector('[data-entity-name]')?.textContent)
    const count = () => container.querySelector('nav > div > span:nth-child(2)')?.textContent
    const status = () => container.querySelector('[role=status]')?.textContent

    it('shows a box named Filter entities below the title row', () => {
      draw({ items: many })
      expect(box()?.getAttribute('aria-label')).toBe('Filter entities')
      expect(count()).toBe('30')
      expect(status()).toBe('')
    })

    it('shows the matched rows, the count, and the status', () => {
      draw({ items: many })
      type('coin')
      expect(names()).toEqual(['Coin 3', 'Coin 11', 'Coin 20'])
      expect(count()).toBe('3 of 30')
      expect(status()).toBe('3 of 30 entities shown')
    })

    it('uses the terms of an item when it has them', () => {
      draw({ items: [{ ...many[0], terms: ['Hidden word'] }, many[1]] })
      type('hidden')
      expect(names()).toEqual(['Door 0'])
    })

    it('shows a message and no list when no row matches', () => {
      draw({ items: many })
      type('zzz')
      expect(container.querySelector('ul')).toBeNull()
      expect(container.textContent).toContain('No entity matches the filter.')
      expect(count()).toBe('0 of 30')
    })

    it('clears the text and shows each row again', () => {
      draw({ items: many })
      type('coin')
      const clear = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Clear filter')
      act(() => {
        clear?.click()
      })
      expect(buttons()).toHaveLength(30)
      expect(count()).toBe('30')
      expect(document.activeElement).toBe(box())
    })

    it('has no box with no item', () => {
      draw({ items: [] })
      expect(box()).toBeNull()
    })

    it('keeps aria-current of a selected row that is hidden, then shown again', () => {
      draw({ items: many, selected: many[3].id })
      type('door')
      expect(buttons().some((button) => button.getAttribute('aria-current') === 'true')).toBe(false)
      type('')
      expect(buttons().filter((button) => button.getAttribute('aria-current') === 'true')).toHaveLength(1)
    })

    it('follows the items: a new match shows and the count changes', () => {
      draw({ items: many.slice(0, 21) })
      type('coin')
      expect(count()).toBe('3 of 21')
      draw({ items: [...many.slice(0, 21), { ...many[21], name: 'Coin 21' }] })
      expect(names()).toHaveLength(4)
      expect(count()).toBe('4 of 22')
    })

    it('starts with initialFilter and gives the box to filterRef', () => {
      const ref = { current: null as HTMLInputElement | null }
      draw({ items: many, initialFilter: 'coin', filterRef: ref })
      expect(box()?.value).toBe('coin')
      expect(ref.current).toBe(box())
    })
  })

  describe('the mark of a problem', () => {
    it('shows the badge Error or Warning before Script error, and puts the text in the name', () => {
      draw({
        items: [
          { ...items[0], problem: 'error', scriptError: true },
          { ...items[1], problem: 'warning' },
        ],
      })
      expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual([
        'Color, Counter',
        'Error',
        'Script error',
        'e_99969ed3',
      ])
      expect(buttons()[0]?.textContent).toContain('Error')
      expect(buttons()[1]?.textContent).toContain('Warning')
    })

    it('shows no badge for an item with no problem', () => {
      draw()
      expect(leaves(buttons()[0]).map((span) => span.textContent)).toEqual(['Color, Counter', 'e_99969ed3'])
    })
  })

  describe('the menu and the keys', () => {
    const three: EntityListItem[] = [
      ...items,
      { id: 'e_7a7a7a7a-cccc', name: 'Door', shortId: 'e_7a7a7a7a', enabled: true },
    ]
    const makeActions = () => ({ duplicate: vi.fn(), remove: vi.fn(), addComponent: vi.fn() })
    const row = (index: number) => container.querySelector<HTMLElement>(`[data-entity-row="${three[index].id}"]`)!
    const menu = () => document.querySelector<HTMLElement>('[role="menu"]')
    const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))

    const settle = async () => {
      await act(async () => {
        for (let frame = 0; frame < 6; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      })
    }
    const fire = (element: Element, event: Event) => {
      let notPrevented = true
      act(() => {
        notPrevented = element.dispatchEvent(event)
      })
      return !notPrevented
    }
    const key = (element: Element, init: KeyboardEventInit) =>
      fire(element, new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    const rightClick = (element: Element) =>
      fire(
        element,
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 30 }),
      )
    const press = (element: Element) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    const focusRow = (index: number) => {
      act(() => {
        row(index).focus()
      })
    }
    const drawThree = (props: Partial<EntityListProps> = {}) => {
      const actions = makeActions()
      const onSelect = vi.fn()
      draw({ items: three, actions, onSelect, ...props })
      return { actions, onSelect }
    }

    it.each([
      ['a right click', (target: Element) => rightClick(target)],
      ['Shift+F10', (target: Element) => key(target, { key: 'F10', shiftKey: true })],
      ['the menu key', (target: Element) => key(target, { key: 'ContextMenu' })],
    ])('%s selects the row and opens the menu with its name and three items', async (_name, open) => {
      const { onSelect } = drawThree()
      focusRow(1)
      open(row(1))
      await settle()
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(three[1].id)
      const element = menu()
      expect(
        element?.getAttribute('aria-label') ??
          document.getElementById(element?.getAttribute('aria-labelledby') ?? '')?.textContent,
      ).toBe('Actions of Switch e_5f0c1d2e')
      expect(menuItems().map((item) => item.textContent)).toEqual(['DuplicateCtrl+D', 'RemoveDelete', 'Add component'])
    })

    it('returns the focus to the row with Escape and calls no action', async () => {
      const { actions } = drawThree()
      focusRow(2)
      key(row(2), { key: 'F10', shiftKey: true })
      await settle()
      key(document.activeElement as Element, { key: 'Escape' })
      await settle()
      expect(menu()).toBeNull()
      expect(document.activeElement).toBe(row(2))
      expect(actions.duplicate).not.toHaveBeenCalled()
      expect(actions.remove).not.toHaveBeenCalled()
      expect(actions.addComponent).not.toHaveBeenCalled()
    })

    it.each([
      ['Duplicate', 'duplicate'],
      ['Remove', 'remove'],
      ['Add component', 'addComponent'],
    ] as const)('calls the action of the item %s with the ID of the row', async (label, name) => {
      const { actions } = drawThree()
      rightClick(row(1))
      await settle()
      press(menuItems().find((item) => item.textContent.startsWith(label))!)
      await settle()
      expect(actions[name]).toHaveBeenCalledExactlyOnceWith(three[1].id)
      for (const other of Object.keys(actions).filter((each) => each !== name)) {
        expect(actions[other as keyof typeof actions]).not.toHaveBeenCalled()
      }
    })

    it('keeps the menu closed and does not prevent the menu of the web browser with no actions', async () => {
      const { onSelect } = drawThree({ actions: undefined })
      expect(rightClick(row(0))).toBe(false)
      expect(key(row(0), { key: 'F10', shiftKey: true })).toBe(false)
      await settle()
      expect(menu()).toBeNull()
      expect(onSelect).not.toHaveBeenCalled()
    })

    it('does nothing for Delete and Ctrl+D with no actions', () => {
      const { onSelect } = drawThree({ actions: undefined })
      focusRow(0)
      expect(key(row(0), { key: 'Delete' })).toBe(false)
      expect(key(row(0), { key: 'd', ctrlKey: true })).toBe(false)
      expect(onSelect).not.toHaveBeenCalled()
    })

    it.each([
      ['ArrowDown', 0, 1],
      ['ArrowDown', 1, 2],
      ['ArrowUp', 2, 1],
      ['ArrowUp', 1, 0],
      ['End', 0, 2],
      ['Home', 2, 0],
    ])('%s on row %i selects and focuses row %i', (name, from, to) => {
      const { onSelect } = drawThree()
      focusRow(from)
      expect(key(row(from), { key: name })).toBe(true)
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(three[to].id)
      expect(document.activeElement).toBe(row(to))
    })

    it.each([
      ['ArrowDown', 2],
      ['ArrowUp', 0],
    ])('%s on the edge row does not wrap and selects nothing', (name, from) => {
      const { onSelect } = drawThree()
      focusRow(from)
      key(row(from), { key: name })
      expect(onSelect).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(row(from))
    })

    it('moves over the rows that the filter shows', () => {
      const { onSelect } = drawThree()
      const box = container.querySelector<HTMLInputElement>('input[type=search]')!
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      act(() => {
        setter?.call(box, 'o')
        box.dispatchEvent(new Event('input', { bubbles: true }))
      })
      // "Switch" holds no "o": the rows are Color, Counter and Door
      expect(buttons()).toHaveLength(2)
      focusRow(0)
      key(row(0), { key: 'ArrowDown' })
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(three[2].id)
    })

    it('calls remove with the ID for Delete, and selects the row first', () => {
      const { actions, onSelect } = drawThree()
      focusRow(1)
      key(row(1), { key: 'Delete' })
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(three[1].id)
      expect(actions.remove).toHaveBeenCalledExactlyOnceWith(three[1].id)
    })

    it('calls duplicate with the ID for Ctrl+D, and prevents the default action', () => {
      const { actions, onSelect } = drawThree()
      focusRow(1)
      expect(key(row(1), { key: 'd', ctrlKey: true })).toBe(true)
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(three[1].id)
      expect(actions.duplicate).toHaveBeenCalledExactlyOnceWith(three[1].id)
    })

    it.each([
      ['Alt+Ctrl+D', { key: 'd', ctrlKey: true, altKey: true }],
      ['Meta+Ctrl+D', { key: 'd', ctrlKey: true, metaKey: true }],
      ['D alone', { key: 'd' }],
    ])('does not duplicate for %s', (_name, init) => {
      const { actions } = drawThree()
      focusRow(1)
      expect(key(row(1), init)).toBe(false)
      expect(actions.duplicate).not.toHaveBeenCalled()
    })

    it('keeps Enter and Space as the click of the button', () => {
      const { onSelect, actions } = drawThree()
      focusRow(1)
      expect(key(row(1), { key: 'Enter' })).toBe(false)
      expect(key(row(1), { key: ' ' })).toBe(false)
      expect(onSelect).not.toHaveBeenCalled()
      expect(actions.remove).not.toHaveBeenCalled()
    })

    it('does not act on a key from the filter box', () => {
      const { onSelect, actions } = drawThree()
      const box = container.querySelector<HTMLInputElement>('input[type=search]')!
      act(() => {
        box.focus()
      })
      for (const init of [{ key: 'ArrowDown' }, { key: 'Delete' }, { key: 'End' }, { key: 'd', ctrlKey: true }]) {
        expect(key(box, init)).toBe(false)
      }
      expect(onSelect).not.toHaveBeenCalled()
      expect(actions.remove).not.toHaveBeenCalled()
      expect(actions.duplicate).not.toHaveBeenCalled()
    })

    it('holds the menu of the row menuOpen open', async () => {
      drawThree({ menuOpen: three[1].id })
      await settle()
      expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1)
      expect(menuItems()).toHaveLength(3)
    })
  })
})
