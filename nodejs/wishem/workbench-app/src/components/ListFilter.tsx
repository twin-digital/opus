import { useRef, type ReactElement, type Ref } from 'react'
import { Button, TextInput } from '@thrashplay/wishem-ui'

export interface ListFilterProps {
  /**
   * The name of the box and its placeholder, for example `Filter entities`.
   */
  label: string
  value: string
  onChange: (value: string) => void
  /**
   * The text of the status region; `''` with no filter.
   */
  status: string
  inputRef?: Ref<HTMLInputElement>
}

/**
 * A search box with the button `Clear filter` while it has text, and a status region that only a screen reader reads.
 * Escape with text clears it and stops the event.
 */
export const ListFilter = ({ label, value, onChange, status, inputRef }: ListFilterProps): ReactElement => {
  const own = useRef<HTMLInputElement | null>(null)
  const setInput = (node: HTMLInputElement | null) => {
    own.current = node
    if (typeof inputRef === 'function') {
      inputRef(node)
    } else if (inputRef) {
      inputRef.current = node
    }
  }
  return (
    <div className='px-4 pb-2'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='min-w-0 flex-1'>
          <TextInput
            ref={setInput}
            type='search'
            aria-label={label}
            placeholder={label}
            value={value}
            onChange={(event) => {
              onChange(event.target.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && value !== '') {
                event.preventDefault()
                event.stopPropagation()
                onChange('')
              }
            }}
          />
        </div>
        {value !== '' && (
          <Button
            variant='quiet'
            onClick={() => {
              onChange('')
              own.current?.focus()
            }}
          >
            Clear filter
          </Button>
        )}
      </div>
      <p role='status' className='sr-only'>
        {status}
      </p>
    </div>
  )
}
