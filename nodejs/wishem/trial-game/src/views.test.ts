import type { Component, FieldValue, Model } from '@thrashplay/wishem-core'
import { stubViewTools } from '@thrashplay/wishem-renderer-react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { createElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import Enemy from '../project/product/views/react/Enemy.js'
import EnemyShot from '../project/product/views/react/EnemyShot.js'
import Explosion from '../project/product/views/react/Explosion.js'
import Floor from '../project/product/views/react/Floor.js'
import { FLOOR } from '../project/product/views/react/floor-layout.js'
import Game from '../project/product/views/react/Game.js'
import Player from '../project/product/views/react/Player.js'
import PlayerShot from '../project/product/views/react/PlayerShot.js'
import ShieldBlock from '../project/product/views/react/ShieldBlock.js'
import {
  componentsOfType,
  hashOf,
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  readProductModel,
  readSlotAssets,
  readViewSidecar,
} from './test-support.js'
import type { SlotAsset, ViewSidecar } from './test-support.js'

type View = ComponentType<Record<string, unknown> & { wishem: ViewTools }>

const VIEWS = { Enemy, EnemyShot, Explosion, Floor, Game, Player, PlayerShot, ShieldBlock } as unknown as Partial<
  Record<string, View>
>
const NAMES = Object.keys(VIEWS)

/**
 * The screen pixels of one pixel of the art.
 */
const SCALE = 1

const NEW_HASH = `sha256-${'ab'.repeat(32)}`

const PRELOAD = /<link rel="preload"[^>]*\/>/g

let model: Model
let slots: SlotAsset[]
const sidecars: Partial<Record<string, ViewSidecar>> = {}

/**
 * The tools of a view that read the assets of `from`. The URL of a hash is `/bytes/<hash>`.
 */
const toolsOf = (from: Model): ViewTools =>
  stubViewTools(undefined, {
    assetComponent: (asset: FieldValue | undefined, type: string): Component | undefined =>
      from.assets
        .find((candidate) => candidate.id === asset && candidate.enabled)
        ?.components.find((component) => component.type === type && component.enabled),
    bytesUrl: (hash) => (typeof hash === 'string' ? `/bytes/${hash}` : undefined),
  }).tools

/**
 * The markup of the view of a component, with `values` in place of the values of the model.
 */
const draw = (name: string, component: Component, from: Model, values: Record<string, unknown> = {}): string => {
  const View = VIEWS[name]
  const sidecar = sidecars[name]
  if (View === undefined || sidecar === undefined) {
    throw new Error(`No view ${name}.`)
  }
  const props = Object.fromEntries(
    Object.entries(sidecar.props).map(([prop, field]) => [prop, component.fields[field]]),
  )
  // React adds a preload link for each image of a static render. The page has none.
  return renderToStaticMarkup(createElement(View, { ...props, ...values, wishem: toolsOf(from) })).replace(PRELOAD, '')
}

/**
 * The markup of the first component of the view in the model.
 */
const drawFirst = (name: string, values: Record<string, unknown> = {}, from: Model = model): string => {
  const first = componentsOfType(from, sidecars[name]?.componentType ?? '').at(0)
  if (first === undefined) {
    throw new Error(`No component for the view ${name}.`)
  }
  return draw(name, first.component, from, values)
}

/**
 * The markup of each entity of the model that has a view, by the ID of the entity. The game gets no nested picture.
 */
const drawAll = (from: Model, extra: Record<string, unknown> = {}): Partial<Record<string, string>> =>
  Object.fromEntries(
    NAMES.flatMap((name) =>
      componentsOfType(from, sidecars[name]?.componentType ?? '').map(({ entity, component }) => [
        entity.id,
        draw(
          name,
          component,
          from,
          name === 'Game' ? { sprites: [] } : { alive: true, active: true, timer: 1, ...extra },
        ),
      ]),
    ),
  )

const slotOf = (name: string): SlotAsset => {
  const slot = slots.find((candidate) => candidate.name === name)
  if (slot === undefined) {
    throw new Error(`No slot ${name}.`)
  }
  return slot
}

/**
 * A length of the art in the CSS of React, which writes 0 with no unit.
 */
const px = (pixels: number): string => (pixels === 0 ? '0' : `${String(pixels * SCALE)}px`)

/**
 * The `img` element that draws the slot at a place of the stage.
 */
const imageOf = (slot: SlotAsset, x: number, y: number): string =>
  `<img src="/bytes/${hashOf(model, slot.asset)}" alt="" draggable="false" style="position:absolute;left:${px(x)};top:${px(y)};width:${String(slot.width * SCALE)}px;height:${String(slot.height * SCALE)}px;image-rendering:pixelated"/>`

/**
 * A copy of the model in which the image of one asset has a new hash, as after a new PNG file of its slot.
 */
const withNewArt = (asset: string, hash: string): Model => ({
  ...model,
  assets: model.assets.map((candidate) =>
    candidate.id === asset ?
      {
        ...candidate,
        components: candidate.components.map((component) =>
          component.type === IMAGE_TYPE ?
            { ...component, fields: { ...component.fields, [IMAGE_BYTES_FIELD]: hash } }
          : component,
        ),
      }
    : candidate,
  ),
})

beforeAll(async () => {
  model = await readProductModel()
  slots = await readSlotAssets()
  for (const name of NAMES) {
    sidecars[name] = await readViewSidecar(name)
  }
})

describe('The sidecars of the views', () => {
  it.each(NAMES)(
    '%s is a React view of a component type of the model, and maps each prop to a field of the type',
    (name) => {
      const sidecar = sidecars[name]
      const definition = model.definitions.find((candidate) => candidate.id === sidecar?.componentType)
      expect(sidecar?.kind).toBe('react')
      expect(definition, name).toBeDefined()
      const fields = definition?.fields.map((field) => field.id) ?? []
      expect(Object.values(sidecar?.props ?? {}).filter((field) => !fields.includes(field))).toEqual([])
    },
  )
})

describe('Each piece draws the image of its slot', () => {
  it.each([
    ['Player', 'player-ship', 272, 604],
    ['Enemy', 'enemy-a', 44, 64],
    ['ShieldBlock', 'shield-block', 106, 516],
  ])('%s draws %s at its place, at 1 screen pixel for each pixel', (name, slot, x, y) => {
    expect(drawFirst(name)).toBe(imageOf(slotOf(slot), x, y))
  })

  it.each([
    ['PlayerShot', 'player-shot', { active: true, x: 111, y: 200 }],
    ['EnemyShot', 'enemy-shot', { active: true, x: 60, y: 120 }],
    ['Explosion', 'explosion', { timer: 3, x: 80, y: 64 }],
  ])('%s draws %s while it is on the stage', (name, slot, values) => {
    expect(drawFirst(name, values)).toBe(imageOf(slotOf(slot), values.x, values.y))
  })

  it.each([
    ['top', 0, 'enemy-a', 44, 64],
    ['middle', 7, 'enemy-b', 44, 140],
    ['bottom', 14, 'enemy-c', 44, 216],
  ])('the enemies of the %s row draw their frames 0 to 3 in turn', (_row, index, first, x, y) => {
    const enemy = componentsOfType(model, sidecars.Enemy?.componentType ?? '').at(index)
    if (enemy === undefined) {
      throw new Error('No enemy.')
    }
    const frames = [first, `${first}-2`, `${first}-3`, `${first}-4`]
    frames.forEach((slot, frame) => {
      expect(draw('Enemy', enemy.component, model, { frame }), slot).toBe(imageOf(slotOf(slot), x, y))
    })
  })

  it('an enemy with no frame draws its first image', () => {
    expect(drawFirst('Enemy', { frame: undefined })).toBe(imageOf(slotOf('enemy-a'), 44, 64))
  })

  it.each([
    [0, 'explosion'],
    [1, 'explosion-2'],
    [2, 'explosion-3'],
    [3, 'explosion-4'],
  ])('the explosion with frame %i draws %s while the timer is more than 0', (frame, slot) => {
    expect(drawFirst('Explosion', { timer: 3, frame, x: 80, y: 64 })).toBe(imageOf(slotOf(slot), 80, 64))
  })

  it.each([
    [0, 'shield-block'],
    [1, 'shield-block-2'],
    [2, 'shield-block-3'],
  ])('a shield block with %i hits draws %s', (hits, slot) => {
    expect(drawFirst('ShieldBlock', { hits })).toBe(imageOf(slotOf(slot), 106, 516))
  })

  it('each row of the formation draws the enemy of its row', () => {
    const type = sidecars.Enemy?.componentType ?? ''
    const drawn = componentsOfType(model, type).map(({ component }) => draw('Enemy', component, model))
    const count = (slot: string) =>
      drawn.filter((markup) => markup.includes(`/bytes/${hashOf(model, slotOf(slot).asset)}"`)).length
    expect(drawn).toHaveLength(21)
    expect([count('enemy-a'), count('enemy-b'), count('enemy-c')]).toEqual([7, 7, 7])
  })

  it('the explosion draws nothing at timer 0 in each frame', () => {
    for (const frame of [0, 1, 2, 3]) {
      expect(drawFirst('Explosion', { timer: 0, frame })).toBe('')
    }
  })

  it.each([
    ['Enemy', { alive: false }],
    ['ShieldBlock', { alive: false }],
    ['PlayerShot', { active: false }],
    ['EnemyShot', { active: false }],
    ['Explosion', { timer: 0 }],
  ])('%s draws nothing when it is not on the stage', (name, values) => {
    expect(drawFirst(name, values)).toBe('')
  })

  it('a piece with no image draws nothing', () => {
    expect(drawFirst('Player', { image: undefined })).toBe('')
    expect(drawFirst('Player', { image: 'a_00000000-0000-4000-8000-000000000000' })).toBe('')
  })
})

describe('The view of the game', () => {
  const nested: ReactNode[] = [createElement('i', { key: 'a' }, 'first'), createElement('i', { key: 'b' }, 'second')]

  it('draws the stage at 608 by 688 screen pixels with no background, and then the pieces in their order', () => {
    const markup = drawFirst('Game', { sprites: nested, lives: 0 })
    expect(markup).toContain('width:608px;height:688px')
    expect(markup.indexOf('<i>first</i><i>second</i>')).toBeGreaterThan(-1)
    expect(markup.indexOf('<img')).toBe(-1)
  })

  it('lists the floor entity first, so that the floor is under each other piece', () => {
    const game = componentsOfType(model, sidecars.Game?.componentType ?? '').at(0)
    const listed = game?.component.fields[sidecars.Game?.props.sprites ?? ''] as string[]
    expect(listed[0]).toBe(componentsOfType(model, sidecars.Floor?.componentType ?? '').at(0)?.entity.id)
    expect(model.entities.findIndex((entity) => entity.id === listed[0])).toBeGreaterThan(
      model.entities.findIndex((entity) => entity.id === listed[1]),
    )
  })

  it('shows the score, the wave, and one icon for each life', () => {
    const markup = drawFirst('Game', { sprites: [], score: 120, wave: 3, lives: 2 })
    expect(markup).toContain('SCORE 00120')
    expect(markup).toContain('WAVE 3')
    expect(markup).toContain(imageOf(slotOf('lives-icon'), 560, 4))
    expect(markup).toContain(imageOf(slotOf('lives-icon'), 520, 4))
    expect(markup.split(`/bytes/${hashOf(model, slotOf('lives-icon').asset)}"`)).toHaveLength(3)
  })

  it('shows GAME OVER only after the game ends', () => {
    expect(drawFirst('Game', { sprites: [], state: 'playing' })).not.toContain('GAME OVER')
    expect(drawFirst('Game', { sprites: [], state: 'over' })).toContain('GAME OVER')
  })

  it('the model lists each entity that has a view as a piece of the stage, one time', () => {
    const game = componentsOfType(model, sidecars.Game?.componentType ?? '').at(0)
    const listed = game?.component.fields[sidecars.Game?.props.sprites ?? '']
    const pieces = NAMES.filter((name) => name !== 'Game').flatMap((name) =>
      componentsOfType(model, sidecars[name]?.componentType ?? '').map(({ entity }) => entity.id),
    )
    expect([...(listed as string[])].sort()).toEqual(pieces.sort())
  })
})

describe('The view of the floor', () => {
  const floorSlot = (char: string) => slotOf(FLOOR.tiles[char].slot)
  const images = (markup: string) => markup.match(/<img[^>]*\/>/g) ?? []

  it('draws 418 pictures, one for each cell, from the left top corner', () => {
    const drawn = images(drawFirst('Floor'))
    expect(drawn).toHaveLength(19 * 22)
    expect(drawn[0]).toBe(imageOf(floorSlot('.'), 0, 0))
    expect(drawn[2 * 19 + 3]).toBe(imageOf(floorSlot('.'), 96, 64))
    expect(drawn[21 * 19 + 18]).toBe(imageOf(floorSlot('.'), 576, 672))
  })

  it('draws the tile of the layout in each cell', () => {
    const drawn = images(drawFirst('Floor'))
    FLOOR.layout.forEach((row, line) => {
      Array.from(row).forEach((char, column) => {
        expect(drawn[line * 19 + column], `${String(column)}, ${String(line)}`).toBe(
          imageOf(floorSlot(char), 32 * column, 32 * line),
        )
      })
    })
  })

  it('draws the cell (15, 9) with floor-corner-ne', () => {
    expect(images(drawFirst('Floor'))[9 * 19 + 15]).toBe(imageOf(slotOf('floor-corner-ne'), 480, 288))
  })

  it('draws nothing for a cell whose tile has no image', () => {
    expect(images(drawFirst('Floor', { base: undefined }))).toHaveLength(418 - 362)
  })

  it('a new image of floor-corner-ne changes only the cell at x 480, y 288', () => {
    const slot = slotOf('floor-corner-ne')
    const before = images(drawFirst('Floor'))
    const after = images(drawFirst('Floor', {}, withNewArt(slot.asset, NEW_HASH)))
    const changed = before.flatMap((image, at) => (image === after[at] ? [] : [at]))
    expect(changed).toEqual([9 * 19 + 15])
    expect(after[9 * 19 + 15]).toBe(
      imageOf(slot, 480, 288).replace(`/bytes/${hashOf(model, slot.asset)}`, `/bytes/${NEW_HASH}`),
    )
  })

  it.each(Object.values(FLOOR.tiles).map(({ slot }) => slot))('a new image of %s changes only its cells', (name) => {
    const slot = slotOf(name)
    const cells = FLOOR.layout.flatMap((row, line) =>
      Array.from(row).flatMap((char, column) => (FLOOR.tiles[char].slot === name ? [line * 19 + column] : [])),
    )
    const before = images(drawFirst('Floor'))
    const after = images(drawFirst('Floor', {}, withNewArt(slot.asset, NEW_HASH)))
    expect(cells.length).toBeGreaterThan(0)
    expect(before.flatMap((image, at) => (image === after[at] ? [] : [at]))).toEqual(cells)
  })
})

describe('A new image of one slot', () => {
  it.each(['player-ship', 'enemy-a', 'enemy-b', 'enemy-c', 'player-shot', 'enemy-shot', 'explosion', 'shield-block'])(
    '%s changes each piece of that slot and no other piece',
    (name) => {
      const slot = slotOf(name)
      const before = drawAll(model)
      const after = drawAll(withNewArt(slot.asset, NEW_HASH))
      const users = model.entities
        .filter((entity) => entity.components.some((component) => Object.values(component.fields).includes(slot.asset)))
        .map((entity) => entity.id)

      const changed = Object.keys(before).filter((entity) => before[entity] !== after[entity])

      expect(users.length).toBeGreaterThan(0)
      expect(changed.sort()).toEqual(users.sort())
      for (const entity of changed) {
        expect(after[entity]).toBe(before[entity]?.replace(`/bytes/${hashOf(model, slot.asset)}`, `/bytes/${NEW_HASH}`))
      }
    },
  )

  it.each<[string, Record<string, unknown>]>([
    ...['a', 'b', 'c'].flatMap((row) =>
      [1, 2, 3].map((frame): [string, Record<string, unknown>] => [`enemy-${row}-${String(frame + 1)}`, { frame }]),
    ),
    ...[1, 2, 3].map((frame): [string, Record<string, unknown>] => [
      `explosion-${String(frame + 1)}`,
      { frame, timer: 3 },
    ]),
    ['shield-block-2', { hits: 1 }],
    ['shield-block-3', { hits: 2 }],
  ])('%s changes each piece that shows it, and no other piece', (name, shown) => {
    const slot = slotOf(name)
    const before = drawAll(model, shown)
    const after = drawAll(withNewArt(slot.asset, NEW_HASH), shown)
    const users = model.entities
      .filter((entity) => entity.components.some((component) => Object.values(component.fields).includes(slot.asset)))
      .map((entity) => entity.id)

    const changed = Object.keys(before).filter((entity) => before[entity] !== after[entity])

    expect(users.length).toBeGreaterThan(0)
    expect(changed.sort()).toEqual(users.sort())
  })

  it.each(['enemy-a-2', 'enemy-b-3', 'enemy-c-4', 'explosion-2', 'explosion-4'])(
    '%s changes no piece while the pieces show the first frame',
    (name) => {
      const slot = slotOf(name)

      expect(drawAll(withNewArt(slot.asset, NEW_HASH), { frame: 0 })).toEqual(drawAll(model, { frame: 0 }))
    },
  )

  it.each(['lives-icon'])('%s changes only that image of the view of the game', (name) => {
    const slot = slotOf(name)
    const before = drawAll(model)
    const after = drawAll(withNewArt(slot.asset, NEW_HASH))
    const game = componentsOfType(model, sidecars.Game?.componentType ?? '').at(0)?.entity.id ?? ''

    expect(Object.keys(before).filter((entity) => before[entity] !== after[entity])).toEqual([game])
    expect(after[game]).toBe(before[game]?.replaceAll(`/bytes/${hashOf(model, slot.asset)}`, `/bytes/${NEW_HASH}`))
  })
})
