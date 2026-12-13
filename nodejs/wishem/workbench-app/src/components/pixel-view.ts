/**
 * The largest width and height in pixels of an image that the pixel view draws.
 */
export const PIXEL_VIEW_LIMIT = 64

const MIN_ZOOM = 4
const MAX_ZOOM = 32
const MAX_HEIGHT = 512
// The least distance in pixels between a number of the step and the last number.
const MIN_GAP = 20

/**
 * The size in screen pixels of the square of one image pixel: the largest integer from 4 to 32 for which the image
 * fits in the room for the grid (`areaWidth`) and in a height of 512 pixels.
 */
export const pixelZoom = (width: number, height: number, areaWidth: number): number =>
  Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(areaWidth / width), Math.floor(MAX_HEIGHT / height)))

/**
 * The distance between two numbered columns or rows at a zoom.
 */
export const labelStep = (zoom: number): 1 | 4 | 8 =>
  zoom >= 20 ? 1
  : zoom >= 5 ? 4
  : 8

/**
 * The numbered indexes of `count` columns or rows, in order. The first and the last index are always in the list.
 */
export const pixelLabels = (count: number, zoom: number): number[] => {
  const step = labelStep(zoom)
  const last = count - 1
  return Array.from({ length: count }, (_, index) => index).filter(
    (index) => index === 0 || index === last || (index % step === 0 && (last - index) * zoom >= MIN_GAP),
  )
}
