import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decode } from 'fast-png'
import { beforeAll, describe, expect, it } from 'vitest'
import { floorSlotAt, projectFolder, readAssetSlots, slotFile } from './index.js'
import {
  IMAGE_BYTES_FIELD,
  IMAGE_HEIGHT_FIELD,
  IMAGE_TYPE,
  IMAGE_WIDTH_FIELD,
  NAME_FIELD,
  NAME_TYPE,
  modelFolderOf,
  readProductModel,
  readSlotAssets,
} from './test-support.js'
import type { SlotAsset } from './test-support.js'
import type { Model } from '@thrashplay/wishem-core'
import { BLOCK, ENEMY, FORMATION, PLAYER, STAGE } from '../project/product/scripts/rules.ts'
import { FLOOR } from '../project/product/views/react/floor-layout.tsx'

/**
 * The slots of the issue, with the size of each one in pixels.
 */
const SLOTS: Record<string, [number, number]> = {
  'player-ship': [64, 64],
  'enemy-a': [64, 64],
  'enemy-a-2': [64, 64],
  'enemy-a-3': [64, 64],
  'enemy-a-4': [64, 64],
  'enemy-b': [64, 64],
  'enemy-b-2': [64, 64],
  'enemy-b-3': [64, 64],
  'enemy-b-4': [64, 64],
  'enemy-c': [64, 64],
  'enemy-c-2': [64, 64],
  'enemy-c-3': [64, 64],
  'enemy-c-4': [64, 64],
  'player-shot': [6, 20],
  'enemy-shot': [10, 20],
  explosion: [64, 64],
  'explosion-2': [64, 64],
  'explosion-3': [64, 64],
  'explosion-4': [64, 64],
  'shield-block': [20, 20],
  'shield-block-2': [20, 20],
  'shield-block-3': [20, 20],
  'lives-icon': [32, 32],
  'floor-base': [32, 32],
  'floor-base-2': [32, 32],
  'floor-patch': [32, 32],
  'floor-patch-2': [32, 32],
  'floor-edge-n': [32, 32],
  'floor-edge-e': [32, 32],
  'floor-edge-s': [32, 32],
  'floor-edge-w': [32, 32],
  'floor-corner-nw': [32, 32],
  'floor-corner-ne': [32, 32],
  'floor-corner-se': [32, 32],
  'floor-corner-sw': [32, 32],
}

const FLOOR_SLOTS = Object.keys(SLOTS).filter((name) => name.startsWith('floor-'))

const SHIELD_BLOCK_TYPE = 'ct_769bf195-d6f1-4b83-8a4a-572c095bf941'
const BLOCK_X = 'fld_efbcfd81-bacf-4bcd-85ec-362c49926766'
const BLOCK_Y = 'fld_e8698964-eda4-4f12-869b-a2d1e0579b45'

/**
 * The slots that start as a copy of the art of another slot.
 */
const COPIES: Record<string, string | undefined> = {
  'enemy-a-2': 'enemy-a',
  'enemy-a-3': 'enemy-a',
  'enemy-a-4': 'enemy-a',
  'enemy-b-2': 'enemy-b',
  'enemy-b-3': 'enemy-b',
  'enemy-b-4': 'enemy-b',
  'enemy-c-2': 'enemy-c',
  'enemy-c-3': 'enemy-c',
  'enemy-c-4': 'enemy-c',
  'explosion-2': 'explosion',
  'explosion-3': 'explosion',
  'explosion-4': 'explosion',
  'shield-block-2': 'shield-block',
  'shield-block-3': 'shield-block',
  'floor-base-2': 'floor-base',
  'floor-patch-2': 'floor-patch',
  'floor-edge-n': 'floor-patch',
  'floor-edge-e': 'floor-patch',
  'floor-edge-s': 'floor-patch',
  'floor-edge-w': 'floor-patch',
  'floor-corner-nw': 'floor-patch',
  'floor-corner-ne': 'floor-patch',
  'floor-corner-se': 'floor-patch',
  'floor-corner-sw': 'floor-patch',
}

let manifest: { slots: SlotAsset[] }
let model: Model

const pixelsOf = async (file: string) => decode(await readFile(join(projectFolder, file)))

/**
 * The colors of an image, as `r,g,b,a` texts.
 */
const colorsOf = (image: Awaited<ReturnType<typeof pixelsOf>>): Set<string> => {
  const colors = new Set<string>()
  for (let at = 0; at < image.data.length; at += image.channels) {
    colors.add(image.data.slice(at, at + image.channels).join(','))
  }
  return colors
}

beforeAll(async () => {
  manifest = { slots: await readSlotAssets() }
  model = await readProductModel()
})

describe('The manifest of the art slots', () => {
  it('lists each slot of the issue with its size', () => {
    expect(Object.fromEntries(manifest.slots.map((slot) => [slot.name, [slot.width, slot.height]]))).toEqual(SLOTS)
    expect(manifest.slots).toHaveLength(Object.keys(SLOTS).length)
  })

  it('has the shape that the art judge reads: slots with name, width, height, and description', async () => {
    const file: unknown = JSON.parse(await readFile(join(projectFolder, 'asset-slots.json'), 'utf8'))
    expect(Object.keys(file as object)).toEqual(['slots', 'animations', 'floor'])
    for (const slot of (await readAssetSlots()).slots) {
      expect(Object.keys(slot)).toEqual(['name', 'width', 'height', 'description'])
    }
  })

  it('lists the slots in the order of the design', () => {
    expect(manifest.slots.map((slot) => slot.name)).toEqual(Object.keys(SLOTS))
  })

  it('gives a description of one line for each slot', () => {
    for (const slot of manifest.slots) {
      expect(slot.description, slot.name).toMatch(/^\S[^\n]{10,}\S$/)
    }
  })

  it('names the PNG file of each slot by the name of the slot', () => {
    for (const slot of manifest.slots) {
      expect(slotFile(slot.name)).toBe(`product/model/assets/${slot.name}.png`)
    }
  })

  it('holds no file in assets/ that is not the file of a slot', async () => {
    const files = await readdir(join(modelFolderOf(), 'assets'))
    expect(files.sort()).toEqual(manifest.slots.map((slot) => `${slot.name}.png`).sort())
  })
})

describe('The animations of the manifest', () => {
  const frames = (name: string) => [name, `${name}-2`, `${name}-3`, `${name}-4`]

  it('lists the enemies and the explosion, each with four frames in order', async () => {
    const { animations } = await readAssetSlots()
    expect(animations.map((animation) => animation.name)).toEqual(['enemy-a', 'enemy-b', 'enemy-c', 'explosion'])
    for (const animation of animations) {
      expect(animation.frames, animation.name).toEqual(frames(animation.name))
    }
  })

  it('loops the enemies at each step of the formation and plays the explosion one time, 2 ticks a frame', async () => {
    const { animations } = await readAssetSlots()
    const shape = (name: string) =>
      animations.filter((animation) => animation.name === name).map((a) => [a.loop, a.frameTicks])
    for (const name of ['enemy-a', 'enemy-b', 'enemy-c']) {
      expect(shape(name), name).toEqual([[true, null]])
    }
    expect(shape('explosion')).toEqual([[false, 2]])
  })

  it('has the keys of the form, and each frame is a slot in one animation only', async () => {
    const { animations, slots } = await readAssetSlots()
    const names = slots.map((slot) => slot.name)
    const all = animations.flatMap((animation) => animation.frames)
    for (const animation of animations) {
      expect(Object.keys(animation)).toEqual(['name', 'frames', 'loop', 'frameTicks'])
    }
    expect(all.every((frame) => names.includes(frame))).toBe(true)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('The floor of the manifest', () => {
  const cell = (layout: readonly string[], column: number, row: number) => layout[row]?.[column]
  const inPatch = (column: number, row: number) => column >= 12 && column <= 15 && row >= 9 && row <= 12

  it('has the keys of the form, and the layout of the stage in 32 pixel tiles', async () => {
    const { floor } = await readAssetSlots()
    expect(Object.keys(floor)).toEqual(['tile', 'columns', 'rows', 'patch', 'tiles', 'layout'])
    expect([floor.tile, floor.columns, floor.rows]).toEqual([32, 19, 22])
    expect(floor.patch).toEqual({ column: 12, row: 9, size: 4 })
    expect(floor.layout).toHaveLength(22)
    for (const row of floor.layout) {
      expect(row).toHaveLength(19)
    }
    expect(floor.columns * floor.tile).toBeGreaterThanOrEqual(STAGE.width)
    expect(floor.rows * floor.tile).toBeGreaterThanOrEqual(STAGE.height)
  })

  it('shows the corners, the edges, and the checker of the patch', async () => {
    const { floor } = await readAssetSlots()
    const slotAt = (column: number, row: number) => floorSlotAt(floor, column, row)
    expect(slotAt(12, 9)).toBe('floor-corner-nw')
    expect(slotAt(15, 9)).toBe('floor-corner-ne')
    expect(slotAt(15, 12)).toBe('floor-corner-se')
    expect(slotAt(12, 12)).toBe('floor-corner-sw')
    expect(slotAt(13, 9)).toBe('floor-edge-n')
    expect(slotAt(14, 12)).toBe('floor-edge-s')
    expect(slotAt(15, 11)).toBe('floor-edge-e')
    expect(slotAt(12, 10)).toBe('floor-edge-w')
    expect(slotAt(13, 10)).toBe('floor-patch')
    expect(slotAt(14, 10)).toBe('floor-patch-2')
    expect(slotAt(13, 11)).toBe('floor-patch-2')
    expect(slotAt(14, 11)).toBe('floor-patch')
  })

  it('shows a base tile in each cell outside the patch, and the second base tile in 40 cells', async () => {
    const { floor } = await readAssetSlots()
    let second = 0
    for (let row = 0; row < floor.rows; row++) {
      for (let column = 0; column < floor.columns; column++) {
        if (inPatch(column, row)) {
          continue
        }
        const slot = floorSlotAt(floor, column, row)
        expect(['floor-base', 'floor-base-2'], `${String(column)}, ${String(row)}`).toContain(slot)
        second += slot === 'floor-base-2' ? 1 : 0
        expect(slot === 'floor-base-2', `${String(column)}, ${String(row)}`).toBe(
          (3 * column * column + 5 * row * row + column * row) % 11 === 4,
        )
      }
    }
    expect(second).toBe(40)
  })

  it('shows each floor slot in at least one cell, and maps each character to a floor slot', async () => {
    const { floor } = await readAssetSlots()
    const shown = new Set(floor.layout.flatMap((row) => Array.from(row)).map((char) => floor.tiles[char]))
    expect([...shown].sort()).toEqual([...FLOOR_SLOTS].sort())
    expect(Object.values(floor.tiles).sort()).toEqual([...FLOOR_SLOTS].sort())
  })

  it('is the layout that the view draws', async () => {
    const { floor } = await readAssetSlots()
    expect([floor.tile, floor.columns, floor.rows, floor.patch]).toEqual([
      FLOOR.tile,
      FLOOR.columns,
      FLOOR.rows,
      FLOOR.patch,
    ])
    expect(floor.layout).toEqual([...FLOOR.layout])
    expect(floor.tiles).toEqual(Object.fromEntries(Object.entries(FLOOR.tiles).map(([char, { slot }]) => [char, slot])))
    expect(cell(FLOOR.layout, 3, 2)).toBe('.')
  })

  it('floorSlotAt gives the slot of a cell, and refuses a cell outside the layout', async () => {
    const { floor } = await readAssetSlots()
    expect(floorSlotAt(floor, 0, 0)).toBe('floor-base')
    expect(floorSlotAt(floor, 4, 0)).toBe('floor-base-2')
    expect(() => floorSlotAt(floor, 19, 0)).toThrow(RangeError)
    expect(() => floorSlotAt(floor, 0, 22)).toThrow(RangeError)
    expect(() => floorSlotAt(floor, -1, 0)).toThrow(RangeError)
  })
})

describe('The placeholder art', () => {
  it('each slot asset exists at the size of its slot', async () => {
    for (const slot of manifest.slots) {
      const image = await pixelsOf(slot.file)
      expect([image.width, image.height], slot.name).toEqual([slot.width, slot.height])
    }
  })

  it('each image is a filled rectangle of one opaque color', async () => {
    for (const slot of manifest.slots) {
      const colors = [...colorsOf(await pixelsOf(slot.file))]
      expect(colors, slot.name).toHaveLength(1)
      expect(colors[0]?.split(',')[3], slot.name).toBe('255')
    }
  })

  it('each slot has a color of its own, and a slot of the start art has the color of its source', async () => {
    const colorOf = async (name: string) => [...colorsOf(await pixelsOf(slotFile(name)))][0]
    const own = manifest.slots.filter((slot) => COPIES[slot.name] === undefined)
    expect(new Set(await Promise.all(own.map((slot) => colorOf(slot.name)))).size).toBe(own.length)
    for (const slot of manifest.slots.filter(({ name }) => COPIES[name] !== undefined)) {
      expect(await colorOf(slot.name), slot.name).toBe(await colorOf(COPIES[slot.name] ?? ''))
    }
  })
})

describe('The assets of the product model', () => {
  it('each slot is one asset of the model with one image and one name', () => {
    expect(model.assets.map((asset) => asset.id).sort()).toEqual(manifest.slots.map((slot) => slot.asset).sort())
    for (const asset of model.assets) {
      expect(asset.components.map((component) => component.type)).toEqual([IMAGE_TYPE, NAME_TYPE])
    }
  })

  it('the type Image has bytes, width, and height with the IDs that wishem new writes', () => {
    const image = model.definitions.find(({ id }) => id === IMAGE_TYPE)
    expect(image?.label).toBe('Image')
    expect(image?.fields.map(({ id, label, type }) => [id, label, type])).toEqual([
      [IMAGE_BYTES_FIELD, 'bytes', 'bytes'],
      [IMAGE_WIDTH_FIELD, 'width', 'number'],
      [IMAGE_HEIGHT_FIELD, 'height', 'number'],
    ])
    expect(image?.fields[0]).toMatchObject({ accept: ['image/*'] })
  })

  it('the product has one type Name, with one string field Name', () => {
    const names = model.definitions.filter(({ label }) => label === 'Name')
    expect(names).toHaveLength(1)
    expect(names[0]?.id).toBe(NAME_TYPE)
    expect(names[0]?.fields.map(({ id, label, type }) => [id, label, type])).toEqual([[NAME_FIELD, 'Name', 'string']])
  })

  it('each slot asset has the name of its slot, and no other asset has a slot name', () => {
    for (const slot of manifest.slots) {
      const named = model.assets.filter((asset) =>
        asset.components.some(
          (component) => component.type === NAME_TYPE && component.fields[NAME_FIELD] === slot.name,
        ),
      )
      expect(
        named.map((asset) => asset.id),
        slot.name,
      ).toEqual([slot.asset])
    }
  })

  it('no slot asset has a width or a height value', () => {
    for (const asset of model.assets) {
      const image = asset.components.find((component) => component.type === IMAGE_TYPE)
      expect(Object.keys(image?.fields ?? {}), asset.id).toEqual([IMAGE_BYTES_FIELD])
    }
  })

  it('the map of the asset files gives each asset the file of its slot', async () => {
    const map = JSON.parse(await readFile(join(modelFolderOf(), 'asset-files.json'), 'utf8')) as {
      files: { path: string; asset: string; field: string }[]
    }
    expect(map.files.map(({ path, asset, field }) => ({ path, asset, field }))).toEqual(
      manifest.slots.map((slot) => ({ path: `assets/${slot.name}.png`, asset: slot.asset, field: IMAGE_BYTES_FIELD })),
    )
  })

  it('an entity uses each asset', () => {
    const used = new Set(
      model.entities.flatMap((entity) => entity.components.flatMap((component) => Object.values(component.fields))),
    )
    for (const slot of manifest.slots) {
      expect(used.has(slot.asset), slot.name).toBe(true)
    }
  })
})

describe('The stage', () => {
  it('is 608 by 688 pixels, and has no slot background', () => {
    expect([STAGE.width, STAGE.height]).toEqual([608, 688])
    expect(manifest.slots.map((slot) => slot.name)).not.toContain('background')
  })

  it('holds the 3 rows of 7 enemies, with a gap between enemies, at each edge of the formation', () => {
    expect(ENEMY.spacing).toBeGreaterThan(ENEMY.width)
    const width = 6 * ENEMY.spacing + ENEMY.width
    // The formation turns when the next step passes the limit, so the last position that it reaches is inside it.
    const lastRight =
      FORMATION.startX +
      width +
      Math.floor((FORMATION.maxX - FORMATION.startX - width) / FORMATION.step) * FORMATION.step
    const lastLeft =
      FORMATION.startX - Math.floor((FORMATION.startX - FORMATION.minX) / FORMATION.step) * FORMATION.step
    expect(FORMATION.minX).toBeGreaterThanOrEqual(0)
    expect(FORMATION.maxX).toBeLessThanOrEqual(STAGE.width)
    expect(lastLeft).toBeGreaterThanOrEqual(0)
    expect(lastRight).toBeLessThanOrEqual(STAGE.width)
    // A step to the right of the last position turns the formation, so it does not leave the stage.
    expect(lastRight + FORMATION.step).toBeGreaterThan(FORMATION.maxX)
  })

  it('keeps the player and each shield block inside the stage', () => {
    expect(PLAYER.minX).toBeGreaterThanOrEqual(0)
    expect(PLAYER.maxX + PLAYER.width).toBeLessThanOrEqual(STAGE.width)
    const blocks = model.entities.flatMap((entity) =>
      entity.components.filter((component) => component.type === SHIELD_BLOCK_TYPE),
    )
    expect(blocks).toHaveLength(18)
    for (const { fields } of blocks) {
      const x = fields[BLOCK_X] as number
      const y = fields[BLOCK_Y] as number
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + BLOCK.width).toBeLessThanOrEqual(STAGE.width)
      expect(y + BLOCK.height).toBeLessThanOrEqual(STAGE.height)
    }
    expect(BLOCK.width).toBe(SLOTS['shield-block'][0])
  })
})
