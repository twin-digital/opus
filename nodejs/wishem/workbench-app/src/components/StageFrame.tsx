import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ZeroState } from '@thrashplay/wishem-ui'

export interface StageFrameProps {
  /**
   * With a value, the zero state with this text, and no picture.
   */
  message?: string
  /**
   * A second line below the picture, such as the text of a link that is down.
   */
  note?: string
  children?: ReactNode
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[contenteditable]:not([contenteditable="false"]),[tabindex]:not([tabindex="-1"])'

/**
 * True when the content of the frame overflows and holds no element that takes the focus.
 */
const needsStop = (frame: HTMLElement): boolean =>
  (frame.scrollHeight > frame.clientHeight || frame.scrollWidth > frame.clientWidth) &&
  frame.querySelector(FOCUSABLE) === null

/**
 * The frame of the picture of the product. The picture gets no color and no font from the frame.
 *
 * The frame takes the height of the picture up to the free room of the run area, and scrolls in both directions above
 * it. When the picture overflows and holds no focusable element, the frame gets `tabIndex=0`, so that the keyboard
 * reaches the scroll. A picture with a focusable element keeps its own keys.
 */
export const StageFrame = ({ message, note, children }: StageFrameProps) => {
  const frame = useRef<HTMLElement>(null)
  const [stop, setStop] = useState(false)

  useEffect(() => {
    const node = frame.current
    if (node === null) {
      return undefined
    }
    const check = () => {
      setStop(needsStop(node))
    }
    check()
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(check)
    resize?.observe(node)
    if (node.firstElementChild !== null) {
      resize?.observe(node.firstElementChild)
    }
    const mutation = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(check)
    mutation?.observe(node, { subtree: true, childList: true, attributes: true })
    return () => {
      resize?.disconnect()
      mutation?.disconnect()
    }
  })

  return (
    <section
      ref={frame}
      aria-label='Stage'
      tabIndex={stop ? 0 : undefined}
      className='min-h-[212px] flex-initial overflow-auto rounded-sm border border-line bg-ground p-4'
    >
      {message === undefined ?
        <>
          <div className='font-body text-[initial]'>{children}</div>
          {note !== undefined && <p className='mt-2 text-ui text-fg-muted'>{note}</p>}
        </>
      : <div className='h-[180px]'>
          <ZeroState label='Stage' message={message} />
        </div>
      }
    </section>
  )
}
