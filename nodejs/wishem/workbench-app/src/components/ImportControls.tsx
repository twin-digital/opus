import { useRef } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import { IMPORT_TYPES } from '../tools/import-type.js'

export interface ImportResult {
  id: number
  name: string
  state: 'waiting' | 'importing' | 'imported' | 'failed'
  /**
   * The reason of a failure.
   */
  text?: string
}

export interface ImportControlsProps {
  results: readonly ImportResult[]
  /**
   * The number of files that were not read.
   */
  skipped: number
  note?: string
  /**
   * With no value, the button is disabled.
   */
  onFiles?: (files: File[]) => void
  onClear: () => void
}

const STATE_TEXT: Record<Exclude<ImportResult['state'], 'failed'>, string> = {
  waiting: 'Waiting',
  importing: 'Importing',
  imported: 'Imported',
}

const stateClass = (state: ImportResult['state']) =>
  state === 'imported' ? 'text-success-text'
  : state === 'failed' ? 'text-danger-text'
  : 'text-fg-muted'

const skippedText = (count: number) =>
  `${String(count)} ${count === 1 ? 'file was' : 'files were'} not imported. At most 20 files at a time.`

/**
 * The button `Import files`, the results of the current import, and the button `Clear results`.
 *
 * The results are one `status` element that is not atomic, so that a screen reader reads only the line that changed.
 * The file input is hidden and not in the tab order. The button opens it.
 */
export const ImportControls = ({ results, skipped, note, onFiles, onClear }: ImportControlsProps) => {
  const picker = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <div className='grid min-w-0 gap-2 px-4 py-2'>
      <div className='grid md:justify-items-start'>
        <Button ref={button} variant='maker' disabled={!onFiles} onClick={() => picker.current?.click()}>
          Import files
        </Button>
      </div>
      <input
        ref={picker}
        type='file'
        accept={IMPORT_TYPES.join(',')}
        multiple
        hidden
        tabIndex={-1}
        aria-hidden='true'
        onChange={(event) => {
          const input = event.currentTarget
          // The list of the input is live: the copy is made before the value is cleared.
          const files = Array.from(input.files ?? [])
          input.value = ''
          if (files.length > 0) {
            onFiles?.(files)
          }
        }}
      />
      {note !== undefined && <p className='text-control text-fg-muted'>{note}</p>}
      <div role='status' aria-atomic='false' className='min-w-0'>
        {results.length > 0 && (
          <ul className='grid gap-1'>
            {results.map((result) => (
              <li key={result.id} className='flex min-w-0 flex-wrap gap-x-2 text-control break-words'>
                <span className='min-w-0 text-fg [overflow-wrap:anywhere]'>{result.name}</span>
                <span
                  className={stateClass(result.state)}
                  {...(result.state === 'failed' ? { 'data-shown-error': '' } : {})}
                >
                  {result.state === 'failed' ? result.text : STATE_TEXT[result.state]}
                </span>
              </li>
            ))}
          </ul>
        )}
        {skipped > 0 && (
          <p data-shown-error='' className='text-control text-danger-text'>
            {skippedText(skipped)}
          </p>
        )}
      </div>
      {(results.length > 0 || skipped > 0) && (
        <div className='grid md:justify-items-start'>
          <Button
            variant='quiet'
            onClick={() => {
              onClear()
              button.current?.focus()
            }}
          >
            Clear results
          </Button>
        </div>
      )}
    </div>
  )
}
