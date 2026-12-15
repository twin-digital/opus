import type { ByteEntry, Id } from '@thrashplay/wishem-core'
import { Button, Thumbnail } from '@thrashplay/wishem-ui'
import { useId, useState } from 'react'
import { headerFacts } from './assets.js'
import { CostLine } from './CostLine.js'
import { shortId } from './entity-name.js'
import { PixelView } from './PixelView.js'

export interface ImageTabHeadProps {
  label: string
  /**
   * The ID of the asset.
   */
  id: Id
  /**
   * The hash of the active picture. With no hash, the thumbnail shows `no image`.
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
  /**
   * What the stages of the pipeline spent, in US dollars. It shows when it is above zero.
   */
  cost?: number
  /**
   * Shows the enlarged picture at first, for the style guide.
   */
  initialEnlarged?: boolean
}

/**
 * The head of an image tab: the picture, the label and the ID of the asset, its media type, picture size, and uses, and
 * the enlarged picture.
 */
export const ImageTabHead = ({
  label,
  id,
  hash,
  bytesUrl,
  entry,
  uses,
  cost = 0,
  initialEnlarged = false,
}: ImageTabHeadProps) => {
  const [enlarged, setEnlarged] = useState(initialEnlarged)
  const region = useId()
  const facts = headerFacts(hash, entry, uses)
  return (
    <div className='grid min-w-0 gap-2 border-b border-line px-3 py-2'>
      <div className='flex min-w-0 flex-wrap items-start gap-3'>
        <Thumbnail hash={hash} bytesUrl={bytesUrl} size='large' />
        <div className='grid min-w-0 flex-1 content-start gap-1'>
          <div className='flex min-w-0 flex-wrap items-baseline gap-x-2'>
            <h2 className='min-w-0 text-ui font-semibold break-words text-fg'>{label}</h2>
            <span className='font-mono text-label font-medium text-fg-muted uppercase'>{shortId(id)}</span>
          </div>
          <p className='text-ui text-fg-muted'>{[facts.mediaType, facts.size, facts.uses].join(' · ')}</p>
          <CostLine label='Cost' cost={cost > 0 ? cost : undefined} />
          <div>
            <Button
              variant='quiet'
              aria-expanded={enlarged}
              aria-controls={enlarged ? region : undefined}
              onClick={() => {
                setEnlarged(!enlarged)
              }}
            >
              Enlarged view
            </Button>
          </div>
        </div>
      </div>
      {enlarged && (
        <div
          id={region}
          data-enlarged=''
          role='region'
          aria-label='Enlarged view'
          tabIndex={0}
          className='max-h-72 min-w-0 overflow-auto st-focus-visible:outline-2 st-focus-visible:-outline-offset-2 st-focus-visible:outline-maker-text'
        >
          <PixelView hash={hash} bytesUrl={bytesUrl} entry={entry} />
        </div>
      )}
    </div>
  )
}
