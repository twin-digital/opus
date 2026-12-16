import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface SplitterProps {
  /**
   * The accessible name, for example `Dock height`.
   */
  label: string
  /**
   * `vertical`: a line between two columns. `horizontal`: a line between two rows.
   */
  orientation: 'vertical' | 'horizontal'
  value: number
  min: number
  max: number
  /**
   * Gets each new value, in the range.
   */
  onChange: (value: number) => void
  /**
   * A double click or Enter.
   */
  onReset: () => void
  /**
   * 1: the value grows to the right or down. -1: to the left or up. Default 1.
   */
  direction?: 1 | -1
}

const STEP = 16
const STEP_SHIFT = 64

const frameClass = [
  'group relative flex shrink-0 touch-none items-center justify-center',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
  "[&:is(:hover,[data-force~='hover'],[data-force~='hover']_*,[data-dragging])>span]:bg-accent-text",
].join(' ')

const orientationClass = {
  vertical: 'w-2 cursor-col-resize self-stretch',
  horizontal: 'h-2 w-full cursor-row-resize',
} as const

const lineClass = {
  vertical: 'h-full w-px bg-line',
  horizontal: 'h-px w-full bg-line',
} as const

/**
 * A focusable `separator` that the person moves with the pointer or the keys. The caller owns the value, the range, and
 * the reset. The arrow keys of the axis of the splitter move the value by 16, and by 64 with Shift. Home and End give
 * the least and the largest value. Enter and a double click call `onReset`.
 */
export const Splitter = ({ label, orientation, value, min, max, onChange, onReset, direction = 1 }: SplitterProps) => {
  const drag = useRef<{ from: number; start: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const vertical = orientation === 'vertical'
  const clamp = (next: number) => Math.min(max, Math.max(min, next))
  const axis = (event: { clientX: number; clientY: number }) => (vertical ? event.clientX : event.clientY)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const grow = vertical ? 'ArrowRight' : 'ArrowDown'
    const shrink = vertical ? 'ArrowLeft' : 'ArrowUp'
    const step = event.shiftKey ? STEP_SHIFT : STEP
    const sign =
      event.key === grow ? direction
      : event.key === shrink ? -direction
      : 0
    if (sign !== 0) {
      event.preventDefault()
      onChange(clamp(value + sign * step))
    } else if (event.key === 'Home') {
      event.preventDefault()
      onChange(min)
    } else if (event.key === 'End') {
      event.preventDefault()
      onChange(max)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      onReset()
    }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { from: axis(event), start: value }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current === null) {
      return
    }
    onChange(clamp(drag.current.start + (axis(event) - drag.current.from) * direction))
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      role='separator'
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={`${String(value)} pixels`}
      data-dragging={dragging ? '' : undefined}
      className={`${frameClass} ${orientationClass[orientation]}`}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <span aria-hidden='true' className={lineClass[orientation]} />
    </div>
  )
}
