import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decode } from 'fast-png'
import { beforeAll, describe, expect, it } from 'vitest'
import { projectFolder, readAssetSlots, slotFile } from './index.js'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, modelFolderOf, readProductModel, readSlotAssets } from './test-support.js'
import type { SlotAsset } from './test-support.js'
import type { Model } from '@thrashplay/wishem-core'

/**
 * The slots of the issue, with the size of each one in pixels.
 */
const SLOTS: Record<string, [number, number]> = {
  'player-ship': [48, 48],
  'enemy-a': [48, 48],
  'enemy-a-2': [48, 48],
  'enemy-b': [48, 48],
  'enemy-c': [48, 48],
  'player-shot': [4, 16],
  'enemy-shot': [8, 16],
  explosion: [48, 48],
  'shield-block': [16, 16],
  'shield-block-2': [16, 16],
  'shield-block-3': [16, 16],
  'lives-icon': [24, 24],
  background: [448, 512],
}

/**
 * The slots that start as a copy of the art of another slot.
 */
const COPIES: Record<string, string | undefined> = {
  'enemy-a-2': 'enemy-a',
  'shield-block-2': 'shield-block',
  'shield-block-3': 'shield-block',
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
    expect(Object.keys(file as object)).toEqual(['slots'])
    for (const slot of (await readAssetSlots()).slots) {
      expect(Object.keys(slot)).toEqual(['name', 'width', 'height', 'description'])
    }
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
  it('each slot is one asset of the model with one image', () => {
    expect(model.assets.map((asset) => asset.id).sort()).toEqual(manifest.slots.map((slot) => slot.asset).sort())
    for (const asset of model.assets) {
      expect(asset.components.map((component) => component.type)).toEqual([IMAGE_TYPE])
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
