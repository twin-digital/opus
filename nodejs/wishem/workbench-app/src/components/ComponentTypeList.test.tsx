import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, pressKey } from '../test/secrets-dom.js'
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
})
