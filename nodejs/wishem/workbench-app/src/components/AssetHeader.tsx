import type { ByteEntry } from '@thrashplay/wishem-core'
import { Thumbnail } from '@thrashplay/wishem-ui'
import { headerFacts } from './assets.js'

export interface AssetHeaderProps {
  /**
   * The hash of the picture. With no hash, the thumbnail shows `no image`.
   */
  hash?: string
  bytesUrl: (hash: string) => string
  /**
   * The entry of the hash in the byte index. With no entry, the facts are `unknown`.
   */
  entry?: ByteEntry
  /**
   * The number of uses of the asset.
   */
  uses: number
}

const term = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * The large thumbnail of an asset and its media type, size, and uses. The list goes below the picture in a narrow column.
 */
export const AssetHeader = ({ hash, bytesUrl, entry, uses }: AssetHeaderProps) => {
  const facts = headerFacts(hash, entry, uses)
  const rows: [string, string][] = [
    ['Media type', facts.mediaType],
    ['Size', facts.size],
    ['Uses', facts.uses],
  ]
  return (
    <div className='flex flex-wrap gap-4 px-4 py-2'>
      <Thumbnail hash={hash} bytesUrl={bytesUrl} size='large' />
      <dl className='grid min-w-56 flex-1 content-start gap-1'>
        {rows.map(([name, value]) => (
          <div key={name} className='flex flex-wrap gap-x-3'>
            <dt className={term}>{name}</dt>
            <dd className='text-ui text-fg'>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
