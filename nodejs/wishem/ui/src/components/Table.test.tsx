import { describe, expect, it } from 'vitest'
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
})
