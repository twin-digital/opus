import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge, Table, type TableColumn, type TableRow, type TableSort } from '@thrashplay/wishem-ui'
import { Specimen } from '../../Specimen.js'

const columns: TableColumn[] = [
  { id: 'severity', header: 'Severity', width: '7rem' },
  { id: 'message', header: 'Message' },
  { id: 'file', header: 'File', width: '12rem' },
  { id: 'line', header: 'Line', width: '7rem' },
]

const sortColumns: TableColumn[] = columns.map((column) => ({
  ...column,
  sortable: column.id !== 'message',
}))

const rows: TableRow[] = [
  {
    key: 'a',
    cells: {
      severity: <Badge variant='danger'>Error</Badge>,
      message: 'The text is not valid JSON.',
      file: <span className='font-mono break-all'>state.json</span>,
      line: <span className='font-mono'>14:5</span>,
    },
  },
  {
    key: 'b',
    cells: {
      severity: <Badge variant='warning'>Warning</Badge>,
      message: 'The field has no default value.',
      file: <span className='font-mono break-all'>definitions.json</span>,
      line: <span className='font-mono'>22:18</span>,
    },
  },
  {
    key: 'c',
    cells: {
      severity: <Badge variant='info'>Message</Badge>,
      message: 'The last correct model stays.',
    },
  },
]

const longRows: TableRow[] = [
  {
    key: 'long',
    cells: {
      severity: <Badge variant='danger'>Error</Badge>,
      message:
        'The value of the field is not a number, and the text of this message is long enough to wrap in its cell on more than one line, with a path that has no break: scripts/Color/ExtremelyLongNameOfAScriptThatHasNoBreak.ts',
      file: <span className='font-mono break-all'>scripts/ExtremelyLongNameOfAScriptThatHasNoBreak.ts</span>,
      line: <span className='font-mono'>1024:512</span>,
    },
  },
]

const empty = <p className='text-ui text-fg-muted'>No problems.</p>

/**
 * Forces the focus look on the second row of the table inside, with the wrapper attribute of `Forced`.
 */
const ForcedRow = ({ children }: { children: ReactNode }) => {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.querySelectorAll<HTMLElement>('tbody > tr')[1]?.setAttribute('data-force', 'focus')
  }, [])
  return <div ref={box}>{children}</div>
}

const SelectableTable = () => {
  const [selected, setSelected] = useState('a')
  return (
    <Table
      label='Sample table, selectable'
      columns={columns}
      rows={rows}
      empty={empty}
      selection={{ selected, onActivate: setSelected }}
    />
  )
}

/**
 * Forces the focus look on the header button of the column `File` of the table inside.
 */
const ForcedHeader = ({ children }: { children: ReactNode }) => {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.querySelectorAll<HTMLElement>('th button')[1]?.setAttribute('data-force', 'focus')
  }, [])
  return <div ref={box}>{children}</div>
}

const SortableTable = ({ label, direction }: { label: string; direction: TableSort['direction'] }) => {
  const [sort, setSort] = useState<TableSort['direction']>(direction)
  const [column, setColumn] = useState('file')
  return (
    <Table
      label={label}
      columns={sortColumns}
      rows={rows}
      empty={empty}
      sort={{
        column,
        direction: sort,
        onSort: (next) => {
          setSort(next === column && sort === 'ascending' ? 'descending' : 'ascending')
          setColumn(next)
        },
      }}
    />
  )
}

/**
 * The table in six cases: with rows, with no row, with a long text, in a box of 320 pixels, with selectable rows (a selected row and a row with the forced focus look), and with sortable columns.
 */
export const TableSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Table'>
      <div className='bg-surface p-4' data-testid='table-default'>
        <Table label='Sample table' columns={columns} rows={rows} empty={empty} />
      </div>
    </Specimen>
    <Specimen label='Table, empty'>
      <div className='bg-surface p-4' data-testid='table-empty'>
        <Table label='Sample table, empty' columns={columns} rows={[]} empty={empty} />
      </div>
    </Specimen>
    <Specimen label='Table, long text'>
      <div className='bg-surface p-4' data-testid='table-long'>
        <Table label='Sample table, long text' columns={columns} rows={longRows} empty={empty} />
      </div>
    </Specimen>
    <Specimen label='Table, narrow'>
      <div className='w-[320px] bg-surface p-4' data-testid='table-narrow'>
        <Table label='Sample table, narrow' columns={columns} rows={rows} empty={empty} />
      </div>
    </Specimen>
    <Specimen label='Table, selectable'>
      <div className='bg-surface p-4' data-testid='table-selectable'>
        <ForcedRow>
          <SelectableTable />
        </ForcedRow>
      </div>
    </Specimen>
    <Specimen label='Table, sortable'>
      <div className='grid gap-4 bg-surface p-4' data-testid='table-sortable'>
        <ForcedHeader>
          <SortableTable label='Sample table, sorted ascending' direction='ascending' />
        </ForcedHeader>
        <SortableTable label='Sample table, sorted descending' direction='descending' />
      </div>
    </Specimen>
  </div>
)
