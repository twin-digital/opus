import { createPortal } from 'react-dom'

export interface DropOverlayProps {
  /**
   * Draws inside the frame of the parent, with no portal. For a specimen.
   */
  contained?: boolean
}

/**
 * The cover of the viewport while a drag of files is over the page. It takes no pointer events and is hidden from a
 * screen reader.
 */
export const DropOverlay = ({ contained = false }: DropOverlayProps) => {
  const overlay = (
    <div
      data-drop-overlay
      aria-hidden='true'
      className={`${contained ? 'absolute' : 'fixed'} pointer-events-none inset-0 z-50 grid place-items-center p-4`}
    >
      <div className='absolute inset-3 rounded-sm border-2 border-dashed border-maker' />
      <p className='relative rounded-sm bg-surface px-4 py-2 text-ui text-fg'>
        Drop PNG files to add assets to the product
      </p>
    </div>
  )
  return contained ? overlay : createPortal(overlay, document.body)
}

// probe
