import type { ReactElement, ReactNode } from 'react'

export interface TableColumn {
  id: string
  header: string
  /**
   * A CSS length, for example `7rem`. No value: the column takes the rest.
   */
  width?: string
}

export interface TableRow {
  key: string
  cells: Readonly<Record<string, ReactNode>>
}

export interface TableProps {
  /**
   * The name of the region and of the table.
   */
  label: string
  columns: readonly TableColumn[]
  rows: readonly TableRow[]
  /**
   * Shows in place of the table when `rows` is empty.
   */
  empty: ReactNode
}

const regionClass = [
  'overflow-x-auto',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

const headerClass =
  'border-b border-line py-1.5 pr-3 text-left font-mono text-label font-medium text-fg-muted uppercase'

const cellClass = 'border-b border-line py-1.5 pr-3 align-top text-ui text-fg'

/**
 * A table in a region that scrolls across when the table is wider than its container. The region takes the focus, so
 * that the arrow keys scroll it. The columns have fixed widths, and a long text wraps in its cell. With no row, the
 * table shows `empty` and nothing else.
 */
export const Table = ({ label, columns, rows, empty }: TableProps): ReactElement => {
  if (rows.length === 0) {
    return <>{empty}</>
  }
  return (
    <div role='region' aria-label={label} tabIndex={0} className={regionClass}>
      <table aria-label={label} className='w-full min-w-[40rem] table-fixed border-collapse'>
        <colgroup>
          {columns.map((column) => (
            <col key={column.id} style={column.width === undefined ? undefined : { width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.id} scope='col' className={headerClass}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {columns.map((column) => (
                <td key={column.id} className={cellClass}>
                  {row.cells[column.id]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
