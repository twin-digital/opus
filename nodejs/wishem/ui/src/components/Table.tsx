import { useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'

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

export interface TableSelection {
  /**
   * The key of the selected row.
   */
  selected?: string
  /**
   * A click, Enter, or Space on a row.
   */
  onActivate: (key: string) => void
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
  /**
   * With a value, the rows are selectable: the table is a grid, and the rows take the focus in place of the region.
   */
  selection?: TableSelection
}

const regionClass = [
  'overflow-x-auto',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

const headerClass =
  'border-b border-line py-1.5 pr-3 text-left font-mono text-label font-medium text-fg-muted uppercase'

const SCROLL_STEP = 40

const rowClass = [
  'st-focus-visible:outline-2 st-focus-visible:-outline-offset-2 st-focus-visible:outline-accent',
  '[&>td:first-child]:border-s-2',
].join(' ')

const cellClass = 'border-b border-line py-1.5 pr-3 align-top text-ui text-fg'

/**
 * A table in a region that scrolls across when the table is wider than its container. The region takes the focus, so
 * that the arrow keys scroll it. The columns have fixed widths, and a long text wraps in its cell. With no row, the
 * table shows `empty` and nothing else.
 *
 * With `selection`, the table is a read-only grid. Each row has `aria-selected`, and one row is in the focus order (the
 * row with the focus, else the selected row, else the first). Up, Down, Home, and End move the focus and do not select.
 * Enter, Space, and a click call `onActivate`, but a click that ends a text selection does not. Left and Right scroll
 * the region by 40 pixels. The region is then out of the focus order.
 */
export const Table = ({ label, columns, rows, empty, selection }: TableProps): ReactElement => {
  const [focused, setFocused] = useState<string>()
  const body = useRef<HTMLTableSectionElement>(null)
  const region = useRef<HTMLDivElement>(null)

  if (rows.length === 0) {
    return <>{empty}</>
  }

  const has = (key: string | undefined) => key !== undefined && rows.some((row) => row.key === key)
  const current =
    has(focused) ? focused
    : has(selection?.selected) ? selection?.selected
    : rows[0]?.key

  const move = (to: number) => {
    const target = rows.at(Math.max(0, Math.min(rows.length - 1, to)))
    if (target === undefined) {
      return
    }
    setFocused(target.key)
    body.current?.querySelectorAll<HTMLElement>(':scope > tr')[rows.indexOf(target)]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, key: string) => {
    if (selection === undefined || event.target !== event.currentTarget) {
      return
    }
    const index = rows.findIndex((row) => row.key === key)
    const handled = (action: () => void) => {
      event.preventDefault()
      action()
    }
    if (event.key === 'ArrowDown') {
      handled(() => {
        move(index + 1)
      })
    } else if (event.key === 'ArrowUp') {
      handled(() => {
        move(index - 1)
      })
    } else if (event.key === 'Home') {
      handled(() => {
        move(0)
      })
    } else if (event.key === 'End') {
      handled(() => {
        move(rows.length - 1)
      })
    } else if (event.key === 'Enter' || event.key === ' ') {
      handled(() => {
        selection.onActivate(key)
      })
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      handled(() => {
        if (region.current !== null) {
          region.current.scrollLeft += event.key === 'ArrowRight' ? SCROLL_STEP : -SCROLL_STEP
        }
      })
    }
  }

  const onClick = (key: string) => {
    if (selection === undefined) {
      return
    }
    const text = window.getSelection()
    if (text !== null && !text.isCollapsed && text.toString() !== '') {
      return
    }
    selection.onActivate(key)
  }

  return (
    <div
      ref={region}
      role='region'
      aria-label={label}
      tabIndex={selection === undefined ? 0 : undefined}
      className={regionClass}
    >
      <table
        aria-label={label}
        role={selection === undefined ? undefined : 'grid'}
        aria-readonly={selection === undefined ? undefined : true}
        className='w-full min-w-[40rem] table-fixed border-collapse'
      >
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
        <tbody ref={body}>
          {rows.map((row) => {
            if (selection === undefined) {
              return (
                <tr key={row.key}>
                  {columns.map((column) => (
                    <td key={column.id} className={cellClass}>
                      {row.cells[column.id]}
                    </td>
                  ))}
                </tr>
              )
            }
            const selected = row.key === selection.selected
            return (
              <tr
                key={row.key}
                aria-selected={selected}
                tabIndex={row.key === current ? 0 : -1}
                className={`${rowClass} cursor-pointer outline-none ${selected ? 'bg-ground [&>td:first-child]:border-accent' : '[&>td:first-child]:border-transparent'}`}
                onFocus={(event) => {
                  if (event.target === event.currentTarget) {
                    setFocused(row.key)
                  }
                }}
                onKeyDown={(event) => {
                  onKeyDown(event, row.key)
                }}
                onClick={() => {
                  onClick(row.key)
                }}
              >
                {columns.map((column) => (
                  <td key={column.id} className={cellClass}>
                    {row.cells[column.id]}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
