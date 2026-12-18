import type { StageView } from '@thrashplay/wishem-image-pipeline'
import type { Id } from '@thrashplay/wishem-core'
import { Badge, Button, Checkbox, Spinner, type BadgeVariant } from '@thrashplay/wishem-ui'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export type RowBadge = 'Working' | 'Failed' | 'Out of date' | 'Off'

const BADGES: Record<RowBadge, BadgeVariant> = {
  Working: 'accent',
  Failed: 'danger',
  'Out of date': 'warning',
  Off: 'neutral',
}

/**
 * The badge of the state of a stage, with a spinner while it works.
 */
export const StateBadge = ({ badge }: { badge: RowBadge }) => (
  <Badge variant={BADGES[badge]}>
    {badge === 'Working' && <Spinner />}
    {badge}
  </Badge>
)

/**
 * The one badge of a row, in the order of priority. The row Result has no `enabled`.
 */
export const badgeOf = ({
  status,
  outOfDate,
  enabled = true,
}: Pick<StageView, 'status' | 'outOfDate'> & { enabled?: boolean }): RowBadge | undefined => {
  if (status === 'working') {
    return 'Working'
  }
  if (status === 'failed') {
    return 'Failed'
  }
  if (outOfDate) {
    return 'Out of date'
  }
  return enabled ? undefined : 'Off'
}

export const countText = (count: number): string =>
  count === 0 ? 'No picture'
  : count === 1 ? '1 picture'
  : `${count} pictures`

export interface StageRowProps {
  name: string
  /**
   * The row Result has no type label.
   */
  typeLabel?: string
  /**
   * The number of pictures of the output.
   */
  count: number
  badge: RowBadge | undefined
  selected: boolean
  /**
   * The position of the row. The row takes the three grid lines from `3 * index + 1`.
   */
  index: number
  onSelect: () => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

/**
 * One option of the list of the stages. Its controls are not inside it: see `StageRowControls`.
 */
export const StageRow = ({ name, typeLabel, count, badge, selected, index, onSelect, onKeyDown }: StageRowProps) => (
  <div
    role='option'
    aria-selected={selected}
    tabIndex={selected ? 0 : -1}
    onClick={onSelect}
    onKeyDown={onKeyDown}
    style={{ gridRow: `${3 * index + 1} / span 3` }}
    className={`row-span-3 grid cursor-pointer grid-rows-subgrid border-s-2 px-3 py-2 hover:bg-ground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${selected ? 'border-accent' : 'border-transparent'}`}
  >
    <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
      <span data-row-name className={`text-ui break-words ${selected ? 'text-accent-text' : 'text-fg'}`}>
        {name}
      </span>
      {typeLabel !== undefined && <span className='text-label break-words text-fg-muted'>{typeLabel}</span>}
      {badge !== undefined && (
        <span data-row-badge>
          <StateBadge badge={badge} />
        </span>
      )}
    </span>
    <span data-row-count className='self-center text-label text-fg-muted'>
      {countText(count)}
    </span>
  </div>
)

export interface StageRowControlsProps {
  /**
   * The component ID of the stage.
   */
  stage: Id
  name: string
  enabled: boolean
  first: boolean
  last: boolean
  /**
   * The position of the row. The buttons take the grid line `3 * index + 2`, and the alert takes the line after it.
   */
  index: number
  /**
   * With no input port.
   */
  disabled: boolean
  /**
   * Each change gives the problem of a refusal.
   */
  onEnabled: (enabled: boolean) => Promise<string | undefined>
  onMove: (direction: 'up' | 'down') => Promise<string | undefined>
  onRemove: () => Promise<string | undefined>
}

/**
 * The check box `<name> on` and the buttons to move and to remove a stage.
 */
export const StageRowControls = ({
  stage,
  name,
  enabled,
  first,
  last,
  index,
  disabled,
  onEnabled,
  onMove,
  onRemove,
}: StageRowControlsProps) => {
  const flag = usePlanAction(() => onEnabled(!enabled))
  const up = usePlanAction(() => onMove('up'))
  const down = usePlanAction(() => onMove('down'))
  const removal = usePlanAction(onRemove)
  const box = useRef<HTMLInputElement>(null)
  const refocus = useRef(false)

  // A disabled box loses the focus. The focus returns to the box when its plan ends.
  useEffect(() => {
    if (!flag.pending && refocus.current) {
      refocus.current = false
      box.current?.focus()
    }
  }, [flag.pending])

  return (
    <div
      data-stage-controls={stage}
      style={{ gridRow: `${3 * index + 2} / span 2` }}
      className='pointer-events-none relative col-start-1 row-span-2 grid min-w-0 grid-rows-subgrid ps-3 pb-2'
    >
      <div className='flex min-w-0 flex-wrap items-center justify-end ps-20 *:pointer-events-auto'>
        <Checkbox
          ref={box}
          checked={enabled}
          disabled={disabled || flag.pending}
          onChange={() => {
            refocus.current = document.activeElement === box.current
            flag.run()
          }}
        >
          <span className='sr-only'>{name} on</span>
        </Checkbox>
        <Button
          variant='quiet'
          data-move='up'
          accessibleName={`Move ${name} up`}
          disabled={disabled || first || up.pending}
          focusableWhenDisabled={up.pending}
          onClick={up.run}
        >
          ↑
        </Button>
        <Button
          variant='quiet'
          data-move='down'
          accessibleName={`Move ${name} down`}
          disabled={disabled || last || down.pending}
          focusableWhenDisabled={down.pending}
          onClick={down.run}
        >
          ↓
        </Button>
        <Button
          variant='quiet'
          accessibleName={`Remove ${name}`}
          disabled={disabled || removal.pending}
          focusableWhenDisabled={removal.pending}
          onClick={removal.run}
        >
          ✕
        </Button>
      </div>
      {/* Its own grid line: the count stays at the height of the buttons. */}
      <div className='min-w-0 pe-3 *:pointer-events-auto'>
        <PlanProblem text={flag.error ?? up.error ?? down.error ?? removal.error} />
      </div>
    </div>
  )
}
