import type { Model } from '@thrashplay/wishem-core'
import { beforeAll, describe, expect, it } from 'vitest'
import { floorSlotAt, readAssetSlots } from './index.js'
import type { AssetSlots } from './index.js'
import { sceneOf } from './scene.js'
import type { Scene, ScenePiece } from './scene.js'
import { componentsOfType, readProductModel, readViewSidecar } from './test-support.js'

let model: Model
let manifest: AssetSlots
let scene: Scene
const types: Record<string, string> = {}
const places: Record<string, { x: string; y: string }> = {}

const NAMES = ['Enemy', 'EnemyShot', 'Player', 'PlayerShot', 'ShieldBlock']

/**
 * The place of each entity of a view, in the order of the state.
 */
const placesOf = (name: string): { x: number; y: number }[] =>
  componentsOfType(model, types[name]).map(({ component }) => ({
    x: component.fields[places[name].x] as number,
    y: component.fields[places[name].y] as number,
  }))

const FLOOR_COUNT = 19 * 22

beforeAll(async () => {
  model = await readProductModel()
  manifest = await readAssetSlots()
  scene = sceneOf(manifest)
  for (const name of NAMES) {
    const sidecar = await readViewSidecar(name)
    types[name] = sidecar.componentType
    places[name] = { x: sidecar.props.x, y: sidecar.props.y }
  }
})

const after = (): ScenePiece[] => scene.pieces.slice(FLOOR_COUNT).map((piece) => ({ ...piece }))

describe('The scene of the screenshot', () => {
  it('has the size of the stage', () => {
    expect([scene.width, scene.height]).toEqual([608, 688])
  })

  it('starts with one floor piece for each cell, at 32 c and 32 r', () => {
    const { floor } = manifest
    expect(scene.pieces.slice(0, FLOOR_COUNT)).toEqual(
      Array.from({ length: floor.columns * floor.rows }, (_, index) => {
        const column = index % floor.columns
        const row = Math.floor(index / floor.columns)
        return { slot: floorSlotAt(floor, column, row), x: 32 * column, y: 32 * row }
      }),
    )
  })

  it('puts each enemy at its place, with the first frame of its row, and the fourth of the bottom row is an explosion', () => {
    const enemies = placesOf('Enemy')
    expect(enemies).toHaveLength(21)
    const rest = after()
    enemies.forEach(({ x, y }, index) => {
      const row = Math.floor(index / 7)
      const slot = index === 17 ? 'explosion-2' : ['enemy-a', 'enemy-b', 'enemy-c'][row]
      expect(rest.filter((piece) => piece.x === x && piece.y === y && piece.slot === slot)).toHaveLength(1)
    })
  })

  it('puts the player at its place', () => {
    const [player] = placesOf('Player')
    expect(after().filter((piece) => piece.slot === 'player-ship')).toEqual([
      { slot: 'player-ship', x: player.x, y: player.y },
    ])
  })

  it('puts each shield block at its place, with the series of the shields', () => {
    const blocks = placesOf('ShieldBlock')
    expect(blocks).toHaveLength(18)
    const rest = after()
    blocks.forEach(({ x, y }, index) => {
      const shield = Math.floor(index / 6)
      const top = Math.min(...blocks.slice(shield * 6, shield * 6 + 6).map((block) => block.y))
      const slot = y === top ? ['shield-block', 'shield-block-2', 'shield-block-3'][shield] : 'shield-block'
      expect(rest.filter((piece) => piece.x === x && piece.y === y && piece.slot.startsWith('shield-block'))).toEqual([
        { slot, x, y },
      ])
    })
  })

  it('has one shot of the player and one shot of an enemy at the places of D4', () => {
    const [player] = placesOf('Player')
    const enemies = placesOf('Enemy')
    const rest = after()
    expect(rest.filter((piece) => piece.slot === 'player-shot')).toEqual([
      { slot: 'player-shot', x: player.x + 29, y: player.y - 120 },
    ])
    expect(rest.filter((piece) => piece.slot === 'enemy-shot')).toEqual([
      { slot: 'enemy-shot', x: enemies[15].x + 27, y: enemies[15].y + 124 },
    ])
  })

  it('ends with three lives icons', () => {
    expect(scene.pieces.slice(-3)).toEqual([
      { slot: 'lives-icon', x: 560, y: 4 },
      { slot: 'lives-icon', x: 520, y: 4 },
      { slot: 'lives-icon', x: 480, y: 4 },
    ])
  })

  it('has 463 pieces: no other piece', () => {
    expect(scene.pieces).toHaveLength(FLOOR_COUNT + 18 + 21 + 1 + 1 + 1 + 3)
  })

  it('uses only slots of the manifest, and holds the slots of the series', () => {
    const names = new Set(manifest.slots.map((slot) => slot.name))
    const used = new Set(scene.pieces.map((piece) => piece.slot))
    for (const slot of used) {
      expect(names.has(slot)).toBe(true)
    }
    for (const slot of ['floor-patch', 'explosion-2', 'shield-block-2', 'shield-block-3', 'lives-icon']) {
      expect(used.has(slot)).toBe(true)
    }
  })
})
