import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import type { Rgba } from '@thrashplay/wishem-image-pipeline/node'
import { describe, expect, it } from 'vitest'
import { drawScreenshot, sceneSlots } from './scene.js'

const solid = (width: number, height: number, colour: readonly number[]): Rgba => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set(colour, at)
  }
  return { width, height, data }
}

const pixel = (image: Rgba, x: number, y: number): number[] => [
  ...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
]

describe('drawScreenshot', () => {
  it('makes an opaque black stage of the size of the scene', () => {
    const shot = drawScreenshot({ width: 6, height: 4, pieces: [] }, new Map())

    expect([shot.width, shot.height]).toEqual([6, 4])
    expect(pixel(shot, 3, 2)).toEqual([0, 0, 0, 255])
  })

  it('draws a piece with its left top corner at x, y', () => {
    const scene = { width: 10, height: 10, pieces: [{ slot: 'a', x: 2, y: 3 }] }
    const shot = drawScreenshot(scene, new Map([['a', solid(2, 2, [200, 0, 0, 255])]]))

    expect(pixel(shot, 2, 3)).toEqual([200, 0, 0, 255])
    expect(pixel(shot, 3, 4)).toEqual([200, 0, 0, 255])
    expect(pixel(shot, 1, 3)).toEqual([0, 0, 0, 255])
    expect(pixel(shot, 4, 3)).toEqual([0, 0, 0, 255])
  })

  it('blends a piece with half alpha on the floor, and draws later pieces over earlier ones', () => {
    const scene = {
      width: 4,
      height: 4,
      pieces: [
        { slot: 'floor', x: 0, y: 0 },
        { slot: 'half', x: 0, y: 0 },
        { slot: 'top', x: 2, y: 2 },
      ],
    }
    const pictures = new Map([
      ['floor', solid(4, 4, [0, 100, 0, 255])],
      ['half', solid(2, 2, [200, 0, 0, 128])],
      ['top', solid(1, 1, [1, 2, 3, 255])],
    ])
    const shot = drawScreenshot(scene, pictures)

    expect(pixel(shot, 0, 0)).toEqual([100, 50, 0, 255])
    expect(pixel(shot, 3, 3)).toEqual([0, 100, 0, 255])
    expect(pixel(shot, 2, 2)).toEqual([1, 2, 3, 255])
  })

  it('cuts a piece over the edge of the stage', () => {
    const scene = {
      width: 4,
      height: 4,
      pieces: [
        { slot: 'a', x: 3, y: 3 },
        { slot: 'a', x: -1, y: -1 },
      ],
    }
    const shot = drawScreenshot(scene, new Map([['a', solid(3, 3, [9, 9, 9, 255])]]))

    expect(shot.data.length).toBe(4 * 4 * 4)
    expect(pixel(shot, 3, 3)).toEqual([9, 9, 9, 255])
    expect(pixel(shot, 1, 1)).toEqual([9, 9, 9, 255])
    expect(pixel(shot, 2, 2)).toEqual([0, 0, 0, 255])
  })

  it('draws nothing for a slot with no picture', () => {
    const scene = { width: 3, height: 3, pieces: [{ slot: 'gone', x: 0, y: 0 }] }

    expect(drawScreenshot(scene, new Map()).data).toEqual(drawScreenshot({ ...scene, pieces: [] }, new Map()).data)
  })

  it('draws the player and the floor of the fixture game in their colours', async () => {
    const manifest = await readAssetSlots()
    const { sceneOf } = await import('@thrashplay/wishem-trial-game')
    const scene = sceneOf(manifest)
    const colours = new Map(
      manifest.slots.map(({ name, width, height }, index) => [
        name,
        solid(width, height, [index + 1, 255 - index, (index * 7) % 256, 255]),
      ]),
    )
    const shot = drawScreenshot(scene, colours)
    const player = scene.pieces.find(({ slot }) => slot === 'player-ship')
    const colourOf = (name: string): number[] => pixel(colours.get(name) as Rgba, 0, 0)

    expect(pixel(shot, (player?.x ?? 0) + 32, (player?.y ?? 0) + 32)).toEqual(colourOf('player-ship'))
    expect(pixel(shot, 420, 330)).toEqual(colourOf('floor-patch'))
  })
})

describe('sceneSlots', () => {
  it('gives each slot one time, in the order of its first piece', () => {
    const pieces = ['b', 'a', 'b', 'c', 'a'].map((slot) => ({ slot, x: 0, y: 0 }))

    expect(sceneSlots({ width: 1, height: 1, pieces })).toEqual(['b', 'a', 'c'])
  })
})
