import type { Rgba } from '@thrashplay/wishem-image-pipeline/node'
import type { Scene } from '@thrashplay/wishem-trial-game'

/**
 * The screenshot: the stage, opaque black, with each piece of the scene drawn in order. A piece is the picture of its
 * slot with its left top corner at `x`, `y`, blended by its alpha and cut at the edge of the stage. A slot with no
 * picture draws nothing.
 */
export const drawScreenshot = (scene: Scene, pictures: ReadonlyMap<string, Rgba>): Rgba => {
  const { width, height } = scene
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data[at + 3] = 255
  }
  for (const { slot, x, y } of scene.pieces) {
    const picture = pictures.get(slot)
    if (picture === undefined) {
      continue
    }
    for (let row = 0; row < picture.height; row += 1) {
      for (let column = 0; column < picture.width; column += 1) {
        const tx = x + column
        const ty = y + row
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) {
          continue
        }
        const from = (row * picture.width + column) * 4
        const to = (ty * width + tx) * 4
        const alpha = picture.data[from + 3] / 255
        for (let channel = 0; channel < 3; channel += 1) {
          data[to + channel] = Math.round(picture.data[from + channel] * alpha + data[to + channel] * (1 - alpha))
        }
      }
    }
  }
  return { width, height, data }
}

/**
 * The slots of the scene, each one time, in the order of the first piece of each.
 */
export const sceneSlots = (scene: Scene): string[] => [...new Set(scene.pieces.map(({ slot }) => slot))]
