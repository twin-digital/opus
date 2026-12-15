import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EntityList, type EntityListItem, type EntityListProps } from './EntityList.js'
import type { ChangeOutcome } from './FieldRow.js'
import { keyDown, typeInto } from '../test/drive.js'

const COIN = 'e_99969ed3-aaaa'
const DOOR = 'e_5f0c1d2e-bbbb'
const items: EntityListItem[] = [
  { id: COIN, name: 'Gold coin', storedName: 'Gold coin', shortId: 'e_99969ed3', enabled: true },
  { id: DOOR, name: 'Door', shortId: 'e_5f0c1d2e', enabled: true },
]

describe('EntityList rename', () => {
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

  const saved = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })
  const draw = (props: Partial<EntityListProps> = {}) => {
    act(() => {
      root.render(<EntityList items={items} onSelect={() => undefined} onRename={saved} {...props} />)
    })
  }
  const row = (id: string) => container.querySelector<HTMLElement>(`[data-entity-row="${id}"]`)
  const box = () => container.querySelector<HTMLInputElement>('input[aria-label^="Name of"]')
  const alert = () => container.querySelector('[role="alert"]')?.textContent
  const f2 = (id: string) => {
    act(() => {
      row(id)?.focus()
    })
    keyDown(row(id) as Element, 'F2')
  }
  const flush = async () => {
    await act(async () => {
      await Promise.resolve()
    })
  }
  const held = () => {
    const ends: ((outcome: ChangeOutcome) => void)[] = []
    const onRename = vi.fn(
      (_id: string, _name: string) =>
        new Promise<ChangeOutcome>((resolve) => {
          ends.push(resolve)
        }),
    )
    const end = async (outcome: ChangeOutcome) => {
      await act(async () => {
        ends.shift()?.(outcome)
        await Promise.resolve()
      })
    }
    return { onRename, end }
  }

  describe('opening', () => {
    it('opens on F2 with the stored name, selected, named `Name of <text>`, and focused', () => {
      draw()
      f2(COIN)
      const input = box()
      expect(input?.getAttribute('aria-label')).toBe('Name of Gold coin')
      expect(input?.value).toBe('Gold coin')
      expect([input?.selectionStart, input?.selectionEnd]).toEqual([0, 9])
      expect(document.activeElement).toBe(input)
      expect(row(COIN)).toBeNull()
    })

    it('opens empty with the text of the entity as placeholder when it has no name', () => {
      draw()
      f2(DOOR)
      expect(box()?.value).toBe('')
      expect(box()?.placeholder).toBe('Door')
      expect(box()?.getAttribute('aria-label')).toBe('Name of Door')
    })

    it('opens on a double click, and selects the entity', () => {
      const onSelect = vi.fn()
      draw({ onSelect })
      act(() => {
        row(COIN)?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
        row(COIN)?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
        row(COIN)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(onSelect).toHaveBeenCalledWith(COIN)
      expect(box()?.value).toBe('Gold coin')
    })

    it('does nothing on F2 and a double click with no onRename', () => {
      draw({ onRename: undefined })
      f2(COIN)
      act(() => {
        row(COIN)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(box()).toBeNull()
      expect(row(COIN)).not.toBeNull()
    })

    it('starts in the state of initialRename', () => {
      draw({ initialRename: { entity: DOOR, state: 'not-saved', draft: 'Bad', reason: 'No.' } })
      expect(box()?.value).toBe('Bad')
      expect(alert()).toBe('The name is not saved. No.')
    })
  })

  describe('saving', () => {
    it('sends one name on Enter with the trimmed text, and the focus returns to the row', async () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(DOOR)
      typeInto(box() as HTMLInputElement, '  Gate  ')
      keyDown(box() as Element, 'Enter')
      await flush()
      expect(onRename).toHaveBeenCalledExactlyOnceWith(DOOR, 'Gate')
      expect(box()).toBeNull()
      expect(document.activeElement).toBe(row(DOOR))
    })

    it('sends the empty text of a named entity', async () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(COIN)
      typeInto(box() as HTMLInputElement, '')
      keyDown(box() as Element, 'Enter')
      await flush()
      expect(onRename).toHaveBeenCalledExactlyOnceWith(COIN, '')
    })

    it('sends nothing for the same text or for an empty text with no name, and closes', () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(COIN)
      typeInto(box() as HTMLInputElement, ' Gold coin ')
      keyDown(box() as Element, 'Enter')
      expect(box()).toBeNull()
      f2(DOOR)
      keyDown(box() as Element, 'Enter')
      expect(box()).toBeNull()
      expect(onRename).not.toHaveBeenCalled()
    })

    it('commits on a blur', async () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(DOOR)
      typeInto(box() as HTMLInputElement, 'Gate')
      act(() => {
        box()?.blur()
      })
      await flush()
      expect(onRename).toHaveBeenCalledExactlyOnceWith(DOOR, 'Gate')
    })

    it('is read-only with Saving, and a second Enter sends nothing', async () => {
      const { onRename, end } = held()
      draw({ onRename })
      f2(DOOR)
      typeInto(box() as HTMLInputElement, 'Gate')
      keyDown(box() as Element, 'Enter')
      expect(box()?.readOnly).toBe(true)
      expect(box()?.getAttribute('aria-busy')).toBe('true')
      expect(container.textContent).toContain('Saving')
      keyDown(box() as Element, 'Enter')
      expect(onRename).toHaveBeenCalledTimes(1)
      await end({ saved: true })
      expect(box()).toBeNull()
    })

    it('keeps the box and the text with the alert after a refusal, and sends again on Enter', async () => {
      const { onRename, end } = held()
      draw({ onRename })
      f2(DOOR)
      typeInto(box() as HTMLInputElement, 'Gate')
      keyDown(box() as Element, 'Enter')
      await end({ saved: false, reason: 'The type Name has no field.' })
      expect(alert()).toBe('The name is not saved. The type Name has no field.')
      expect(box()?.value).toBe('Gate')
      expect(box()?.readOnly).toBe(false)
      keyDown(box() as Element, 'Enter')
      expect(onRename).toHaveBeenCalledTimes(2)
      await end({ saved: true })
      expect(alert()).toBeUndefined()
    })

    it('shows a failure text when the send throws', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw({ onRename: () => Promise.reject(new Error('x')) })
      f2(DOOR)
      typeInto(box() as HTMLInputElement, 'Gate')
      keyDown(box() as Element, 'Enter')
      await flush()
      expect(alert()).toBe('The name is not saved. The workbench failed to apply the change.')
      spy.mockRestore()
    })
  })

  describe('Escape and keys', () => {
    it('closes with no input on Escape and focuses the row', () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(COIN)
      typeInto(box() as HTMLInputElement, 'Silver coin')
      keyDown(box() as Element, 'Escape')
      expect(box()).toBeNull()
      expect(onRename).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(row(COIN))
    })

    it('does not commit on the blur after Escape', () => {
      const onRename = vi.fn(saved)
      draw({ onRename })
      f2(COIN)
      typeInto(box() as HTMLInputElement, 'Silver coin')
      keyDown(box() as Element, 'Escape')
      expect(onRename).not.toHaveBeenCalled()
    })

    it('keeps Delete, the arrows, and Ctrl+D in the box', () => {
      const actions = { duplicate: vi.fn(), remove: vi.fn(), addComponent: vi.fn() }
      const onSelect = vi.fn()
      draw({ actions, onSelect })
      f2(COIN)
      onSelect.mockClear()
      for (const init of [{ key: 'Delete' }, { key: 'ArrowDown' }, { key: 'End' }, { key: 'd', ctrlKey: true }]) {
        act(() => {
          box()?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
        })
      }
      expect(actions.remove).not.toHaveBeenCalled()
      expect(actions.duplicate).not.toHaveBeenCalled()
      expect(onSelect).not.toHaveBeenCalled()
      expect(box()).not.toBeNull()
    })

    it('stops a key at the box for a handler above the list', () => {
      const above = vi.fn()
      document.body.addEventListener('keydown', above)
      draw()
      f2(COIN)
      above.mockClear()
      keyDown(box() as Element, 'x')
      document.body.removeEventListener('keydown', above)
      expect(above).not.toHaveBeenCalled()
    })
  })
})
