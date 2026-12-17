import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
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
  /**
   * The entity ID to outline. No value: no outline.
   */
  outline?: string
  /**
   * Gets the entity ID of each Alt+click on a view of the picture. The press reaches no view.
   */
  onPick?: (entity: string) => void
  children?: ReactNode
}

export const NO_VIEWS_MESSAGE =
  'The product has no React views. A view draws a component on the stage. Make one with a wish in Wishes, or add its files to product/views/react.'

export const NO_TYPE_MESSAGE =
  'The product has no component type. A view draws a component on the stage. Make a type and a view with a wish in Wishes, or add their files to product/model/definitions and product/views/react.'

export const KEYLESS_NOTE = 'No part of the game takes the keys. An input map gives the keys to the game.'

const KEYS_CLASS =
  'st-focus:border-maker-text st-focus:shadow-[inset_0_0_0_1px_var(--maker-text)] st-focus:outline-0 st-focus:outline-transparent st-focus-within:border-maker-text st-focus-within:shadow-[inset_0_0_0_1px_var(--maker-text)] st-focus-within:outline-0 st-focus-within:outline-transparent'

const ENTITY = '[data-wishem-entity]'

const MODIFIER_KEYS: ReadonlySet<string> = new Set(['Alt', 'Control', 'Shift', 'Meta'])
const PRESS_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const

const MOVE = 0.5

interface Ring {
  left: number
  top: number
  width: number
  height: number
}

const sameRings = (a: readonly Ring[], b: readonly Ring[]) =>
  a.length === b.length &&
  a.every(
    (ring, index) =>
      Math.abs(ring.left - b[index].left) < MOVE &&
      Math.abs(ring.top - b[index].top) < MOVE &&
      Math.abs(ring.width - b[index].width) < MOVE &&
      Math.abs(ring.height - b[index].height) < MOVE,
  )

/**
 * The rectangles of the wrappers of one entity in the picture, in pixels of the box. A wrapper is `display: contents`,
 * so the range of its content gives the union of the boxes of its children.
 */
const readRings = (box: HTMLElement, picture: HTMLElement, entity: string): Ring[] => {
  const origin = box.getBoundingClientRect()
  const rings: Ring[] = []
  for (const wrapper of picture.querySelectorAll(`[data-wishem-entity="${CSS.escape(entity)}"]`)) {
    const range = document.createRange()
    range.selectNodeContents(wrapper)
    const rect = range.getBoundingClientRect()
    if (rect.width !== 0 || rect.height !== 0) {
      rings.push({ left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height })
    }
  }
  return rings
}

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

interface OutlineLayerProps {
  layerRef: RefObject<HTMLDivElement | null>
  outline: string | undefined
}

/**
 * The layer of the rings. It keeps the rectangles in its own state, so that a move of a ring draws no other part of
 * the frame and starts no fit.
 */
const OutlineLayer = ({ layerRef, outline }: OutlineLayerProps) => {
  const [rings, setRings] = useState<readonly Ring[]>([])
  const shown = useRef<readonly Ring[]>([])
  useLayoutEffect(() => {
    // The layer follows the picture in the box.
    const outer = layerRef.current?.parentElement ?? null
    const inner = layerRef.current?.previousElementSibling ?? null
    const show = (next: readonly Ring[]) => {
      if (!sameRings(shown.current, next)) {
        shown.current = next
        setRings(next)
      }
    }
    if (outline === undefined || outer === null || !(inner instanceof HTMLElement)) {
      show([])
      return undefined
    }
    let request = 0
    const tick = () => {
      show(readRings(outer, inner, outline))
      request = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(request)
    }
  }, [layerRef, outline])

  return (
    <div ref={layerRef} data-stage-outline='' aria-hidden='true' className='pointer-events-none absolute inset-0'>
      {rings.map((ring, index) => (
        <div
          key={index}
          data-outline-ring=''
          className='absolute rounded-[2px] shadow-[0_0_0_2px_var(--ground)] outline-2 outline-offset-2 outline-accent-text'
          style={{ left: ring.left, top: ring.top, width: ring.width, height: ring.height }}
        />
      ))}
    </div>
  )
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
 *
 * With `onPick`, an Alt+click (primary button) on the picture gives `onPick` the ID of the nearest wrapper
 * `[data-wishem-entity]` inside the picture, and nothing on a free place. Capture listeners on `window` stop each
 * event of that press (`pointerdown` to `click`, and each `dblclick` with Alt) before a view or the focus rule sees it.
 * With `outline`, a layer above the picture draws one ring around each wrapper of that entity. The layer is
 * `aria-hidden`, takes no press, and changes no size. A `requestAnimationFrame` loop reads the rectangles.
 */
export const StageFrame = ({
  message,
  notes = [],
  takesKeys = false,
  frameRef,
  outline,
  onPick,
  children,
}: StageFrameProps) => {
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
  const layer = useRef<HTMLDivElement>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  const picks = message === undefined && onPick !== undefined

  const takeFocus = (event: ReactMouseEvent<HTMLElement>) => {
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
    // A move of a ring starts no fit.
    const mutation =
      typeof MutationObserver === 'undefined' ? undefined : (
        new MutationObserver((records) => {
          const marks = layer.current
          if (marks === null || !records.every((record) => marks.contains(record.target))) {
            later()
          }
        })
      )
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

  useLayoutEffect(() => {
    if (!picks) {
      return undefined
    }
    let swallow = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const release = () => {
      clearTimeout(timer)
      timer = undefined
      swallow = false
    }
    const handle = (event: Event) => {
      const inner = picture.current
      const target = event.target
      const inside = inner !== null && target instanceof Node && inner.contains(target)
      if (event.type === 'pointerdown') {
        clearTimeout(timer)
        timer = undefined
        const press = event as PointerEvent
        swallow = inside && press.button === 0 && press.isPrimary && press.altKey
        if (swallow) {
          press.stopImmediatePropagation()
          const wrapper = target instanceof Element ? target.closest(ENTITY) : null
          const entity =
            wrapper !== null && inner?.contains(wrapper) === true ? wrapper.getAttribute('data-wishem-entity') : null
          if (entity !== null) {
            pick.current?.(entity)
          }
        }
        return
      }
      const stop = inside && (swallow || (event.type === 'dblclick' && (event as globalThis.MouseEvent).altKey))
      if (stop) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      if (event.type === 'click') {
        swallow = false
      } else if (event.type === 'pointerup' && swallow) {
        clearTimeout(timer)
        timer = setTimeout(release, 0)
      }
    }
    const reset = (event: Event) => {
      if (event.type === 'keydown' && MODIFIER_KEYS.has((event as KeyboardEvent).key)) {
        return
      }
      release()
    }
    for (const type of PRESS_EVENTS) {
      window.addEventListener(type, handle, true)
    }
    window.addEventListener('pointercancel', reset, true)
    window.addEventListener('keydown', reset, true)
    return () => {
      release()
      for (const type of PRESS_EVENTS) {
        window.removeEventListener(type, handle, true)
      }
      window.removeEventListener('pointercancel', reset, true)
      window.removeEventListener('keydown', reset, true)
    }
  }, [picks])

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
          <div ref={box} className='relative'>
            {/* `translate` makes the picture the containing block of `fixed` elements. 178 px is the room of the lowest frame. */}
            <div
              ref={picture}
              {...{ [PICTURE_ATTRIBUTE]: '' }}
              className='relative isolate flow-root min-h-[178px] origin-top-left font-body text-[initial] [translate:0]'
            >
              {children}
            </div>
            <OutlineLayer layerRef={layer} outline={outline} />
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
