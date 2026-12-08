import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge, Thumbnail, ZeroState } from '@thrashplay/wishem-ui'
import type { AssetItem } from './assets.js'
import { LIST_LIMIT, shownItems } from './list-limit.js'
import { LongListLine } from './LongListLine.js'

export interface AssetListProps {
  items: readonly AssetItem[]
  bytesUrl: (hash: string) => string
  /**
   * Drawn below the header, or above the zero state.
   */
  controls?: ReactNode
  /**
   * The first state of a long list: all items shown. For the style guide and the tests.
   */
  initialShowAll?: boolean
}

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * A list with one read-only item for each shown asset: the thumbnail, the labels, the short ID, and the number of uses.
 * An item holds no control. A long list shows the last `LIST_LIMIT` assets until the person asks for all of them.
 */
export const AssetList = ({ items, bytesUrl, controls, initialShowAll }: AssetListProps) => {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const focusLost = useRef(false)
  const [showAll, setShowAll] = useState(initialShowAll ?? false)
  const { shown, long } = shownItems(items, showAll)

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
  })

  return (
    <div ref={root} tabIndex={-1} className='min-w-0 outline-none'>
      {items.length === 0 ?
        <>
          {controls}
          <div className='h-32'>
            <ZeroState label='Assets' message='No assets yet.' />
          </div>
        </>
      : <>
          <div data-assets-header className='flex items-center justify-between px-4 py-2'>
            <span className={label}>Assets</span>
            <span className={label}>{items.length}</span>
          </div>
          {controls}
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
          <ul id={`${id}-items`} aria-describedby={long ? `${id}-shown` : undefined}>
            {shown.map((item) => (
              <li key={item.id} className='flex min-w-0 gap-3 px-4 py-2'>
                <Thumbnail hash={item.hash} bytesUrl={bytesUrl} />
                <div className='grid min-w-0 flex-1 content-start gap-0.5'>
                  <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                    <span data-asset-label className='text-ui break-words text-fg'>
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
        </>
      }
    </div>
  )
}
