import type { ByteEntry } from '@thrashplay/wishem-core'
import { Button, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useImperativeHandle, useRef, useState, type ChangeEvent, type Ref } from 'react'
import { headerFacts } from './assets.js'
import type { ChangeOutcome } from './FieldRow.js'
import { FAILED } from './use-structure-action.js'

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
  /**
   * Replaces the image with the file. With no value, `Replace image` is disabled.
   */
  onReplace?: (file: File) => Promise<ChangeOutcome>
  /**
   * The media types of the file picker. With no value, `Replace image` is disabled.
   */
  accept?: readonly string[]
  /**
   * Gets the function that opens the file picker, for the row menu.
   */
  pickerRef?: Ref<(() => void) | undefined>
  /**
   * The first state, for the style guide.
   */
  initial?: { phase?: 'uploading'; error?: string }
}

const term = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * The large thumbnail of an asset and its media type, size, and uses. The list goes below the picture in a narrow column.
 */
export const AssetHeader = ({
  hash,
  bytesUrl,
  entry,
  uses,
  onReplace,
  accept,
  pickerRef,
  initial,
}: AssetHeaderProps) => {
  const [uploading, setUploading] = useState(initial?.phase === 'uploading')
  const [error, setError] = useState(initial?.error)
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const open = () => {
    setError(undefined)
    input.current?.click()
  }
  useImperativeHandle(pickerRef, () => (onReplace && accept ? open : undefined))

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || !onReplace || busy.current) {
      return
    }
    busy.current = true
    setError(undefined)
    setUploading(true)
    const done = (reason?: string) => {
      busy.current = false
      if (mounted.current) {
        setError(reason)
        setUploading(false)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onReplace(file)
    } catch (thrown) {
      console.error(thrown)
      done(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        done(outcome.saved ? undefined : outcome.reason)
      },
      (thrown: unknown) => {
        console.error(thrown)
        done(FAILED)
      },
    )
  }

  const facts = headerFacts(hash, entry, uses)
  const rows: [string, string][] = [
    ['Media type', facts.mediaType],
    ['Size', facts.size],
    ['Uses', facts.uses],
  ]
  return (
    <div className='flex flex-wrap gap-4 px-4 py-2'>
      <Thumbnail hash={hash} bytesUrl={bytesUrl} size='large' />
      <div className='grid min-w-56 flex-1 content-start gap-1'>
        <dl className='grid gap-1'>
          {rows.map(([name, value]) => (
            <div key={name} className='flex flex-wrap gap-x-3'>
              <dt className={term}>{name}</dt>
              <dd className='text-ui text-fg'>{value}</dd>
            </div>
          ))}
        </dl>
        <div className='-ms-3 grid justify-items-start gap-1'>
          <input
            ref={input}
            type='file'
            data-replace-picker=''
            hidden
            tabIndex={-1}
            disabled={!onReplace || !accept}
            accept={accept?.join(',')}
            onChange={pick}
          />
          <Button variant='quiet' disabled={!onReplace || !accept} loading={uploading} onClick={open}>
            Replace image
          </Button>
          {error !== undefined && (
            <p role='alert' className='ps-3 text-ui break-words text-danger-text'>
              {`The image is not replaced. ${error}`.trim()}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
