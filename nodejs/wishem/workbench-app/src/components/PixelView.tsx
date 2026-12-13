import type { ByteEntry } from '@thrashplay/wishem-core'
import { useLayoutEffect, useMemo, useState } from 'react'
import { PIXEL_VIEW_LIMIT, pixelLabels, pixelZoom } from './pixel-view.js'

export interface PixelViewProps {
  /**
   * The hash of the image. With no hash, the view shows `no image`.
   */
  hash?: string
  bytesUrl: (hash: string) => string
  /**
   * The entry of the hash in the byte index. With no entry or no picture size, the view shows `size unknown`.
   */
  entry?: ByteEntry
  /**
   * The first state. `not-shown` and `held` are for a specimen: `held` ignores the events of the image. Default: `loading`.
   */
  initial?: 'loading' | 'not-shown' | 'held'
  /**
   * A fixed room for the grid in pixels: the grid area less its border and the room for the outer numbers. With
   * none, the component measures the grid area.
   */
  areaWidth?: number
}

interface State {
  hash: string | undefined
  bytesUrl: PixelViewProps['bytesUrl']
  /**
   * Counts the pairs, so that each pair has its own `img`.
   */
  generation: number
  status: 'loading' | 'shown' | 'failed'
}

// The border of the grid (2 px) and the room of 6 px on each side for the outer numbers.
const AREA_ROOM = 14

const label = 'font-mono text-label font-medium text-fg-muted'
const note = 'text-ui text-fg-muted'

const addressOf = (hash: string, bytesUrl: PixelViewProps['bytesUrl']): string | undefined => {
  try {
    return bytesUrl(hash)
  } catch {
    return undefined
  }
}

/**
 * The room for the grid in the element. Follows the size of the element when the browser has
 * `ResizeObserver`.
 */
const useMeasuredWidth = (element: HTMLElement | null): number => {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!element) {
      return
    }
    const update = () => {
      setWidth(element.clientWidth - AREA_ROOM)
    }
    update()
    if (typeof ResizeObserver !== 'function') {
      return
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [element])
  return width
}

/**
 * The image of an asset with one square for each pixel, lines between the pixels, and numbered columns and rows.
 *
 * The states loading and not shown belong to the pair (`hash`, `bytesUrl`). A new pair starts again with a new `img`.
 * The image is decorative. The grid area takes the focus only when it scrolls.
 */
export const PixelView = ({ hash, bytesUrl, entry, initial = 'loading', areaWidth }: PixelViewProps) => {
  const [state, setState] = useState<State>({
    hash,
    bytesUrl,
    generation: 0,
    status: initial === 'not-shown' ? 'failed' : 'loading',
  })
  let current = state
  if (state.hash !== hash || state.bytesUrl !== bytesUrl) {
    current = { hash, bytesUrl, generation: state.generation + 1, status: 'loading' }
    setState(current)
  }
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const measured = useMeasuredWidth(area)

  const width = hash === undefined ? undefined : entry?.width
  const height = hash === undefined ? undefined : entry?.height
  const size = width === undefined || height === undefined ? undefined : { width, height }
  const fits = size !== undefined && size.width <= PIXEL_VIEW_LIMIT && size.height <= PIXEL_VIEW_LIMIT
  const address = useMemo(
    () => (hash === undefined || !fits ? undefined : addressOf(hash, bytesUrl)),
    [hash, bytesUrl, fits],
  )
  const text =
    hash === undefined ? 'no image'
    : size === undefined ? 'size unknown'
    : !fits ? `The pixel view shows images up to ${PIXEL_VIEW_LIMIT} × ${PIXEL_VIEW_LIMIT} px.`
    : address === undefined || current.status === 'failed' ? 'not shown'
    : undefined

  const settle = (status: 'shown' | 'failed') => {
    if (initial !== 'held') {
      setState((previous) => (previous.generation === current.generation ? { ...previous, status } : previous))
    }
  }

  const grid = () => {
    if (size === undefined) {
      return null
    }
    const room = areaWidth ?? measured
    const zoom = pixelZoom(size.width, size.height, room)
    const across = size.width * zoom
    const down = size.height * zoom
    const scrolls = across > room
    // The center of a column or a row, after the border of 1 px.
    const center = (index: number) => 1 + (index + 0.5) * zoom
    return (
      <div className='flex'>
        <div aria-hidden='true' className={`relative mt-4 w-[calc(2ch+0.24em)] shrink-0 ${label}`}>
          {pixelLabels(size.height, zoom).map((row) => (
            <span
              key={row}
              data-pixel-row={row}
              className='absolute right-0 -translate-y-1/2 leading-4'
              style={{ top: center(row) }}
            >
              {row}
            </span>
          ))}
        </div>
        <div
          ref={setArea}
          {...(scrolls ? { role: 'region', 'aria-label': 'Pixel view', tabIndex: 0 } : {})}
          className='min-w-0 flex-1 overflow-x-auto st-focus-visible:outline-2 st-focus-visible:-outline-offset-2 st-focus-visible:outline-maker-text'
        >
          <div className='w-max px-1.5'>
            <div aria-hidden='true' className={`relative h-4 ${label}`}>
              {pixelLabels(size.width, zoom).map((column) => (
                <span
                  key={column}
                  data-pixel-col={column}
                  className='absolute top-0 -translate-x-1/2 leading-4'
                  style={{ left: center(column) }}
                >
                  {column}
                </span>
              ))}
            </div>
            <div
              data-pixel-zoom={zoom}
              className='relative box-content border border-line bg-ground'
              style={{ width: across, height: down }}
            >
              <img
                key={current.generation}
                src={address}
                alt=''
                draggable={false}
                onLoad={() => {
                  settle('shown')
                }}
                onError={() => {
                  settle('failed')
                }}
                className={`block max-w-none [image-rendering:pixelated] ${current.status === 'loading' ? 'invisible' : ''}`}
                style={{ width: across, height: down }}
              />
              <svg
                aria-hidden='true'
                width={across}
                height={down}
                className='pointer-events-none absolute top-0 left-0 stroke-control-border'
              >
                {Array.from({ length: size.width - 1 }, (_, index) => {
                  const x = (index + 1) * zoom + 0.5
                  return <line key={index} data-pixel-line='col' x1={x} x2={x} y1={0} y2={down} />
                })}
                {Array.from({ length: size.height - 1 }, (_, index) => {
                  const y = (index + 1) * zoom + 0.5
                  return <line key={index} data-pixel-line='row' x1={0} x2={across} y1={y} y2={y} />
                })}
              </svg>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div data-pixel-view className='grid grid-cols-[minmax(0,1fr)] gap-1 px-4 py-2'>
      <div data-pixel-label className={`flex flex-wrap gap-x-3 uppercase ${label}`}>
        <span>Pixel view</span>
        {size === undefined ? null : (
          <span>
            {size.width} × {size.height} px
          </span>
        )}
      </div>
      {text === undefined ? grid() : <p className={note}>{text}</p>}
    </div>
  )
}
