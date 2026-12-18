import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { projectFolder } from './project.js'

export { freshCopy, projectFolder } from './project.js'

/**
 * The name of the manifest of the art slots, in the root of the project.
 */
export const ASSET_SLOTS_FILE = 'asset-slots.json'

/**
 * One art slot of the trial game.
 */
export interface AssetSlot {
  /**
   * The name of the asset. The asset file is `<name>.png`.
   */
  name: string
  /**
   * The size of the image in pixels.
   */
  width: number
  height: number
  description: string
}

/**
 * One animation of the game.
 */
export interface SlotAnimation {
  /**
   * The name of the animation: the slot of its first frame.
   */
  name: string
  /**
   * The frame slots, in the order of play.
   */
  frames: string[]
  /**
   * True when the animation starts again after its last frame.
   */
  loop: boolean
  /**
   * The ticks of one frame, or `null` for one frame at each step of the formation.
   */
  frameTicks: number | null
}

/**
 * The tiled floor of the stage.
 */
export interface SlotFloor {
  /**
   * The side of one square tile, in pixels.
   */
  tile: number
  columns: number
  rows: number
  /**
   * The left top cell of the patch and its side in cells.
   */
  patch: { column: number; row: number; size: number }
  /**
   * The slot of each character of `layout`.
   */
  tiles: Record<string, string>
  /**
   * One text of `columns` characters for each row, from the top.
   */
  layout: string[]
}

/**
 * The manifest of the art slots.
 */
export interface AssetSlots {
  slots: AssetSlot[]
  /**
   * The animations, each with its frame slots in order.
   */
  animations: SlotAnimation[]
  /**
   * The tiled floor of the stage.
   */
  floor: SlotFloor
}

/**
 * The path of the PNG file of a slot, relative to the root of the project.
 */
export const slotFile = (name: string): string => `product/model/assets/${name}.png`

/**
 * The slot of the floor cell (column, row), counted from 0. Throws a `RangeError` for a cell outside the layout.
 */
export const floorSlotAt = (floor: SlotFloor, column: number, row: number): string => {
  if (
    !Number.isInteger(column) ||
    !Number.isInteger(row) ||
    column < 0 ||
    column >= floor.columns ||
    row < 0 ||
    row >= floor.rows
  ) {
    throw new RangeError(`The floor has no cell (${String(column)}, ${String(row)}).`)
  }
  return floor.tiles[floor.layout[row].charAt(column)]
}

/**
 * Reads the manifest of the art slots of a copy of the project. Default: the project of this package.
 */
export const readAssetSlots = async (project: string = projectFolder): Promise<AssetSlots> =>
  JSON.parse(await readFile(join(project, ASSET_SLOTS_FILE), 'utf8')) as AssetSlots

export { sceneOf } from './scene.js'
export type { Scene, ScenePiece } from './scene.js'
export { checkPin, defaultRunner, pinTrial, TrialPinError } from './trial-pin.js'
export type { CommandResult, PinCheck, PinOptions, Runner, TrialPin, TrialPinReason } from './trial-pin.js'
