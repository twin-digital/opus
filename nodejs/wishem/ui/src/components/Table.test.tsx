import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Table, type TableColumn, type TableRow } from './Table.js'

const columns: TableColumn[] = [
  { id: 'name', header: 'Name', width: '7rem' },
  { id: 'note', header: 'Note' },
  { id: 'size', header: 'Size', width: '5rem' },
]

const rows: TableRow[] = [
  { key: 'b', cells: { name: 'Beta', note: 'Second', size: '2' } },
  { key: 'a', cells: { name: 'Alpha', note: 'First', size: '1' } },
]

describe('Table', () => {
  const view = useRender()
  const region = () => view.container.querySelector<HTMLElement>('[role="region"]')

  it('draws a table with its name and one header cell for each column', () => {
    view.draw(<Table label='Items' columns={columns} rows={rows} empty='None.' />)
    const table = view.container.querySelector('table')
    expect(region()?.getAttribute('aria-label')).toBe('Items')
    expect(table).not.toBeNull()
    const headers = Array.from(view.container.querySelectorAll('th'))
    expect(headers.map((header) => header.textContent)).toEqual(['Name', 'Note', 'Size'])
    expect(headers.every((header) => header.getAttribute('scope') === 'col')).toBe(true)
  })

  it('names the table by the region label', () => {
    view.draw(<Table label='Items' columns={columns} rows={rows} empty='None.' />)
    const table = view.container.querySelector('table')
    expect(table?.getAttribute('aria-label')).toBe('Items')
  })

  it('draws the rows in the order that the caller gives', () => {
    view.draw(<Table label='Items' columns={columns} rows={rows} empty='None.' />)
    const body = Array.from(view.container.querySelectorAll('tbody tr'))
    expect(body.map((row) => Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent))).toEqual([
      ['Beta', 'Second', '2'],
      ['Alpha', 'First', '1'],
    ])
  })

  it('shows the empty text and no table when there is no row', () => {
    view.draw(<Table label='Items' columns={columns} rows={[]} empty={<p>None.</p>} />)
    expect(view.container.textContent).toBe('None.')
    expect(view.container.querySelector('table')).toBeNull()
    expect(region()).toBeNull()
  })

  it('puts the region in the focus order', () => {
    view.draw(<Table label='Items' columns={columns} rows={rows} empty='None.' />)
    expect(region()?.tabIndex).toBe(0)
    expect(region()?.className).toContain('overflow-x-auto')
  })

  it('sets the width of each column with a colgroup, and leaves a column with no width open', () => {
    view.draw(<Table label='Items' columns={columns} rows={rows} empty='None.' />)
    const cols = Array.from(view.container.querySelectorAll<HTMLElement>('colgroup > col'))
    expect(cols.map((col) => col.style.width)).toEqual(['7rem', '', '5rem'])
  })

  it('leaves a cell that the row does not give empty', () => {
    view.draw(<Table label='Items' columns={columns} rows={[{ key: 'x', cells: { name: 'Only' } }]} empty='None.' />)
    const cells = Array.from(view.container.querySelectorAll('td'))
    expect(cells.map((cell) => cell.textContent)).toEqual(['Only', '', ''])
  })

  describe('with selection', () => {
    const three: TableRow[] = [
      { key: 'a', cells: { name: 'Alpha', note: 'First', size: '1' } },
      { key: 'b', cells: { name: 'Beta', note: 'Second', size: '2' } },
      { key: 'c', cells: { name: 'Gamma', note: 'Third', size: '3' } },
    ]
    const bodyRows = () => Array.from(view.container.querySelectorAll<HTMLElement>('tbody tr'))
    const press = (element: Element | undefined, key: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      })
    }
    const drawSelectable = (selected?: string, onActivate: (key: string) => void = () => undefined) => {
      view.draw(
        <Table label='Items' columns={columns} rows={three} empty='None.' selection={{ selected, onActivate }} />,
      )
    }

    it('makes the table a read-only grid', () => {
      drawSelectable()
      const table = view.container.querySelector('table')
      expect(table?.getAttribute('role')).toBe('grid')
      expect(table?.getAttribute('aria-readonly')).toBe('true')
    })

    it('keeps the role of the table when there is no selection', () => {
      view.draw(<Table label='Items' columns={columns} rows={three} empty='None.' />)
      const table = view.container.querySelector('table')
      expect(table?.hasAttribute('role')).toBe(false)
      expect(table?.hasAttribute('aria-readonly')).toBe(false)
      expect(bodyRows().some((row) => row.hasAttribute('aria-selected') || row.hasAttribute('tabindex'))).toBe(false)
    })

    it('sets aria-selected on each row', () => {
      drawSelectable('b')
      expect(bodyRows().map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    })

    it('puts the region out of the focus order', () => {
      drawSelectable('b')
      expect(region()?.hasAttribute('tabindex')).toBe(false)
    })

    it('gives the focus order 0 to the selected row, else to the first row', () => {
      drawSelectable('c')
      expect(bodyRows().map((row) => row.tabIndex)).toEqual([-1, -1, 0])
      drawSelectable(undefined)
      expect(bodyRows().map((row) => row.tabIndex)).toEqual([0, -1, -1])
      drawSelectable('gone')
      expect(bodyRows().map((row) => row.tabIndex)).toEqual([0, -1, -1])
    })

    it('moves the focus with Down, Up, End, and Home, and does not activate', () => {
      const onActivate = vi.fn()
      drawSelectable('a', onActivate)
      const rowsNow = bodyRows()
      rowsNow[0]?.focus()
      press(document.activeElement ?? undefined, 'ArrowDown')
      expect(document.activeElement).toBe(bodyRows()[1])
      expect(bodyRows().map((row) => row.tabIndex)).toEqual([-1, 0, -1])
      press(document.activeElement ?? undefined, 'ArrowDown')
      expect(document.activeElement).toBe(bodyRows()[2])
      press(document.activeElement ?? undefined, 'ArrowDown')
      expect(document.activeElement).toBe(bodyRows()[2])
      press(document.activeElement ?? undefined, 'ArrowUp')
      expect(document.activeElement).toBe(bodyRows()[1])
      press(document.activeElement ?? undefined, 'Home')
      expect(document.activeElement).toBe(bodyRows()[0])
      press(document.activeElement ?? undefined, 'ArrowUp')
      expect(document.activeElement).toBe(bodyRows()[0])
      press(document.activeElement ?? undefined, 'End')
      expect(document.activeElement).toBe(bodyRows()[2])
      expect(onActivate).not.toHaveBeenCalled()
      expect(bodyRows().map((row) => row.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    })

    it('activates the row with Enter and with Space', () => {
      const onActivate = vi.fn()
      drawSelectable(undefined, onActivate)
      bodyRows()[1]?.focus()
      press(bodyRows()[1], 'Enter')
      press(bodyRows()[1], ' ')
      expect(onActivate.mock.calls).toEqual([['b'], ['b']])
    })

    it('activates the row with a click', () => {
      const onActivate = vi.fn()
      drawSelectable(undefined, onActivate)
      const cell = bodyRows()[2]?.querySelector('td')
      act(() => {
        cell?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      })
      expect(onActivate.mock.calls).toEqual([['c']])
    })

    it('does not activate when the click ends a drag that selected text', () => {
      const onActivate = vi.fn()
      drawSelectable(undefined, onActivate)
      const cell = bodyRows()[2]?.querySelector('td')
      const range = document.createRange()
      range.selectNodeContents(cell as Node)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      act(() => {
        cell?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      })
      window.getSelection()?.removeAllRanges()
      expect(onActivate).not.toHaveBeenCalled()
    })

    it('scrolls the region by 40 pixels with Right and Left', () => {
      drawSelectable('a')
      const box = region()
      expect(box).not.toBeNull()
      press(bodyRows()[0], 'ArrowRight')
      expect(box?.scrollLeft).toBe(40)
      press(bodyRows()[0], 'ArrowRight')
      expect(box?.scrollLeft).toBe(80)
      press(bodyRows()[0], 'ArrowLeft')
      expect(box?.scrollLeft).toBe(40)
    })

    it('follows the guide: Tab reaches the first row, Down, Down, Up, Enter, and Tab leaves', () => {
      const onActivate = vi.fn()
      view.draw(
        <>
          <button type='button'>before</button>
          <Table label='Items' columns={columns} rows={three} empty='None.' selection={{ onActivate }} />
          <button type='button'>after</button>
        </>,
      )
      const tabbable = Array.from(view.container.querySelectorAll<HTMLElement>('button, [tabindex]')).filter(
        (element) => element.tabIndex >= 0,
      )
      expect(tabbable.map((element) => element.textContent.slice(0, 5))).toEqual(['befor', 'Alpha', 'after'])
      bodyRows()[0]?.focus()
      press(document.activeElement ?? undefined, 'ArrowDown')
      press(document.activeElement ?? undefined, 'ArrowDown')
      press(document.activeElement ?? undefined, 'ArrowUp')
      press(document.activeElement ?? undefined, 'Enter')
      expect(onActivate.mock.calls).toEqual([['b']])
    })
  })
})
