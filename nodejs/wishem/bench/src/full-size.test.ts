// @vitest-environment node
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, validateModel, type FieldValue, type Id, type Model } from '@thrashplay/wishem-core'
import { createHub, type Input } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { createUpdate, UPDATE_SEND, UPDATE_START, type UpdatePart } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel, moverScript, oneMoverModel } from './full-size.ts'

const { types, movers } = fullSizeIds
const fields = fullSizeIds.fields.mover
const room = fullSizeIds.fields.room

const componentsOf = (model: Model, type: Id) =>
  model.entities.flatMap((entity) => entity.components).filter((component) => component.type === type)

const valueOf = (model: Model, component: Id, field: Id): FieldValue | undefined =>
  model.entities.flatMap((entity) => entity.components).find((candidate) => candidate.id === component)?.fields[field]

const tilesOf = (text: FieldValue) => (text as string).replaceAll('\n', '').length

const positions = (model: Model) =>
  movers.map((mover) => ({
    x: valueOf(model, mover, fields.x) as number,
    y: valueOf(model, mover, fields.y) as number,
  }))

/**
 * A construct with the subsystems `time`, `update`, and `store`, after `update/start`.
 */
const startConstruct = async (model: Model, script: LoadedScript) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [script] })],
  })
  hub.start()
  const port = hub.attach({ id: 'clock', kind: 'input' })
  const submit = async (input: Input) => {
    expect(await port.submit(input)).toMatchObject({ ok: true })
  }
  await submit({ type: UPDATE_START })
  return {
    submit,
    tick: (ms = 50) => submit(timeInputs.advance(ms)),
    model: () => hub.read().store as Model,
    update: () => hub.read().update as UpdatePart,
  }
}

const changedFields = (before: Model, after: Model) =>
  after.entities
    .flatMap((entity) => entity.components)
    .flatMap((component) =>
      Object.entries(component.fields)
        .filter(([field, value]) => valueOf(before, component.id, field) !== value)
        .map(([field]) => ({ component: component.id, field })),
    )

describe('The package bench gives the model of the full size', () => {
  it('The counts', () => {
    const model = fullSizeModel()
    const rooms = componentsOf(model, types.room)
    const tiles = rooms.map((entry) => tilesOf(entry.fields[room.tiles]))
    const shown = rooms.filter((entry) => entry.fields[room.shown] === true)

    expect(model.entities).toHaveLength(95)
    expect(rooms).toHaveLength(19)
    expect(componentsOf(model, types.mover)).toHaveLength(9)
    expect(componentsOf(model, types.thing)).toHaveLength(67)
    expect(shown).toHaveLength(1)
    const rows = (shown[0].fields[room.tiles] as string).split('\n')
    expect(rows).toHaveLength(20)
    expect(rows.every((row) => row.length === 40)).toBe(true)
    expect(Math.max(...tiles)).toBe(800)
    expect(tiles.filter((count) => count === 800)).toHaveLength(1)
    const total = tiles.reduce((sum, count) => sum + count, 0)
    expect(total).toBeGreaterThanOrEqual(6500)
    expect(total).toBeLessThanOrEqual(6700)
    expect(validateModel(model)).toMatchObject({ ok: true, warnings: [] })
  })

  it('names the 9 movers of the model', () => {
    const model = fullSizeModel()
    expect(movers).toEqual(componentsOf(model, types.mover).map((component) => component.id))
    expect(movers.map((mover) => valueOf(model, mover, fields.name))).toEqual([
      'hero',
      ...Array.from({ length: 8 }, (_item, index) => `creature-${String(index + 1)}`),
    ])
  })
})

describe('The position of a mover is smooth', () => {
  it('The definitions', () => {
    const smooth = fullSizeModel().definitions.flatMap((type) =>
      type.fields
        .filter((field) => 'smooth' in field)
        .map((field) => ({ type: type.id, field: field.id, smooth: field.smooth })),
    )

    expect(smooth).toEqual([
      { type: types.mover, field: fields.x, smooth: true },
      { type: types.mover, field: fields.y, smooth: true },
    ])
  })

  it('The same writes', async () => {
    const construct = await startConstruct(fullSizeModel(), moverScript())
    const before = positions(construct.model())
    await construct.tick(50)

    expect(construct.update().writes).toHaveLength(18)
    const moved = positions(construct.model()).map(({ x }, index) => x - before[index].x)
    for (const step of moved) {
      expect(Math.abs(step)).toBeCloseTo(3.5, 6)
    }
  })
})

describe('The model of the full size is the same at each call', () => {
  it('Two calls', () => {
    expect(JSON.stringify(fullSizeModel())).toBe(JSON.stringify(fullSizeModel()))
    expect(JSON.stringify(oneMoverModel())).toBe(JSON.stringify(oneMoverModel()))
  })
})

describe('The model of the full size holds no content of a game', () => {
  it('The texts of the model', () => {
    const texts = fullSizeModel()
      .entities.flatMap((entity) => entity.components)
      .flatMap((component) => Object.values(component.fields))
      .filter((value) => typeof value === 'string')
    const patterns = [/^room-\d+$/, /^thing-\d+$/, /^The text of the thing \d+\.$/, /^hero$|^creature-\d$/, /^[#.\n]+$/]

    expect(texts.filter((text) => !patterns.some((pattern) => pattern.test(text)))).toEqual([])
  })
})

describe('The script Mover moves each mover at each tick', () => {
  it('A tick of 50 ms', async () => {
    const construct = await startConstruct(fullSizeModel(), moverScript())
    const before = positions(construct.model())
    await construct.tick()
    const after = positions(construct.model())

    const { writes } = construct.update()
    expect(writes).toHaveLength(18)
    expect(new Set(writes.map((write) => write.type !== 'add-asset' && write.payload.field))).toEqual(
      new Set([fields.x, fields.y]),
    )
    for (const [index, position] of after.entries()) {
      expect(Math.abs(position.x - before[index].x)).toBeCloseTo(3.5, 9)
      expect(Math.abs(position.y - before[index].y)).toBeCloseTo(3.5, 9)
    }
  })

  it('A mover turns at a side', async () => {
    const construct = await startConstruct(fullSizeModel(), moverScript())
    let last = positions(construct.model())
    let directions: { x: number; y: number }[] | undefined
    const turns = movers.map(() => 0)
    for (let tick = 1; tick <= 400; tick++) {
      await construct.tick()
      const next = positions(construct.model())
      expect(construct.update().writes, `tick ${String(tick)}`).toHaveLength(18)
      expect(next.every(({ x, y }) => x >= 0 && x <= 640 && y >= 0 && y <= 320)).toBe(true)
      const moved = next.map(({ x, y }, index) => ({
        x: Math.sign(x - last[index].x),
        y: Math.sign(y - last[index].y),
      }))
      for (const [index, direction] of moved.entries()) {
        if (directions && (direction.x !== directions[index].x || direction.y !== directions[index].y)) {
          turns[index]++
        }
      }
      directions = moved
      last = next
    }

    expect(turns.every((count) => count >= 1)).toBe(true)
  })

  it('gives a position that depends on the time and not on the number of ticks', async () => {
    const one = await startConstruct(fullSizeModel(), moverScript())
    const two = await startConstruct(fullSizeModel(), moverScript())
    await one.tick(100)
    await two.tick(50)
    await two.tick(50)

    expect(positions(two.model())).toEqual(positions(one.model()))
  })

  it('uses the speed of each mover and skips a mover that is not active', async () => {
    const model = fullSizeModel()
    const [fast, still] = componentsOf(model, types.mover)
    fast.fields[fields.speed] = 140
    still.fields[fields.active] = false
    const construct = await startConstruct(model, moverScript())
    const before = positions(construct.model())
    await construct.tick()
    const after = positions(construct.model())

    expect(Math.abs(after[0].x - before[0].x)).toBeCloseTo(7, 9)
    expect(after[1]).toEqual(before[1])
    expect(construct.update().writes).toHaveLength(16)
  })

  it('has a handler ping that writes no prop', async () => {
    const construct = await startConstruct(fullSizeModel(), moverScript({ frame: true }))
    await construct.tick()
    const before = construct.model()
    await construct.submit({ type: UPDATE_SEND, payload: { component: movers[0], name: 'ping' } })

    expect(moverScript().handlers).toHaveProperty('ping')
    expect(construct.update()).toMatchObject({ writes: [], fault: null })
    expect(construct.model()).toBe(before)
  })
})

describe('A tick of the model can change exactly three fields', () => {
  it('One mover with a frame', async () => {
    const construct = await startConstruct(oneMoverModel(), moverScript({ frame: true }))
    for (let tick = 1; tick <= 10; tick++) {
      const before = construct.model()
      await construct.tick()
      expect(changedFields(before, construct.model()), `tick ${String(tick)}`).toEqual(
        [fields.x, fields.y, fields.frame].map((field) => ({ component: movers[0], field })),
      )
    }
  })

  it('has only the first mover active', () => {
    expect(movers.map((mover) => valueOf(oneMoverModel(), mover, fields.active))).toEqual([
      true,
      ...Array.from({ length: 8 }, () => false),
    ])
  })
})
