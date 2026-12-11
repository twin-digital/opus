import { useId, type ReactNode } from 'react'
import { Button } from './Button.js'

export interface PanelProps {
  /**
   * Drawn as a heading 2.
   */
  title?: string
  /**
   * Content at the end of the header, for example a badge.
   */
  headerEnd?: ReactNode
  footer?: ReactNode
  children: ReactNode
  /**
   * Only with `onFold`. A folded panel shows only its header. The body and the footer stay mounted and hidden. Default
   * false.
   */
  folded?: boolean
  /**
   * Draws the fold button at the start of the header. It gets the other state.
   */
  onFold?: (folded: boolean) => void
}

/**
 * A `surface` box with a body, an optional header, and an optional footer. The header shows when the panel has a
 * title that is not empty, or header content. The footer puts its content at the end of the line.
 */
export const Panel = ({ title, headerEnd, footer, children, folded = false, onFold }: PanelProps) => {
  const bodyId = useId()
  const hasContent = (node: ReactNode) => node !== undefined && node !== null && node !== false
  const hasTitle = title !== undefined && title !== ''
  const hasHeader = hasTitle || hasContent(headerEnd) || onFold !== undefined
  const isFolded = onFold !== undefined && folded
  const name = title ?? ''
  const hasFooter = hasContent(footer)
  return (
    <div className='flex min-w-0 flex-col rounded-md border border-line bg-surface shadow-sm'>
      {hasHeader && (
        <div
          data-slot='header'
          className={`flex items-center gap-2 px-3 py-2 ${isFolded ? '' : 'border-b border-line'}`}
        >
          {onFold && (
            <Button
              variant='quiet'
              accessibleName={`${folded ? 'Open' : 'Fold'} ${name}`.trim()}
              aria-expanded={!folded}
              aria-controls={bodyId}
              onClick={() => {
                onFold(!folded)
              }}
            >
              <span aria-hidden='true'>{folded ? '▸' : '▾'}</span>
            </Button>
          )}
          {hasTitle && <h2 className='min-w-0 truncate text-control font-semibold'>{title}</h2>}
          {hasContent(headerEnd) && <div className='ml-auto shrink-0'>{headerEnd}</div>}
        </div>
      )}
      <div id={bodyId} data-slot='body' hidden={isFolded} className='grid grid-cols-[minmax(0,1fr)] gap-2.5 p-3'>
        {children}
      </div>
      {hasFooter && (
        <div
          data-slot='footer'
          hidden={isFolded}
          className='flex flex-wrap justify-end gap-2 border-t border-line px-3 py-2'
        >
          {footer}
        </div>
      )}
    </div>
  )
}
