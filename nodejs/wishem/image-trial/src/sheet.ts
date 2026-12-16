import { readPng, writePng } from '@thrashplay/wishem-art-judge'

type Image = ReturnType<typeof readPng>

export interface SheetSlot {
  name: string
  width: number
  height: number
}

const BACKGROUND = 'background'
const COLUMNS = 4
const GAP = 2
const OPAQUE_BLACK = [0, 0, 0, 255] as const

const tryRead = (bytes: Uint8Array | undefined): Image | undefined => {
  if (bytes === undefined) {
    return undefined
  }
  try {
    return readPng(bytes)
  } catch {
    return undefined
  }
}

const blank = (width: number, height: number): Image => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set(OPAQUE_BLACK, at)
  }
  return { width, height, data }
}

const paste = (target: Image, source: Image, left: number, top: number, blend: boolean): void => {
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      const tx = left + x
      const ty = top + y
      if (tx < 0 || ty < 0 || tx >= target.width || ty >= target.height) {
        continue
      }
      const from = (y * source.width + x) * 4
      const to = (ty * target.width + tx) * 4
      const alpha = source.data[from + 3] / 255
      for (let channel = 0; channel < 3; channel += 1) {
        target.data[to + channel] =
          blend ?
            Math.round(source.data[from + channel] * alpha + target.data[to + channel] * (1 - alpha))
          : source.data[from + channel]
      }
      target.data[to + 3] = blend ? 255 : source.data[from + 3]
    }
  }
}

const scaled = (image: Image, factor: number): Image => {
  const width = image.width * factor
  const height = image.height * factor
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (Math.floor(y / factor) * image.width + Math.floor(x / factor)) * 4
      data.set(image.data.subarray(from, from + 4), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

/**
 * The sheet of a set: each slot at its game size on the top left of the `background` slot, in a grid in the order of the
 * manifest. Gives the PNG file at scale 1 and at scale 2. A picture that is missing or is not a PNG leaves its cell with
 * the background only.
 */
export const drawSheets = (
  slots: readonly SheetSlot[],
  files: ReadonlyMap<string, Uint8Array>,
): { one: Uint8Array; two: Uint8Array } => {
  const sized = slots.filter(({ name }) => name !== BACKGROUND)
  const pool = sized.length === 0 ? slots : sized
  const cellWidth = Math.max(1, ...pool.map(({ width }) => width))
  const cellHeight = Math.max(1, ...pool.map(({ height }) => height))
  const background = tryRead(files.get(BACKGROUND))
  const rows = Math.max(1, Math.ceil(slots.length / COLUMNS))
  const columns = Math.max(1, Math.min(COLUMNS, slots.length))
  const sheet = blank(columns * (cellWidth + GAP) + GAP, rows * (cellHeight + GAP) + GAP)
  slots.forEach((slot, index) => {
    const left = GAP + (index % COLUMNS) * (cellWidth + GAP)
    const top = GAP + Math.floor(index / COLUMNS) * (cellHeight + GAP)
    const cell = blank(cellWidth, cellHeight)
    if (background !== undefined) {
      paste(cell, background, 0, 0, false)
    }
    const picture = tryRead(files.get(slot.name))
    if (picture !== undefined && slot.name !== BACKGROUND) {
      paste(cell, picture, 0, 0, true)
    }
    paste(sheet, cell, left, top, false)
  })
  return { one: writePng(sheet), two: writePng(scaled(sheet, 2)) }
}
