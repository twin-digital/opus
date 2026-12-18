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
 * The manifest of the art slots. The slot `background` has the size of the stage.
 */
export interface AssetSlots {
  slots: AssetSlot[]
  /**
   * The animations, each with its frame slots in order.
   */
  animations: SlotAnimation[]
}

/**
 * The path of the PNG file of a slot, relative to the root of the project.
 */
export const slotFile = (name: string): string => `product/model/assets/${name}.png`

/**
 * Reads the manifest of the art slots of a copy of the project. Default: the project of this package.
 */
export const readAssetSlots = async (project: string = projectFolder): Promise<AssetSlots> =>
  JSON.parse(await readFile(join(project, ASSET_SLOTS_FILE), 'utf8')) as AssetSlots

export { checkPin, defaultRunner, pinTrial, TrialPinError } from './trial-pin.js'
export type { CommandResult, PinCheck, PinOptions, Runner, TrialPin, TrialPinReason } from './trial-pin.js'
