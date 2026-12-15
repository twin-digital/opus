import type { ProblemSeverity, ProductProblem } from '@thrashplay/wishem-core'
import { Badge, Button, Table, type BadgeVariant, type TableColumn, type TableRow } from '@thrashplay/wishem-ui'
import { useState } from 'react'
import { orderProblems } from './problem-order.js'
import { problemKey, type PlaceResult } from './problem-place.js'

export interface ProblemsPanelProps {
  problems: readonly ProductProblem[]
  /**
   * The most rows that the table shows. Default 100.
   */
  limit?: number
  /**
   * With a value, the rows are selectable. A click, Enter, or Space on a row calls it with the problem of the row.
   */
  onGoTo?: (problem: ProductProblem) => PlaceResult
  /**
   * The key of the row that is selected at the first draw, for the style guide and the tests.
   */
  initialSelected?: string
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

const rowOf = ({ key, problem }: KeyedProblem): TableRow => {
  const { text, variant } = SEVERITY[problem.severity]
  const position =
    problem.line === undefined ? undefined
    : problem.column === undefined ? String(problem.line)
    : `${String(problem.line)}:${String(problem.column)}`
  return {
    key,
    cells: {
      severity: <Badge variant={variant}>{text}</Badge>,
      message: <span className='break-words'>{problem.message}</span>,
      file: problem.file === undefined ? undefined : <span className='font-mono break-all'>{problem.file}</span>,
      line: position === undefined ? undefined : <span className='font-mono'>{position}</span>,
      thing: problem.thing === undefined ? undefined : <span className='break-words'>{problem.thing.label}</span>,
    },
  }
}

interface KeyedProblem {
  key: string
  problem: ProductProblem
}

/**
 * Gives each problem its `problemKey`. A later problem with the same key gets `#<n>` after it.
 */
const keyed = (problems: readonly ProductProblem[]): KeyedProblem[] => {
  const seen = new Map<string, number>()
  return problems.map((problem) => {
    const base = problemKey(problem)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return { key: count === 0 ? base : `${base}#${String(count)}`, problem }
  })
}

const PLACE_TEXT = {
  entity: 'Shown in the product panel',
  asset: 'Shown in the assets',
  type: 'Shown in the component type',
  code: 'Shown in the component type',
} as const

const textOf = (result: PlaceResult): string =>
  result.found ? `${PLACE_TEXT[result.place.kind]}: ${result.label}` : result.text

const locationOf = ({ file, line }: ProductProblem): string | undefined =>
  file === undefined ? undefined
  : line === undefined ? file
  : `${file}:${String(line)}`

interface Selected {
  key: string
  result: PlaceResult
  copy?: string
}

const COPY_FAILED = 'The location cannot be copied.'

/**
 * The problems of the product as the table `Problems`, in the order of `orderProblems`. The table is at least 56rem
 * wide, so the message column keeps room, and the region of the table scrolls across below that width. It shows at
 * most `limit` rows and says so above the table. With no problem it shows `No problems.`
 *
 * With `onGoTo`, the rows are selectable. A selected row shows a line below the table in a status region: where the
 * thing shows, or why it does not. A row with a file has the button `Copy location`. The selection stays while a new
 * list holds the same problem, and leaves with it.
 */
export const ProblemsPanel = ({ problems, limit = 100, onGoTo, initialSelected }: ProblemsPanelProps) => {
  const all = keyed(orderProblems(problems))
  const [chosen, setChosen] = useState<Selected | undefined>(() => {
    const found = all.find(({ key }) => key === initialSelected)
    return found && onGoTo ? { key: found.key, result: onGoTo(found.problem) } : undefined
  })
  const current = chosen && all.find(({ key }) => key === chosen.key)
  if (chosen && !current) {
    setChosen(undefined)
  }

  const copy = async (text: string) => {
    let message = COPY_FAILED
    try {
      await navigator.clipboard.writeText(text)
      message = `Copied ${text}.`
    } catch {
      // The message of the failure stays.
    }
    setChosen((now) => now && { ...now, copy: message })
  }

  const location = current && locationOf(current.problem)
  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto'>
      {problems.length > limit && (
        <p className='text-small text-fg-muted'>{`${String(limit)} of ${String(problems.length)} problems shown.`}</p>
      )}
      <div className='[&_table]:min-w-[56rem]'>
        <Table
          label='Problems'
          columns={columns}
          rows={all.slice(0, limit).map(rowOf)}
          empty={<p className='text-ui text-fg-muted'>No problems.</p>}
          {...(onGoTo && {
            selection: {
              selected: current?.key,
              onActivate: (key: string) => {
                const target = all.find((each) => each.key === key)
                if (target) {
                  setChosen({ key, result: onGoTo(target.problem) })
                }
              },
            },
          })}
        />
      </div>
      {chosen && current && (
        <div className='flex flex-wrap items-center gap-2'>
          <p role='status' className='min-w-0 text-ui break-words text-fg'>
            <span>{textOf(chosen.result)}</span>
            {chosen.copy !== undefined && <span>{` ${chosen.copy}`}</span>}
          </p>
          {location !== undefined && (
            <Button
              onClick={() => {
                void copy(location)
              }}
            >
              Copy location
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
