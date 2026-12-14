import type { PngImage, PropValue } from '@thrashplay/wishem-scripts'

export interface Size {
  readonly width: number
  readonly height: number
}

const MAX_SIDE = 1024

const isSide = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= MAX_SIDE

/**
 * The size of the pipeline, or no value when the width or the height has no value. Throws for a size that is not permitted.
 */
export const sizeOf = (size: { readonly width?: PropValue; readonly height?: PropValue }): Size | undefined => {
  const { width, height } = size
  if (typeof width !== 'number' || typeof height !== 'number') {
    return undefined
  }
  if (!isSide(width) || !isSide(height)) {
    throw new Error(`The size is not from 1 to ${MAX_SIDE} pixels.`)
  }
  return { width, height }
}

const MAGENTA = '#ff00ff'

/**
 * An opaque picture of one color, `#rrggbb`: the picture of a pipeline with no input. No color gives `#ff00ff`. Throws
 * for a text of a different form.
 */
export const blankPicture = ({ width, height }: Size, color: PropValue = MAGENTA): PngImage => {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
    throw new Error('The color of the blank picture is not of the form #rrggbb.')
  }
  const rgb = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16))
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set([...rgb, 255], at)
  }
  return { width, height, data }
}

/**
 * Crops or pads the picture to the size, each axis about its centre, with no scale.
 */
export const fit = (image: PngImage, { width, height }: Size): PngImage => {
  // Toward zero: the extra pixel of an odd difference is at the right or at the bottom.
  const left = Math.trunc((width - image.width) / 2)
  const top = Math.trunc((height - image.height) / 2)
  const start = Math.max(0, -left)
  const end = Math.min(image.width, width - left)
  const data = new Uint8Array(width * height * 4)
  for (let y = Math.max(0, -top); y < Math.min(image.height, height - top); y += 1) {
    const row = image.data.subarray((y * image.width + start) * 4, (y * image.width + end) * 4)
    data.set(row, ((y + top) * width + start + left) * 4)
  }
  return { width, height, data }
}
