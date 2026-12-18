import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { floorSlotAt, projectFolder } from './index.js'
import type { AssetSlots } from './index.js'

/**
 * One piece of the scene: a slot and its left top corner on the stage.
 */
export interface ScenePiece {
  slot: string
  x: number
  y: number
}

/**
 * The scene of the screenshot of the judge.
 */
export interface Scene {
  width: number
  height: number
  /**
   * The pieces in the order of drawing.
   */
  pieces: readonly ScenePiece[]
}

interface Definition {
  id: string
  label: string
  fields: { id: string; label: string }[]
}

interface State {
  entities: { id: string; components: { type: string; fields: Record<string, unknown> }[] }[]
}

const STAGE = { width: 608, height: 688 }
const ENEMY_SLOTS = ['enemy-a', 'enemy-b', 'enemy-c']
const SHIELD_SLOTS = ['shield-block', 'shield-block-2', 'shield-block-3']
const BLOCKS_PER_SHIELD = 6
const LIVES = [560, 520, 480]

/**
 * A reader of the start state: the values of the component of an entity, by the label of its type and of its fields.
 */
const readStart = () => {
  const folder = join(projectFolder, 'product', 'model')
  const definitions = readdirSync(join(folder, 'definitions'))
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(folder, 'definitions', name), 'utf8')) as Definition)
  const state = JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8')) as State
  const byId = new Map(state.entities.map((entity) => [entity.id, entity]))
  const labelOf = (type: string) => definitions.find((definition) => definition.id === type)?.label
  const valueOf = (entityId: string, field: string): unknown => {
    const component = byId.get(entityId)?.components[0]
    const definition = definitions.find(({ id }) => id === component?.type)
    const id = definition?.fields.find(({ label }) => label === field)?.id
    return id === undefined ? undefined : component?.fields[id]
  }
  const typeOf = (entityId: string) => labelOf(byId.get(entityId)?.components[0].type ?? '')
  const game = state.entities.find((entity) => labelOf(entity.components[0].type) === 'Game')
  const sprites = valueOf(game?.id ?? '', 'sprites') as string[]
  return { sprites, typeOf, number: (entityId: string, field: string) => valueOf(entityId, field) as number }
}

/**
 * The scene of the screenshot of the judge: the floor, then the pieces of the start state in the order of the field
 * `sprites` of the game, then the lives icons.
 */
export const sceneOf = (manifest: AssetSlots): Scene => {
  const { floor } = manifest
  const pieces: ScenePiece[] = []
  for (let row = 0; row < floor.rows; row += 1) {
    for (let column = 0; column < floor.columns; column += 1) {
      pieces.push({ slot: floorSlotAt(floor, column, row), x: floor.tile * column, y: floor.tile * row })
    }
  }
  const { sprites, typeOf, number } = readStart()
  const at = (id: string) => ({ x: number(id, 'x'), y: number(id, 'y') })
  const ofType = (type: string) => sprites.filter((id) => typeOf(id) === type)
  const enemies = ofType('Enemy')
  const shields = ofType('Shield block')
  const bottom = enemies
    .filter((id) => number(id, 'row') === 2)
    .sort((a, b) => number(a, 'column') - number(b, 'column'))
  const [player] = ofType('Player')
  const topOf = (shield: number) =>
    Math.min(
      ...shields.slice(shield * BLOCKS_PER_SHIELD, (shield + 1) * BLOCKS_PER_SHIELD).map((id) => number(id, 'y')),
    )
  const slotOf = (id: string): ScenePiece | undefined => {
    switch (typeOf(id)) {
      case 'Enemy':
        return {
          slot: id === bottom[3] ? 'explosion-2' : ENEMY_SLOTS[number(id, 'row')],
          ...at(id),
        }
      case 'Shield block': {
        const shield = Math.floor(shields.indexOf(id) / BLOCKS_PER_SHIELD)
        return { slot: number(id, 'y') === topOf(shield) ? SHIELD_SLOTS[shield] : 'shield-block', ...at(id) }
      }
      case 'Player':
        return { slot: 'player-ship', ...at(id) }
      case 'Player shot':
        return { slot: 'player-shot', x: number(player, 'x') + 29, y: number(player, 'y') - 120 }
      case 'Enemy shot':
        return id === ofType('Enemy shot')[0] ?
            { slot: 'enemy-shot', x: number(bottom[1], 'x') + 27, y: number(bottom[1], 'y') + 124 }
          : undefined
      default:
        return undefined
    }
  }
  for (const id of sprites) {
    const piece = slotOf(id)
    if (piece !== undefined) {
      pieces.push(piece)
    }
  }
  for (const x of LIVES) {
    pieces.push({ slot: 'lives-icon', x, y: 4 })
  }
  return { ...STAGE, pieces }
}
