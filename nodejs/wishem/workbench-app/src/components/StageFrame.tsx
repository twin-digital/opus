import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ZeroState } from '@thrashplay/wishem-ui'
import { stageScale } from './stage-scale.js'
import { PICTURE_ATTRIBUTE, scopeViewStyles } from './stage-scope.js'

export interface StageFrameProps {
  /**
   * With a value, the zero state with this text, and no picture.
   */
  message?: string
  /**
   * Lines below the picture, such as the text of a link that is down.
   */
  notes?: readonly string[]
  /**
   * The frame is a stop of the keyboard and has the focus look of a text control.
   */
  takesKeys?: boolean
  /**
   * Gets the element of the frame. Give the same function at each draw.
   */
  frameRef?: (element: HTMLElement | null) => void
  children?: ReactNode
}

export const NO_VIEWS_MESSAGE =
  'The product has no React views. A view draws a component on the stage. Make one with a wish in Wishes, or add its files to product/views/react.'

export const NO_TYPE_MESSAGE =
  'The product has no component type. A view draws a component on the stage. Make a type and a view with a wish in Wishes, or add their files to product/model/definitions and product/views/react.'

export const KEYLESS_NOTE = 'No part of the game takes the keys. An input map gives the keys to the game.'

const KEYS_CLASS =
  'st-focus:border-maker-text st-focus:shadow-[inset_0_0_0_1px_var(--maker-text)] st-focus:outline-0 st-focus:outline-transparent st-focus-within:border-maker-text st-focus-within:shadow-[inset_0_0_0_1px_var(--maker-text)] st-focus-within:outline-0 st-focus-within:outline-transparent'

const NO_TAB_STOP = '[tabindex="-1"]'

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[contenteditable]:not([contenteditable="false"]),[tabindex]:not([tabindex="-1"])'

/**
 * True when the content of the frame overflows and holds no element that takes the focus.
 */
const needsStop = (frame: HTMLElement): boolean =>
  (frame.scrollHeight > frame.clientHeight || frame.scrollWidth > frame.clientWidth) &&
  frame.querySelector(FOCUSABLE) === null

/**
 * Scales the picture down to the free room of the frame. The box of the picture takes the scaled size, so that the
 * layout and the scroll of the frame use it. The picture keeps its layout width.
 */
const fit = (frame: HTMLElement, box: HTMLElement, picture: HTMLElement) => {
  const { scrollTop, scrollLeft } = frame
  // The measure uses the natural size, with no scroll bar in the frame.
  frame.style.overflow = 'hidden'
  box.style.width = box.style.height = ''
  picture.style.width = picture.style.transform = ''

  const natural = { width: picture.scrollWidth, height: picture.scrollHeight }
  const style = getComputedStyle(frame)
  const outside = [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth]
  const notes = box.nextElementSibling
  if (notes instanceof HTMLElement) {
    outside.push(getComputedStyle(notes).marginTop, `${String(notes.offsetHeight)}px`)
  }
  const free = {
    width: picture.offsetWidth,
    height: Math.floor(outside.reduce((room, size) => room - parseFloat(size), frame.getBoundingClientRect().height)),
  }

  const factor = stageScale(free, natural)
  if (factor < 1) {
    picture.style.width = `${String(free.width)}px`
    picture.style.transform = `scale(${String(factor)})`
    box.style.width = `${String(Math.floor(natural.width * factor))}px`
    box.style.height = `${String(Math.floor(natural.height * factor))}px`
  } else if (natural.height > picture.offsetHeight) {
    // A positioned element gives no height to the layout.
    box.style.height = `${String(natural.height)}px`
  }

  frame.style.overflow = ''
  frame.scrollTop = scrollTop
  frame.scrollLeft = scrollLeft
}

/**
 * The frame of the picture of the product. The picture gets no color and no font from the frame.
 *
 * The frame takes the height of the picture up to the free room of the run area. It scales a larger picture down by
 * `stageScale`, and scrolls in both directions when the scaled picture is still larger. When the picture overflows and
 * holds no focusable element, the frame gets `tabIndex=0`, so that the keyboard reaches the scroll. A picture with a
 * focusable element keeps its own keys. With `takesKeys`, the frame always has `tabIndex=0`. A picture with no focusable
 * element that does not overflow gives the frame `tabIndex=-1`, so that a click can focus it.
 *
 * With no `takesKeys`, a `mousedown` on a free place of the picture moves the focus to the last focused element of the
 * picture, else to its first focusable element, else to the frame, which then shows `KEYLESS_NOTE`. A control of a view
 * and an element with `tabindex="-1"` keep their behavior. The frame shows the focus look while the focus is in it.
 *
 * The picture is a closed area. Its top left corner is the origin of each `absolute` and `fixed` element of a view, and
 * the frame clips them. No `z-index` of a view leaves the stacking context of the picture. An element that reaches past
 * the right or the bottom edge counts for the size of the picture.
 */
export const StageFrame = ({ message, notes = [], takesKeys = false, frameRef, children }: StageFrameProps) => {
  const frame = useRef<HTMLElement | null>(null)
  const setFrame = useCallback(
    (element: HTMLElement | null) => {
      frame.current = element
      frameRef?.(element)
      return () => {
        frame.current = null
        frameRef?.(null)
      }
    },
    [frameRef],
  )
  const box = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLDivElement>(null)
  const [stop, setStop] = useState(false)
  const [bare, setBare] = useState(false)
  const [keyless, setKeyless] = useState(false)
  const last = useRef<HTMLElement | null>(null)

  const takeFocus = (event: MouseEvent<HTMLElement>) => {
    const node = frame.current
    const inner = picture.current
    if (takesKeys || node === null || inner === null || !(event.target instanceof Element)) {
      return
    }
    const match = event.target.closest(FOCUSABLE)
    if (match !== null && match !== node && inner.contains(match)) {
      return
    }
    const own = event.target.closest(NO_TAB_STOP)
    if (own !== null && inner.contains(own)) {
      return
    }
    if (event.nativeEvent.defaultPrevented) {
      if (node.contains(document.activeElement)) {
        return
      }
    } else {
      event.preventDefault()
    }
    const record = last.current
    const element =
      record?.isConnected === true && inner.contains(record) && record.matches(`${FOCUSABLE},${NO_TAB_STOP}`) ?
        record
      : (inner.querySelector<HTMLElement>(FOCUSABLE) ?? node)
    if (element === node) {
      setKeyless(true)
    }
    element.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const node = frame.current
    if (node === null) {
      return undefined
    }
    const outer = box.current
    const inner = picture.current
    let request: number | undefined
    // An update in the next frame gives no loop of the resize observer.
    const later = () => {
      request ??= requestAnimationFrame(update)
    }
    const mutation = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(later)
    const update = () => {
      request = undefined
      if (outer !== null && inner !== null) {
        fit(node, outer, inner)
      }
      setStop(needsStop(node))
      const holds = inner !== null && inner.querySelector(FOCUSABLE) !== null
      setBare(inner !== null && !holds)
      if (holds || inner === null) {
        setKeyless(false)
      }
      // The style changes of `fit` start no new update.
      mutation?.takeRecords()
    }
    update()
    const unscope = inner === null ? undefined : scopeViewStyles(inner)
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(later)
    // The parent shows a change of the free room that does not change the size of the frame.
    for (const element of [node, node.parentElement, inner]) {
      if (element !== null) {
        resize?.observe(element)
      }
    }
    mutation?.observe(node, { subtree: true, childList: true, characterData: true, attributes: true })
    // An image that loads can change the width of the picture with no other event.
    node.addEventListener('load', later, true)
    const record = (event: FocusEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target !== node && inner?.contains(target) === true) {
        last.current = target
      }
    }
    node.addEventListener('focusin', record)
    return () => {
      node.removeEventListener('focusin', record)
      resize?.disconnect()
      mutation?.disconnect()
      unscope?.()
      node.removeEventListener('load', later, true)
      if (request !== undefined) {
        cancelAnimationFrame(request)
      }
    }
  })

  const shownNotes = keyless && !takesKeys ? [...notes, KEYLESS_NOTE] : notes

  return (
    <section
      ref={setFrame}
      aria-label='Stage'
      tabIndex={
        takesKeys || stop ? 0
        : bare ?
          -1
        : undefined
      }
      onMouseDown={message === undefined ? takeFocus : undefined}
      className={`min-h-[212px] flex-initial overflow-auto rounded-sm border border-line bg-ground p-4 ${KEYS_CLASS}`}
    >
      {message === undefined ?
        <>
          <div ref={box}>
            {/* `translate` makes the picture the containing block of `fixed` elements. 178 px is the room of the lowest frame. */}
            <div
              ref={picture}
              {...{ [PICTURE_ATTRIBUTE]: '' }}
              className='relative isolate flow-root min-h-[178px] origin-top-left font-body text-[initial] [translate:0]'
            >
              {children}
            </div>
          </div>
          {shownNotes.length > 0 && (
            <div className='relative z-10 mt-2 bg-ground text-ui text-fg-muted'>
              {shownNotes.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
        </>
      : <div className='h-[180px]'>
          <ZeroState label='Stage' message={message} />
        </div>
      }
    </section>
  )
}
