import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Id } from '@thrashplay/wishem-core'
import { Badge } from '@thrashplay/wishem-ui'
import { NewTypeForm, type NewType } from './NewTypeForm.js'
import { countText } from './type-edit.js'
import type { LooseFile, TypeRow } from './type-list.js'

export interface ComponentTypeListProps {
  rows: readonly TypeRow[]
  loose: readonly LooseFile[]
  /**
   * The new component type. With no value, `New component type` is disabled.
   */
  newType?: NewType
  /**
   * Opens the component type panel of the type. With no value, a row opens nothing.
   */
  onOpen?: (type: Id) => void
}

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * The inside of the section `Component types`: the title row with the count, `NewTypeForm`, a row for each type, and
 * the group `No component type`. The rows have one tab stop, and the arrow keys move the focus.
 */
export const ComponentTypeList = ({ rows, loose, newType, onOpen }: ComponentTypeListProps): ReactNode => {
  const listRef = useRef<HTMLUListElement>(null)
  const [active, setActive] = useState<Id>()
  const stop = rows.some((row) => row.id === active) ? active : rows[0]?.id

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target =
      event.key === 'ArrowDown' ? index + 1
      : event.key === 'ArrowUp' ? index - 1
      : event.key === 'Home' ? 0
      : event.key === 'End' ? rows.length - 1
      : undefined
    if (target === undefined) {
      return
    }
    event.preventDefault()
    const id = rows[Math.min(Math.max(target, 0), rows.length - 1)].id
    listRef.current?.querySelector<HTMLElement>(`[data-type-row="${CSS.escape(id)}"]`)?.focus()
  }

  return (
    <>
      <div className='flex items-baseline gap-2 px-4 py-2'>
        <span className={label}>Component types</span>
        <span data-type-count className='font-mono text-label text-fg-muted'>
          {String(rows.length)}
        </span>
      </div>
      <NewTypeForm newType={newType} />
      {rows.length === 0 ?
        <p className='px-4 py-2 text-small text-fg-muted'>No component types yet.</p>
      : <ul ref={listRef} aria-label='Component types'>
          {rows.map((row, index) => (
            <li key={row.id}>
              <button
                type='button'
                data-type-row={row.id}
                tabIndex={row.id === stop ? 0 : -1}
                onFocus={() => {
                  setActive(row.id)
                }}
                onClick={() => {
                  onOpen?.(row.id)
                }}
                onKeyDown={(event) => {
                  move(event, index)
                }}
                className='grid w-full gap-0.5 px-4 py-2 text-start hover:bg-ground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent st-focus-visible:outline-2 st-focus-visible:-outline-offset-2 st-focus-visible:outline-accent'
              >
                <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                  <span className='text-ui break-words text-fg'>{row.label}</span>
                  {(row.script || row.view) && (
                    <span data-type-badges className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                      {row.script && <Badge>Script</Badge>}
                      {row.view && <Badge>View</Badge>}
                    </span>
                  )}
                </span>
                <span className={label}>{countText(row.uses)}</span>
              </button>
            </li>
          ))}
        </ul>
      }
      {loose.length > 0 && (
        <div data-loose-files className='border-t border-line'>
          <div className='px-4 py-2'>
            <span className={label}>No component type</span>
          </div>
          <p className='px-4 text-small text-fg-muted'>
            The sidecar of each file names no component type of the model.
          </p>
          <ul aria-label='No component type'>
            {loose.map((file) => (
              <li key={file.sidecar} className='flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-1'>
                <span className='font-mono text-small break-all text-fg'>{file.file}</span>
                <Badge>{file.kind === 'script' ? 'Script' : 'View'}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
