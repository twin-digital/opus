import type { Id } from '@thrashplay/wishem-core'
import { actions, type PipelineState, type PipelineView, type Plan } from '@thrashplay/wishem-image-pipeline'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { newId } from '../tools/new-id.js'
import { AddStepMenu } from './AddStepMenu.js'
import { badgeOf, StageRow, StageRowControls } from './StageRow.js'

export interface StageListProps {
  pipeline: PipelineView
  state: PipelineState
  /**
   * The component ID of the selected stage or of the pipeline component. With no value, the row Result.
   */
  selected: Id | undefined
  onSelect: (stage: Id) => void
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  /**
   * The item `Earlier states` below the stages. With no value, the list has no such item.
   */
  earlier?: {
    /**
     * The number of the earlier states. With no value, the item shows no number.
     */
    count: number | undefined
    selected: boolean
    onSelect: () => void
  }
}

/**
 * The control that gets the focus when the pipeline shows its change.
 */
type FocusPlan =
  | { kind: 'remove'; stage: Id; index: number; selected: boolean }
  | { kind: 'move'; stage: Id; index: number; direction: 'up' | 'down' }

const RESULT_NAME = 'Result'
const newComponentId = () => newId('c')

/**
 * The list `Stages`: one row for each stage in its order, then the row `Result`. Arrow up and arrow down move the
 * selection. The controls of a row are outside the list, and the grid puts them in their row. A `status` region says
 * each new state of a row.
 */
export const StageList = ({ pipeline, state, selected, onSelect, run, disabled, earlier }: StageListProps) => {
  const { asset, stages, result } = pipeline
  const rows = [
    ...stages.map((stage) => ({
      id: stage.component,
      name: stage.name,
      typeLabel: stage.typeLabel,
      count: stage.output.length,
      badge: badgeOf(stage),
    })),
    {
      id: result.component,
      name: RESULT_NAME,
      typeLabel: undefined,
      count: result.output.length,
      badge: badgeOf(result),
    },
  ]
  const current =
    earlier?.selected === true ? undefined
    : rows.some(({ id }) => id === selected) ? selected
    : result.component
  const options = rows.length + (earlier === undefined ? 0 : 1)

  const root = useRef<HTMLDivElement>(null)
  const option = (index: number) => root.current?.querySelectorAll<HTMLElement>('[role="option"]')[index]
  const select = (index: number) => {
    if (index >= 0 && index < options) {
      if (index < rows.length) {
        onSelect(rows[index].id)
      } else {
        earlier?.onSelect()
      }
      option(index)?.focus()
    }
  }
  const keys = (index: number) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      select(index + (event.key === 'ArrowDown' ? 1 : -1))
    }
  }

  const focus = useRef<FocusPlan>(undefined)
  const withFocus = (planned: FocusPlan, plan: Plan) => {
    focus.current = planned
    return run(plan).then((problem) => {
      if (problem !== undefined) {
        focus.current = undefined
      }
      return problem
    })
  }

  useLayoutEffect(() => {
    const planned = focus.current
    if (planned === undefined) {
      return
    }
    const index = stages.findIndex(({ component }) => component === planned.stage)
    const changed = planned.kind === 'remove' ? index < 0 : index >= 0 && index !== planned.index
    if (!changed) {
      return
    }
    focus.current = undefined
    // The focus stays where the designer put it.
    if (document.activeElement !== document.body && !root.current?.contains(document.activeElement)) {
      return
    }
    if (planned.kind === 'remove') {
      option(planned.index)?.focus()
      if (planned.selected) {
        onSelect(rows[planned.index].id)
      }
      return
    }
    const atEnd = planned.direction === 'up' ? index === 0 : index === stages.length - 1
    const direction =
      !atEnd ? planned.direction
      : planned.direction === 'up' ? 'down'
      : 'up'
    root.current
      ?.querySelector<HTMLElement>(`[data-stage-controls="${planned.stage}"] [data-move="${direction}"]`)
      ?.focus()
  })

  const [news, setNews] = useState('')
  const known = useRef<ReadonlyMap<Id, string | undefined>>(undefined)
  const badges = JSON.stringify(rows.map(({ id, name, badge }) => [id, name, badge ?? null]))
  useEffect(() => {
    const before = known.current
    const now = JSON.parse(badges) as [Id, string, string | null][]
    known.current = new Map(now.map(([id, , badge]) => [id, badge ?? undefined]))
    if (before === undefined) {
      return
    }
    const changed = now.filter(([id, , badge]) => (badge ?? undefined) !== before.get(id))
    if (changed.length > 0) {
      setNews(
        changed
          .flatMap(([, name, badge]) => (badge === null || badge === 'Off' ? [] : [`${name}: ${badge}`]))
          .join('. '),
      )
    }
  }, [badges])

  return (
    <div ref={root} className='min-w-0'>
      <div className='flex flex-wrap items-center justify-between gap-2 px-3 py-2'>
        <span className='font-mono text-label font-medium text-fg-muted uppercase'>Stages</span>
        <AddStepMenu pipeline={pipeline} state={state} onSelect={onSelect} run={run} disabled={disabled} />
      </div>
      <div className='grid grid-cols-1'>
        <div
          role='listbox'
          aria-label='Stages'
          style={{ gridRow: `1 / span ${3 * options}` }}
          className='col-start-1 grid grid-rows-subgrid'
        >
          {rows.map(({ id, ...row }, index) => (
            <StageRow
              key={id}
              {...row}
              index={index}
              selected={id === current}
              onSelect={() => {
                onSelect(id)
              }}
              onKeyDown={keys(index)}
            />
          ))}
          {earlier !== undefined && (
            <div
              role='option'
              data-earlier-item=''
              aria-selected={earlier.selected}
              tabIndex={earlier.selected ? 0 : -1}
              onClick={earlier.onSelect}
              onKeyDown={keys(rows.length)}
              style={{ gridRow: `${3 * rows.length + 1} / span 3` }}
              className={`row-span-3 grid cursor-pointer grid-rows-subgrid border-s-2 border-t border-t-line px-3 py-2 hover:bg-ground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${earlier.selected ? 'border-s-accent' : 'border-s-transparent'}`}
            >
              <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                <span className={`text-ui break-words ${earlier.selected ? 'text-accent-text' : 'text-fg'}`}>
                  Earlier states
                </span>
                {earlier.count !== undefined && <span className='text-label text-fg-muted'>({earlier.count})</span>}
              </span>
            </div>
          )}
        </div>
        {stages.map((stage, index) => (
          <StageRowControls
            key={stage.component}
            stage={stage.component}
            name={stage.name}
            enabled={stage.enabled}
            first={index === 0}
            last={index === stages.length - 1}
            index={index}
            disabled={disabled}
            onEnabled={(enabled) =>
              run(actions.setStage(state, { asset, stage: stage.component, enabled }, newComponentId))
            }
            onMove={(direction) => {
              const position = index + (direction === 'up' ? -1 : 1)
              return withFocus(
                { kind: 'move', stage: stage.component, index, direction },
                actions.moveStage(state, { asset, stage: stage.component, position }, newComponentId),
              )
            }}
            onRemove={() =>
              withFocus(
                { kind: 'remove', stage: stage.component, index, selected: current === stage.component },
                actions.removeStage(state, { asset, stage: stage.component }, newComponentId),
              )
            }
          />
        ))}
      </div>
      <p role='status' data-stage-news className='sr-only'>
        {news}
      </p>
    </div>
  )
}
