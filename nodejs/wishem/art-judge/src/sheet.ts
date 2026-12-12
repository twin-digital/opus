import type { Brief, Slot } from './inputs.js'
import type { Image } from './png.js'

const CELL = 72
const SPRITE_MAX = 64
const COLUMNS = 4
const FACTOR_MAX = 4

/**
 * Renders the contact sheet: one cell of 72 by 72 for each sprite, 4 cells in a row, in manifest order.
 * A cell holds the background image, tiled from its top-left. All sprites have one factor: the largest
 * whole factor up to 4 at which the largest sprite of the set fits in 64. Each sprite uses nearest
 * neighbour and is centred. A pixel of the sprite with alpha 0
 * shows the background. Each other pixel is the source pixel, opaque. A missing slot gives a cell of
 * background only. With no background image the cell is transparent.
 */
export const renderSheet = ({
  images,
  slots,
  brief,
}: {
  images: Map<string, Image>
  slots: readonly Slot[]
  brief: Brief
}): Image => {
  const sprites = slots.filter((slot) => slot.name !== brief.background)
  const background = images.get(brief.background) ?? null
  const columns = Math.min(COLUMNS, Math.max(1, sprites.length))
  const rows = Math.max(1, Math.ceil(sprites.length / COLUMNS))
  const width = columns * CELL
  const height = rows * CELL
  const data = new Uint8Array(width * height * 4)
  const present = sprites.flatMap((slot) => images.get(slot.name) ?? [])
  const largest = Math.max(1, ...present.map((image) => Math.max(image.width, image.height)))
  const factor = Math.max(1, Math.min(FACTOR_MAX, Math.floor(SPRITE_MAX / largest)))

  sprites.forEach((slot, index) => {
    const left = (index % COLUMNS) * CELL
    const top = Math.floor(index / COLUMNS) * CELL
    if (background !== null) {
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const from = ((y % background.height) * background.width + (x % background.width)) * 4
          data.set(background.data.subarray(from, from + 4), ((top + y) * width + left + x) * 4)
        }
      }
    }
    const image = images.get(slot.name)
    if (image === undefined) {
      return
    }
    const offsetX = Math.floor((CELL - image.width * factor) / 2)
    const offsetY = Math.floor((CELL - image.height * factor) / 2)
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const sx = Math.floor((x - offsetX) / factor)
        const sy = Math.floor((y - offsetY) / factor)
        if (x < offsetX || y < offsetY || sx >= image.width || sy >= image.height) {
          continue
        }
        const from = (sy * image.width + sx) * 4
        if (image.data[from + 3] === 0) {
          continue
        }
        const to = ((top + y) * width + left + x) * 4
        data.set(image.data.subarray(from, from + 3), to)
        data[to + 3] = 255
      }
    }
  })
  return { width, height, data }
}
