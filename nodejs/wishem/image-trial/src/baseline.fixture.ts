import { writePng } from '@thrashplay/wishem-art-judge'

/**
 * A PNG of 8 by 8 pixels with an opaque block and a transparent margin of 1 pixel.
 */
export const goodPicture = (width = 8, height = 8): Buffer => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      data.set(x < width / 2 ? [200, 30, 30, 255] : [30, 30, 200, 255], (y * width + x) * 4)
    }
  }
  return Buffer.from(writePng({ width, height, data }))
}
