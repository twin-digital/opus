import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, pressKey, typeInto } from '../test/secrets-dom.js'
import { pressElement } from '../test/press.js'
import { ComponentTypeList } from './ComponentTypeList.js'
import type { NewType } from './NewTypeForm.js'
import type { LooseFile, TypeRow } from './type-list.js'

const row = (id: string, label: string, extra: Partial<TypeRow> = {}): TypeRow => ({
  id,
  label,
  uses: { entities: 0, assets: 0 },
  script: false,
  view: false,
  ...extra,
})
const rows: TypeRow[] = [
  row('ct_coin', 'Coin', { uses: { entities: 4, assets: 0 }, script: true, view: true }),
  row('ct_image', 'Image', { uses: { entities: 2, assets: 1 } }),
  row('ct_position', 'Position'),
]
const loose: LooseFile[] = [
  { kind: 'script', file: 'Orphan.ts', sidecar: 'scripts/Orphan.script.json' },
  { kind: 'view', file: 'Broken.tsx', sidecar: 'views/Broken.view.json' },
]
const newType: NewType = { create: () => Promise.resolve({ ok: true }), labelError: () => undefined }

describe('ComponentTypeList', () => {
  const view = useRender()
  const draw = (props: Partial<Parameters<typeof ComponentTypeList>[0]> = {}) => {
    view.draw(<ComponentTypeList rows={rows} loose={[]} newType={newType} {...props} />)
  }
  const buttons = () => Array.from(view.container.querySelectorAll<HTMLButtonElement>('button[data-type-row]'))
  const byId = (id: string) => view.container.querySelector<HTMLButtonElement>(`[data-type-row="${id}"]`)!
  const key = (target: HTMLElement, name: string) => {
    target.focus()
    pressKey(target, name)
  }

  it('shows the title row with the count of the rows', () => {
    draw()
    expect(view.container.textContent).toContain('Component types')
    expect(view.container.querySelector('[data-type-count]')?.textContent).toBe('3')
  })

  it('shows the rows with their label, uses, and badges', () => {
    draw()
    const list = view.container.querySelector('ul[aria-label="Component types"]')
    expect(list).not.toBeNull()
    expect(buttons().map((button) => button.textContent)).toEqual([
      'CoinScriptView4 entities',
      'Image2 entities and 1 asset',
      'Position0 entities',
    ])
    expect(byId('ct_image').querySelector('[data-type-badges]')).toBeNull()
    expect(byId('ct_coin').hasAttribute('aria-current')).toBe(false)
  })

  it('shows no loose files in the group when there are none', () => {
    draw()
    expect(view.container.querySelector('[data-loose-files]')).toBeNull()
  })

  it('shows the zero state with no row', () => {
    draw({ rows: [] })
    expect(view.container.textContent).toContain('No component types yet.')
    expect(view.container.querySelector('[data-type-count]')?.textContent).toBe('0')
    expect(view.container.querySelector('ul[aria-label="Component types"]')).toBeNull()
  })

  it('shows the group with the loose files and no button for an item', () => {
    draw({ loose })
    const group = view.container.querySelector('[data-loose-files]')!
    expect(group.textContent).toContain('No component type')
    expect(group.textContent).toContain('The sidecar of each file names no component type of the model.')
    const items = Array.from(group.querySelectorAll('ul[aria-label="No component type"] li'))
    expect(items.map((item) => item.textContent)).toEqual(['Orphan.tsScript', 'Broken.tsxView'])
    expect(group.querySelector('button')).toBeNull()
    expect(view.container.querySelector('[data-type-count]')?.textContent).toBe('3')
  })

  it('calls onOpen with the ID on a click, and lets Enter reach the native button', () => {
    const onOpen = vi.fn()
    draw({ onOpen })
    pressElement(byId('ct_image'))
    expect(onOpen).toHaveBeenCalledWith('ct_image')
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    act(() => {
      byId('ct_image').dispatchEvent(enter)
    })
    expect(enter.defaultPrevented).toBe(false)
  })

  it('does nothing on a click with no onOpen', () => {
    draw()
    expect(() => {
      pressElement(byId('ct_coin'))
    }).not.toThrow()
  })

  it('gives the first row the tab stop', () => {
    draw()
    expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1, -1])
  })

  it('moves the focus with the arrow keys, Home, and End, with no wrap', () => {
    draw()
    key(byId('ct_coin'), 'ArrowUp')
    expect(document.activeElement).toBe(byId('ct_coin'))
    key(byId('ct_coin'), 'ArrowDown')
    expect(document.activeElement).toBe(byId('ct_image'))
    key(byId('ct_image'), 'End')
    expect(document.activeElement).toBe(byId('ct_position'))
    key(byId('ct_position'), 'ArrowDown')
    expect(document.activeElement).toBe(byId('ct_position'))
    key(byId('ct_position'), 'ArrowUp')
    expect(document.activeElement).toBe(byId('ct_image'))
    key(byId('ct_image'), 'Home')
    expect(document.activeElement).toBe(byId('ct_coin'))
  })

  it('prevents the default of the keys that it handles only', () => {
    draw()
    const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    act(() => {
      byId('ct_coin').dispatchEvent(down)
      byId('ct_coin').dispatchEvent(other)
    })
    expect(down.defaultPrevented).toBe(true)
    expect(other.defaultPrevented).toBe(false)
  })

  it('moves the tab stop with the focus', () => {
    draw()
    act(() => {
      byId('ct_image').focus()
    })
    expect(buttons().map((button) => button.tabIndex)).toEqual([-1, 0, -1])
  })

  it('gives the first row the tab stop when the row of the tab stop is gone', () => {
    draw()
    act(() => {
      byId('ct_position').focus()
    })
    expect(byId('ct_position').tabIndex).toBe(0)
    draw({ rows: rows.slice(0, 2) })
    expect(buttons().map((button) => button.tabIndex)).toEqual([0, -1])
  })

  it('shows 50 rows with one tab stop', () => {
    const many = Array.from({ length: 50 }, (_, index) =>
      row(`ct_${String(index).padStart(2, '0')}`, `Type ${String(index)}`),
    )
    draw({ rows: many })
    expect(buttons()).toHaveLength(50)
    expect(buttons().filter((button) => button.tabIndex === 0)).toHaveLength(1)
    expect(view.container.querySelector('[data-type-count]')?.textContent).toBe('50')
  })

  it('disables New component type with no newType', () => {
    draw({ newType: undefined })
    expect(buttonOf(view.container, 'New component type')?.disabled).toBe(true)
  })

  it('enables New component type with a newType', () => {
    draw()
    expect(buttonOf(view.container, 'New component type')?.disabled).toBe(false)
  })
  describe('openNewType', () => {
    const labelBox = () => view.container.querySelector<HTMLInputElement>('form input')

    it('opens the form and focuses Label at a new value', () => {
      draw({ openNewType: 1 })
      expect(labelBox()).not.toBeNull()
      expect(document.activeElement).toBe(labelBox())
    })

    it('does nothing again for the same value', () => {
      draw({ openNewType: 1 })
      act(() => {
        pressElement(buttonOf(view.container, 'Cancel') as HTMLElement)
      })
      expect(labelBox()).toBeNull()
      draw({ openNewType: 1 })
      expect(labelBox()).toBeNull()
    })

    it('only focuses Label when the form is open, at the next value', () => {
      draw({ openNewType: 1 })
      typeInto(labelBox() as HTMLInputElement, 'Pla')
      ;(buttonOf(view.container, 'Create') as HTMLElement).focus()
      draw({ openNewType: 2 })
      expect(labelBox()?.value).toBe('Pla')
      expect(document.activeElement).toBe(labelBox())
    })

    it('does nothing with no newType', () => {
      draw({ newType: undefined, openNewType: 1 })
      expect(labelBox()).toBeNull()
    })
  })

  describe('the filter', () => {
    const box = () => view.container.querySelector<HTMLInputElement>('input[aria-label="Filter component types"]')
    const count = () => view.container.querySelector('[data-type-count]')?.textContent
    const status = () => view.container.querySelector('[role="status"]')?.textContent
    const type = (text: string) => {
      typeInto(box() as HTMLInputElement, text)
    }

    const withItem = [rows[0], rows[1], row('ct_item', 'Item')]

    it('has a box between New component type and the rows', () => {
      draw()
      const parts = Array.from(
        view.container.querySelectorAll('[data-type-count], [data-new-type], input[type="search"], [data-type-row]'),
      ).map((element) => (element.tagName === 'INPUT' ? 'box' : Object.keys((element as HTMLElement).dataset)[0]))
      expect(parts).toEqual(['typeCount', 'newType', 'box', 'typeRow', 'typeRow', 'typeRow'])
    })

    it('shows no box with no type', () => {
      draw({ rows: [] })
      expect(box()).toBeNull()
    })

    it('shows the matching rows, the count, and the status', () => {
      draw()
      type('co')
      expect(buttons().map((button) => button.dataset.typeRow)).toEqual(['ct_coin'])
      expect(count()).toBe('1 of 3')
      expect(status()).toBe('1 of 3 component types shown')
    })

    it('keeps upper case and lower case equal', () => {
      draw({ rows: [row('ct_health', 'Health bar'), ...rows] })
      type('HEALTH')
      expect(buttons().map((button) => button.dataset.typeRow)).toEqual(['ct_health'])
    })

    it('does not match the ID', () => {
      draw({ rows: [row('ct_9f3a7c21', 'Coin')] })
      type('ct_9f3')
      expect(buttons()).toHaveLength(0)
    })

    it('shows the message, 0 of 3, and no row with no match', () => {
      draw()
      type('zzz')
      expect(view.container.textContent).toContain('No component type matches the filter.')
      expect(count()).toBe('0 of 3')
      expect(buttons()).toHaveLength(0)
      expect(view.container.querySelector('ul[aria-label="Component types"]')).toBeNull()
    })

    it('clears with Clear filter, and keeps the focus in the box', () => {
      draw()
      type('co')
      pressElement(buttonOf(view.container, 'Clear filter') as Element)
      expect(buttons()).toHaveLength(3)
      expect(count()).toBe('3')
      expect(status()).toBe('')
      expect(document.activeElement).toBe(box())
    })

    it('clears with Escape', () => {
      draw()
      type('co')
      pressKey(box() as HTMLElement, 'Escape')
      expect(box()?.value).toBe('')
      expect(buttons()).toHaveLength(3)
    })

    it('shows the group No component type with a filter, outside the count', () => {
      draw({ loose })
      type('zzz')
      expect(view.container.querySelector('[data-loose-files]')?.textContent).toContain('Orphan.ts')
      expect(count()).toBe('0 of 3')
      const message = Array.from(view.container.querySelectorAll('p')).find((p) =>
        p.textContent.includes('No component type matches'),
      ) as Element
      expect(
        message.compareDocumentPosition(view.container.querySelector('[data-loose-files]') as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('follows the props while the text stays', () => {
      draw({ initialFilter: 'co' })
      expect(buttons()).toHaveLength(1)
      draw({ initialFilter: 'co', rows: [...rows, row('ct_stack', 'Coin stack')] })
      expect(buttons().map((button) => button.dataset.typeRow)).toEqual(['ct_coin', 'ct_stack'])
      expect(count()).toBe('2 of 4')
    })

    it('gives the tab stop to the first shown row when the filter hides its row', () => {
      draw({ rows: withItem })
      act(() => {
        byId('ct_coin').focus()
      })
      expect(byId('ct_coin').tabIndex).toBe(0)
      type('m')
      expect(buttons().map((button) => [button.dataset.typeRow, button.tabIndex])).toEqual([
        ['ct_image', 0],
        ['ct_item', -1],
      ])
    })

    it('moves with the arrow keys, Home, and End over the shown rows only', () => {
      draw({ rows: withItem })
      type('m')
      key(byId('ct_image'), 'ArrowDown')
      expect(document.activeElement).toBe(byId('ct_item'))
      key(byId('ct_item'), 'Home')
      expect(document.activeElement).toBe(byId('ct_image'))
      key(byId('ct_image'), 'End')
      expect(document.activeElement).toBe(byId('ct_item'))
      key(byId('ct_item'), 'ArrowDown')
      expect(document.activeElement).toBe(byId('ct_item'))
    })

    it('skips a hidden row with ArrowDown', () => {
      draw({ rows: [row('ct_a', 'Alpha'), row('ct_b', 'Beta'), row('ct_c', 'Alpine')] })
      type('al')
      key(byId('ct_a'), 'ArrowDown')
      expect(document.activeElement).toBe(byId('ct_c'))
    })

    it('opens the type of a shown row', () => {
      const onOpen = vi.fn()
      draw({ onOpen, initialFilter: 'co' })
      pressElement(byId('ct_coin'))
      expect(onOpen).toHaveBeenCalledExactlyOnceWith('ct_coin')
    })

    it('has no tab stop with no shown row', () => {
      draw({ initialFilter: 'zzz' })
      expect(view.container.querySelectorAll('[data-type-row]')).toHaveLength(0)
    })
  })
})
