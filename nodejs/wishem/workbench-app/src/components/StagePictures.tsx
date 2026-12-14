import type { RunView } from '@thrashplay/wishem-image-pipeline'
import { Button, Thumbnail } from '@thrashplay/wishem-ui'
import { useState } from 'react'
import { LIST_LIMIT } from './list-limit.js'

export interface StagePicturesProps {
  /**
   * The pictures of `runs`, oldest first.
   */
  runs: RunView['runs']
  bytesUrl: (hash: string) => string
}

/**
 * The pictures of a stage, newest first: the first `LIST_LIMIT`, and the button `Show all <count>`.
 */
export const StagePictures = ({ runs, bytesUrl }: StagePicturesProps) => {
  const [all, setAll] = useState(false)
  if (runs.length === 0) {
    return <p className='text-small text-fg-muted'>No pictures yet.</p>
  }
  const newest = runs.toReversed()
  return (
    <div className='grid justify-items-start gap-2'>
      <ul className='grid gap-2'>
        {(all ? newest : newest.slice(0, LIST_LIMIT)).map(({ image, label }, index) => (
          <li key={`${runs.length - index}-${image}`} data-picture className='flex min-w-0 items-center gap-2'>
            <Thumbnail hash={image} bytesUrl={bytesUrl} />
            <span className='min-w-0 text-ui break-words'>{label}</span>
          </li>
        ))}
      </ul>
      {!all && runs.length > LIST_LIMIT && (
        <Button
          variant='quiet'
          onClick={() => {
            setAll(true)
          }}
        >
          Show all {runs.length}
        </Button>
      )}
    </div>
  )
}
