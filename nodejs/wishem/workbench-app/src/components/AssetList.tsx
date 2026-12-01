import type { ReactNode } from 'react'
import { Badge } from './Badge.js'
import type { AssetItem } from './assets.js'
import { Thumbnail } from './Thumbnail.js'
import { ZeroState } from './ZeroState.js'

export interface AssetListProps {
  items: readonly AssetItem[]
  bytesUrl: (hash: string) => string
  /**
   * Drawn below the header, or above the zero state.
   */
  controls?: ReactNode
}

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * A list with one read-only item for each asset: the thumbnail, the labels, the short ID, and the number of uses.
 * An item holds no control.
 */
export const AssetList = ({ items, bytesUrl, controls }: AssetListProps) => (
  <div className='min-w-0'>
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
        <ul>
          {items.map((item) => (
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
