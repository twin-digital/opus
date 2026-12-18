import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { sceneOf, type AssetSlots } from '@thrashplay/wishem-trial-game'
import { drawScreenshot } from './scene.js'

type Image = ReturnType<typeof readPng>

export interface SheetSlot {
  name: string
  width: number
  height: number
}

const GROUND = 'floor-base'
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

const ground = (width: number, height: number, tile: Image | undefined): Image => {
  const image = blank(width, height)
  if (tile !== undefined && tile.width > 0 && tile.height > 0) {
    for (let top = 0; top < height; top += tile.height) {
      for (let left = 0; left < width; left += tile.width) {
        paste(image, tile, left, top, false)
      }
    }
  }
  return image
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
 * The sheet of a set: each slot at its game size on the `floor-base` picture, repeated from the left top corner of the
 * cell, in a grid in the order of the manifest. With no readable `floor-base`, the ground is black. Gives the PNG file at
 * scale 1 and at scale 2. A picture that is missing or is not a PNG leaves its cell with the ground only.
 */
export const drawSheets = (
  slots: readonly SheetSlot[],
  files: ReadonlyMap<string, Uint8Array>,
): { one: Uint8Array; two: Uint8Array } => {
  const cellWidth = Math.max(1, ...slots.map(({ width }) => width))
  const cellHeight = Math.max(1, ...slots.map(({ height }) => height))
  const tile = tryRead(files.get(GROUND))
  const rows = Math.max(1, Math.ceil(slots.length / COLUMNS))
  const columns = Math.max(1, Math.min(COLUMNS, slots.length))
  const sheet = blank(columns * (cellWidth + GAP) + GAP, rows * (cellHeight + GAP) + GAP)
  slots.forEach((slot, index) => {
    const left = GAP + (index % COLUMNS) * (cellWidth + GAP)
    const top = GAP + Math.floor(index / COLUMNS) * (cellHeight + GAP)
    const cell = ground(cellWidth, cellHeight, tile)
    const picture = tryRead(files.get(slot.name))
    if (picture !== undefined) {
      paste(cell, picture, 0, 0, true)
    }
    paste(sheet, cell, left, top, false)
  })
  return { one: writePng(sheet), two: writePng(scaled(sheet, 2)) }
}

const STRIP_SCALE = 2

const animationStrip = (frames: readonly Image[], tile: Image | undefined): Uint8Array => {
  const width = Math.max(...frames.map((frame) => frame.width)) * STRIP_SCALE
  const height = Math.max(...frames.map((frame) => frame.height)) * STRIP_SCALE
  const strip = blank(frames.length * (width + GAP * STRIP_SCALE) - GAP * STRIP_SCALE, height)
  frames.forEach((frame, index) => {
    const cell = scaled(ground(width / STRIP_SCALE, height / STRIP_SCALE, tile), STRIP_SCALE)
    paste(cell, scaled(frame, STRIP_SCALE), 0, 0, true)
    paste(strip, cell, index * (width + GAP * STRIP_SCALE), 0, false)
  })
  return writePng(strip)
}

/**
 * Writes the contact sheets of a set into `folder`, each with mode 0600: `sheet.png`, `sheet-2x.png`,
 * `animation-<name>.png` for each animation with all frames in `files`, and `screenshot.png`.
 */
export const writeContactSheets = async (
  folder: string,
  manifest: AssetSlots,
  files: ReadonlyMap<string, Uint8Array>,
): Promise<void> => {
  const write = (name: string, bytes: Uint8Array) => writeFile(join(folder, name), bytes, { mode: 0o600 })
  const sheets = drawSheets(manifest.slots, files)
  await write('sheet.png', sheets.one)
  await write('sheet-2x.png', sheets.two)
  const tile = tryRead(files.get(GROUND))
  for (const animation of manifest.animations) {
    const frames = animation.frames.map((name) => tryRead(files.get(name)))
    if (frames.length > 0 && frames.every((frame) => frame !== undefined)) {
      await write(`animation-${animation.name}.png`, animationStrip(frames, tile))
    }
  }
  const pictures = new Map<string, Image>()
  for (const [name, bytes] of files) {
    const picture = tryRead(bytes)
    if (picture !== undefined) {
      pictures.set(name, picture)
    }
  }
  await write('screenshot.png', writePng(drawScreenshot(sceneOf(manifest), pictures)))
}
