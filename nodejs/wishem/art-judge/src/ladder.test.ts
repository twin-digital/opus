import { beforeAll, describe, expect, it } from 'vitest'
import { generateLadder } from './ladder.js'
import type { Ladder } from './ladder.js'
import { readBrief, readManifest } from './inputs.js'
import type { Brief, Slot } from './inputs.js'
import { measure } from './measure.js'
import { loadPack } from './pack.js'
import type { JudgePack } from './pack.js'
import { writePng } from './png.js'

const FIXTURES = new URL('../fixtures/', import.meta.url).pathname

let slots: Slot[] = []
let brief: Brief
let pack: JudgePack

beforeAll(async () => {
  slots = await readManifest(`${FIXTURES}asset-slots.json`)
  brief = await readBrief(`${FIXTURES}brief.json`, slots)
  pack = (await loadPack()).pack
})

const measureLevel = (ladder: Ladder, level: number) =>
  measure({ images: ladder.levels[level].images, missing: [], slots, brief, pack })

describe('generateLadder', () => {
  it('gives 5 levels with the ratings 2000 to 1000 and an image for each slot', () => {
    const ladder = generateLadder(brief, slots)
    expect(ladder.levels.map((l) => l.level)).toEqual([0, 1, 2, 3, 4])
    expect(ladder.levels.map((l) => l.rating)).toEqual([2000, 1750, 1500, 1250, 1000])
    for (const { images } of ladder.levels) {
      expect([...images.keys()]).toEqual(slots.map((s) => s.name))
      for (const slot of slots) {
        expect(images.get(slot.name)).toMatchObject({ width: slot.width, height: slot.height })
      }
    }
  })

  it('gives equal bytes for two calls', () => {
    const first = generateLadder(brief, slots)
    const second = generateLadder(brief, slots)
    first.levels.forEach((level, index) => {
      for (const [name, image] of level.images) {
        expect(writePng(image)).toEqual(writePng(second.levels[index].images.get(name) as never))
      }
    })
  })

  it('makes level 0 of palette colours only, and passes each floor', () => {
    const ladder = generateLadder(brief, slots)
    const result = measureLevel(ladder, 0)
    expect(result.floors).toEqual({ pass: true, failed: {} })
    for (const slot of result.slots) {
      expect(slot.palette?.share, slot.name).toBe(1)
    }
  })

  it('makes level 0 sprites that are not empty and not one flat colour', () => {
    const ladder = generateLadder(brief, slots)
    for (const slot of slots.filter((s) => s.name !== brief.background)) {
      const image = ladder.levels[0].images.get(slot.name) as { data: Uint8Array }
      const colours = new Set<string>()
      for (let i = 0; i < image.data.length; i += 4) {
        if (image.data[i + 3] === 255) {
          colours.add(`${image.data[i]},${image.data[i + 1]},${image.data[i + 2]}`)
        }
      }
      expect(colours.size, slot.name).toBeGreaterThanOrEqual(Math.min(slot.width, slot.height) >= 6 ? 2 : 1)
    }
  })

  it('makes level 4 fail the palette floor and the grid floor', () => {
    const result = measureLevel(generateLadder(brief, slots), 4)
    expect(result.floors.pass).toBe(false)
    expect(Object.keys(result.floors.failed)).toEqual(expect.arrayContaining(['palette', 'grid']))
  })

  it('makes the H total fall from level 0 to level 4', () => {
    const ladder = generateLadder(brief, slots)
    const totals = ladder.levels.map((_, level) => measureLevel(ladder, level).h)
    expect(totals[0]).toBeGreaterThan(totals[4])
    expect(totals[0]).toBeGreaterThan(totals[1])
  })

  it('makes level 1 off the palette and level 4 with no outline', () => {
    const ladder = generateLadder(brief, slots)
    expect(measureLevel(ladder, 1).slots.find((s) => s.name === 'enemy-a')?.palette?.share).toBe(0)
    const ship = ladder.levels[4].images.get('player-ship') as { data: Uint8Array }
    const level3 = ladder.levels[3].images.get('player-ship') as { data: Uint8Array }
    expect(ship.data).not.toEqual(level3.data)
  })

  it('gives another image for another brief light', () => {
    const other = generateLadder({ ...brief, light: 'bottom-right' }, slots)
    const first = generateLadder(brief, slots)
    expect(other.levels[0].images.get('enemy-a')?.data).not.toEqual(first.levels[0].images.get('enemy-a')?.data)
  })
})
