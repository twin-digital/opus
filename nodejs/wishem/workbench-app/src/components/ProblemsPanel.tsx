import type { ProblemSeverity, ProductProblem } from '@thrashplay/wishem-core'
import {
  Badge,
  Button,
  Table,
  TextInput,
  ToggleButton,
  type BadgeVariant,
  type TableColumn,
  type TableRow,
} from '@thrashplay/wishem-ui'
import { useRef, useState } from 'react'
import { countProblems, orderProblems } from './problem-order.js'
import { problemKey, type PlaceResult } from './problem-place.js'
import {
  clearFilters,
  isFiltered,
  nextSort,
  START_VIEW,
  viewProblems,
  type ProblemColumn,
  type ProblemScope,
  type ProblemView,
} from './problem-view.js'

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
  /**
   * The filters and the sort. Default `START_VIEW`.
   */
  view?: ProblemView
  /**
   * Called with the next view after a press of a filter control or of a sort header.
   */
  onView?: (view: ProblemView) => void
  /**
   * The test of a row for `Selected entity only`. No value: no product entity is selected.
   */
  scope?: ProblemScope
}

const columns: TableColumn[] = [
  { id: 'severity', header: 'Severity', width: '7rem', sortable: true },
  { id: 'message', header: 'Message', sortable: true },
  { id: 'file', header: 'File', width: '12rem', sortable: true },
  { id: 'line', header: 'Line', width: '7rem', sortable: true },
  { id: 'thing', header: 'Thing', width: '14rem', sortable: true },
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
 * The problems of the product: the filter bar and the table `Problems`. The rows are the problems of the `view` (the
 * filters, then the sort), at most `limit` rows. The table is at least 56rem wide, so the message column keeps room,
 * and the region of the table scrolls across below that width.
 *
 * The bar is a group `Filters`: a toggle button for each severity with its count of the full list, the text box
 * `Filter problems`, and `Selected entity only`. The line `<shown> of <count> shown.` shows above the table when the
 * table shows fewer rows than the list holds, with `Clear filters` while a filter is on. With no problem it shows
 * `No problems.`. With problems and no shown row it shows why, with `Clear filters`, and no table.
 *
 * With `onGoTo`, the rows are selectable. A selected row shows a line below the table in a status region: where the
 * thing shows, or why it does not. A row with a file has the button `Copy location`. The selection stays while the
 * shown rows hold the same problem, and leaves with it.
 */
export const ProblemsPanel = ({
  problems,
  limit = 100,
  onGoTo,
  initialSelected,
  view = START_VIEW,
  onView,
  scope,
}: ProblemsPanelProps) => {
  const all = keyed(orderProblems(problems))
  const keysOf = new Map<ProductProblem, string[]>()
  for (const { key, problem } of all) {
    keysOf.set(problem, [...(keysOf.get(problem) ?? []), key])
  }
  const viewed = viewProblems(
    all.map(({ problem }) => problem),
    view,
    scope,
  ).map((problem): KeyedProblem => ({ key: keysOf.get(problem)?.shift() ?? problemKey(problem), problem }))
  const shown = viewed.slice(0, limit)
  const counts = countProblems(problems)
  const filtered = isFiltered(view)
  const search = useRef<HTMLInputElement>(null)

  const [chosen, setChosen] = useState<Selected | undefined>(() => {
    const found = all.find(({ key }) => key === initialSelected)
    return found && onGoTo ? { key: found.key, result: onGoTo(found.problem) } : undefined
  })
  const current = chosen && shown.find(({ key }) => key === chosen.key)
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

  const change = (next: Partial<ProblemView>) => {
    onView?.({ ...view, ...next })
  }
  const clear = (
    <Button
      variant='quiet'
      onClick={() => {
        onView?.(clearFilters(view))
        search.current?.focus()
      }}
    >
      Clear filters
    </Button>
  )
  const severity = (name: 'error' | 'warning' | 'message', label: string, count: number) => (
    <ToggleButton
      pressed={view.severities[name]}
      count={count}
      onPressedChange={(on) => {
        change({ severities: { ...view.severities, [name]: on } })
      }}
    >
      {label}
    </ToggleButton>
  )

  const location = current && locationOf(current.problem)
  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto'>
      <div role='group' aria-label='Filters' className='flex flex-wrap items-center gap-2'>
        {severity('error', 'Errors', counts.errors)}
        {severity('warning', 'Warnings', counts.warnings)}
        {severity('message', 'Messages', counts.messages)}
        <div className='min-w-[12rem] flex-1'>
          <TextInput
            ref={search}
            type='search'
            aria-label='Filter problems'
            placeholder='Filter problems'
            value={view.text}
            onChange={(event) => {
              change({ text: event.target.value })
            }}
          />
        </div>
        <ToggleButton
          pressed={view.entityOnly}
          onPressedChange={(entityOnly) => {
            change({ entityOnly })
          }}
        >
          Selected entity only
        </ToggleButton>
      </div>
      {shown.length > 0 && shown.length < problems.length && (
        <div className='flex flex-wrap items-center gap-2'>
          <p className='text-small text-fg-muted'>{`${String(shown.length)} of ${String(problems.length)} shown.`}</p>
          {filtered && clear}
        </div>
      )}
      <div className='[&_table]:min-w-[56rem]'>
        <Table
          label='Problems'
          columns={columns}
          rows={shown.map(rowOf)}
          empty={
            problems.length === 0 ?
              <p className='text-ui text-fg-muted'>No problems.</p>
            : <div className='flex flex-wrap items-center gap-2'>
                <p className='text-ui text-fg-muted'>
                  {view.entityOnly && scope === undefined ?
                    'No entity of the product is selected.'
                  : 'No problem matches the filters.'}
                </p>
                {clear}
              </div>
          }
          sort={{
            column: view.sort.column,
            direction: view.sort.direction,
            onSort: (column) => {
              change({ sort: nextSort(view.sort, column as ProblemColumn) })
            },
          }}
          {...(onGoTo && {
            selection: {
              selected: current?.key,
              onActivate: (key: string) => {
                const target = shown.find((each) => each.key === key)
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
