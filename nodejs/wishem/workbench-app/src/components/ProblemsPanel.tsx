import type { ProblemSeverity, ProductProblem } from '@thrashplay/wishem-core'
import { Badge, Table, type BadgeVariant, type TableColumn, type TableRow } from '@thrashplay/wishem-ui'
import { orderProblems } from './problem-order.js'

export interface ProblemsPanelProps {
  problems: readonly ProductProblem[]
  /**
   * The most rows that the table shows. Default 100.
   */
  limit?: number
}

const columns: TableColumn[] = [
  { id: 'severity', header: 'Severity', width: '7rem' },
  { id: 'message', header: 'Message' },
  { id: 'file', header: 'File', width: '12rem' },
  { id: 'line', header: 'Line', width: '7rem' },
  { id: 'thing', header: 'Thing', width: '14rem' },
]

const SEVERITY: Record<ProblemSeverity, { text: string; variant: BadgeVariant }> = {
  error: { text: 'Error', variant: 'danger' },
  warning: { text: 'Warning', variant: 'warning' },
  message: { text: 'Message', variant: 'info' },
}

const rowOf = (problem: ProductProblem, index: number): TableRow => {
  const { text, variant } = SEVERITY[problem.severity]
  const position =
    problem.line === undefined ? undefined
    : problem.column === undefined ? String(problem.line)
    : `${String(problem.line)}:${String(problem.column)}`
  return {
    key: String(index),
    cells: {
      severity: <Badge variant={variant}>{text}</Badge>,
      message: <span className='break-words'>{problem.message}</span>,
      file: problem.file === undefined ? undefined : <span className='font-mono break-all'>{problem.file}</span>,
      line: position === undefined ? undefined : <span className='font-mono'>{position}</span>,
      thing: problem.thing === undefined ? undefined : <span className='break-words'>{problem.thing.label}</span>,
    },
  }
}

/**
 * The problems of the product as the table `Problems`, in the order of `orderProblems`. The table is at least 56rem
 * wide, so the message column keeps room, and the region of the table scrolls across below that width. It shows at
 * most `limit` rows and says so above the table. With no problem it shows `No problems.`
 */
export const ProblemsPanel = ({ problems, limit = 100 }: ProblemsPanelProps) => (
  <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto'>
    {problems.length > limit && (
      <p className='text-small text-fg-muted'>{`${String(limit)} of ${String(problems.length)} problems shown.`}</p>
    )}
    <div className='[&_table]:min-w-[56rem]'>
      <Table
        label='Problems'
        columns={columns}
        rows={orderProblems(problems).slice(0, limit).map(rowOf)}
        empty={<p className='text-ui text-fg-muted'>No problems.</p>}
      />
    </div>
  </div>
)
