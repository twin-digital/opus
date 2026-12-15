import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Badge, Thumbnail, ZeroState } from '@thrashplay/wishem-ui'
import type { Id, ProblemSeverity } from '@thrashplay/wishem-core'
import type { AssetItem } from './assets.js'
import { CostLine } from './CostLine.js'
import { ListFilter } from './ListFilter.js'
import { matchesFilter } from './list-filter.js'
import { LIST_LIMIT, shownItems } from './list-limit.js'
import { LongListLine } from './LongListLine.js'
import { markClass, scrollToMark } from './reveal-mark.js'

export interface AssetListProps {
  items: readonly AssetItem[]
  bytesUrl: (hash: string) => string
  /**
   * Drawn below the header, or above the zero state.
   */
  controls?: ReactNode
  /**
   * What all images of the project cost, in US dollars. It shows when it is above zero.
   */
  cost?: number
  /**
   * The first state of a long list: all items shown. For the style guide and the tests.
   */
  initialShowAll?: boolean
  /**
   * The ID of the selected asset.
   */
  selected?: Id
  /**
   * Called with the ID of the option that a click, Enter, or Space selects. With no function, these do nothing.
   */
  onSelect?: (id: Id) => void
  /**
   * Called with the ID of the option of a double click.
   */
  onOpen?: (id: Id) => void
  /**
   * The first text of the filter, for the style guide and the tests.
   */
  initialFilter?: string
  /**
   * A go-to of the page. At each new `n`, the list shows all assets, scrolls to the asset, and marks it.
   */
  revealed?: { asset: Id; n: number; severity: ProblemSeverity }
}

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * A listbox with one option for each shown asset: the thumbnail, the labels, the short ID, and the number of uses.
 * One option is in the Tab order (the selected option, else the option that last had the focus, else the first).
 * The arrow keys, Home, and End move the focus. A click, Enter, or Space selects. A long list shows the last
 * `LIST_LIMIT` assets until the person asks for all of them. A filter box keeps each asset whose terms hold the text; while
 * the text is not empty, the list shows each match and no limit line.
 */
export const AssetList = ({
  items,
  bytesUrl,
  controls,
  cost = 0,
  initialShowAll,
  selected,
  onSelect,
  onOpen,
  initialFilter = '',
  revealed,
}: AssetListProps) => {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const focusLost = useRef(false)
  const [showAll, setShowAll] = useState(initialShowAll ?? false)
  const [active, setActive] = useState<Id | undefined>(undefined)
  const optionFocus = useRef<Id | undefined>(undefined)
  const [filter, setFilter] = useState(initialFilter)
  const [seen, setSeen] = useState<number>()
  if (revealed !== undefined && revealed.n !== seen) {
    setSeen(revealed.n)
    setShowAll(true)
    setFilter('')
  }
  const filtering = filter.trim() !== ''
  const matched = filtering ? items.filter((item) => matchesFilter(filter, item.terms ?? [item.label, item.id])) : items
  const windowed = shownItems(matched, showAll)
  const shown = filtering ? matched : windowed.shown
  const long = !filtering && windowed.long
  const isShown = (candidate: Id | undefined) => shown.some((item) => item.id === candidate)
  const stop =
    isShown(selected) ? selected
    : isShown(active) ? active
    : shown[0]?.id

  useLayoutEffect(() => {
    if (revealed !== undefined) {
      scrollToMark(root.current?.querySelector(`[data-asset="${revealed.asset}"]`))
    }
  }, [revealed?.n]) // eslint-disable-line react-hooks/exhaustive-deps

  // A list that falls to the limit or below shows the last items when it grows again.
  if (showAll && items.length <= LIST_LIMIT) {
    setShowAll(false)
  }

  useLayoutEffect(() => {
    if (focusLost.current) {
      focusLost.current = false
      const target = root.current?.querySelector<HTMLElement>('button:not(:disabled)') ?? root.current
      target?.focus()
    }
    // The focused option went away: the focus fell to the page.
    const held = optionFocus.current
    if (held !== undefined && !isShown(held)) {
      optionFocus.current = undefined
      const none = document.activeElement === null || document.activeElement === document.body
      if (none) {
        const target = root.current?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ?? root.current
        target?.focus()
      }
    }
  })

  const optionOf = (target: Id) =>
    Array.from(root.current?.querySelectorAll<HTMLElement>('[data-asset-option]') ?? []).find(
      (node) => node.dataset.assetOption === target,
    )

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>('[data-asset-option]')?.dataset.assetOption
    const at = shown.findIndex((item) => item.id === from)
    if (at < 0) {
      return
    }
    const move = (index: number) => {
      optionOf(shown[index].id)?.focus()
    }
    switch (event.key) {
      case 'ArrowDown':
        move(Math.min(at + 1, shown.length - 1))
        break
      case 'ArrowUp':
        move(Math.max(at - 1, 0))
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(shown.length - 1)
        break
      case 'Enter':
      case ' ':
        onSelect?.(from as Id)
        break
      default:
        return
    }
    event.preventDefault()
  }

  const total = cost > 0 && (
    <div className='px-4'>
      <CostLine label='Cost of all images:' cost={cost} />
    </div>
  )

  return (
    <div ref={root} tabIndex={-1} className='min-w-0 outline-none'>
      {items.length === 0 ?
        <>
          {controls}
          {total}
          <div className='h-32'>
            <ZeroState label='Assets' message='No assets yet.' />
          </div>
        </>
      : <>
          <div data-assets-header className='flex items-center justify-between px-4 py-2'>
            <span className={label}>Assets</span>
            <span className={label}>{filtering ? `${shown.length} of ${items.length}` : items.length}</span>
          </div>
          <ListFilter
            label='Filter assets'
            value={filter}
            onChange={setFilter}
            status={filtering ? `${shown.length} of ${items.length} assets shown` : ''}
          />
          {controls}
          {total}
          {long && (
            <div className='px-4 py-1'>
              <LongListLine
                id={id}
                count={items.length}
                shown={shown.length}
                open={showAll}
                label='assets'
                onToggle={() => {
                  setShowAll(!showAll)
                }}
                onFocusLost={() => {
                  focusLost.current = true
                }}
              />
            </div>
          )}
          {filtering && shown.length === 0 ?
            <p className='px-4 py-2 text-small text-fg-muted'>No asset matches the filter.</p>
          : <ul
              id={`${id}-items`}
              role='listbox'
              aria-label='Assets'
              aria-describedby={long ? `${id}-shown` : undefined}
              onKeyDown={onKeyDown}
            >
              {shown.map((item) => (
                <li
                  key={item.id}
                  role='option'
                  aria-selected={item.id === selected}
                  data-asset-option={item.id}
                  data-asset={item.id}
                  {...(revealed?.asset === item.id && { 'data-problem-mark': '' })}
                  tabIndex={item.id === stop ? 0 : -1}
                  className={`flex min-w-0 cursor-pointer gap-3 border-s-2 px-4 py-2 hover:bg-ground st-focus-visible:outline-2 st-focus-visible:-outline-offset-2 st-focus-visible:outline-accent ${item.id === selected ? 'border-accent' : 'border-transparent'}${revealed?.asset === item.id ? ` ${markClass(revealed.severity)}` : ''}`}
                  onFocus={() => {
                    optionFocus.current = item.id
                    setActive(item.id)
                  }}
                  onBlur={(event) => {
                    // A removed option gives no real blur.
                    if (event.relatedTarget !== null || event.currentTarget.isConnected) {
                      optionFocus.current = undefined
                    }
                  }}
                  onClick={() => {
                    onSelect?.(item.id)
                    optionOf(item.id)?.focus()
                  }}
                  onDoubleClick={() => {
                    onOpen?.(item.id)
                  }}
                >
                  <Thumbnail hash={item.hash} bytesUrl={bytesUrl} />
                  <div className='grid min-w-0 flex-1 content-start gap-0.5'>
                    <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                      <span
                        data-asset-label
                        className={`text-ui break-words ${item.id === selected ? 'text-accent-text' : 'text-fg'}`}
                      >
                        {item.label}
                      </span>
                      {!item.enabled && <Badge>Disabled</Badge>}
                    </span>
                    <span data-asset-id className={label}>
                      {item.shortId}
                    </span>
                    <span data-asset-uses className={label}>
                      {item.uses === 1 ? '1 use' : `${item.uses} uses`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          }
        </>
      }
    </div>
  )
}
