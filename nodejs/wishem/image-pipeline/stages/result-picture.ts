import type { PngImage, PropValue } from '@thrashplay/wishem-scripts'

export interface Size {
  readonly width: number
  readonly height: number
}

const MAX_SIDE = 1024

const isSide = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= MAX_SIDE

/**
 * The size of the asset, or no value when the width or the height has no value. Throws for a size that is not permitted.
 */
export const sizeOf = (asset: { readonly width?: PropValue; readonly height?: PropValue }): Size | undefined => {
  const { width, height } = asset
  if (typeof width !== 'number' || typeof height !== 'number') {
    return undefined
  }
  if (!isSide(width) || !isSide(height)) {
    throw new Error(`The size of the asset is not from 1 to ${MAX_SIDE} pixels.`)
  }
  return { width, height }
}

/**
 * An opaque magenta picture: the picture of a pipeline with no source.
 */
export const magenta = ({ width, height }: Size): PngImage => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set([255, 0, 255, 255], at)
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
