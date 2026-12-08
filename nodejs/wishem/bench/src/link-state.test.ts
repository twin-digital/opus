// @vitest-environment node
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Entity, type Model } from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  hubInputs,
  openLink,
  serveLink,
  type Input,
  type JoinedState,
} from '@thrashplay/wishem-hub'
import { createUpdate, UPDATE_START, type UpdatePart } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel, moverScript } from './full-size.ts'

const SEED = 1447
const INPUTS = 1000

const { types, fields } = fullSizeIds
const store = storeInputs()

/**
 * A generator of numbers from 0 to less than 1 (mulberry32).
 */
const seeded = (seed: number) => {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const textOfParts = (state: JoinedState) => Object.entries(state).map(([id, part]) => [id, JSON.stringify(part)])

describe('The state of a remote port has the JSON text of the state of the hub', () => {
  it(`${String(INPUTS)} random inputs on the model of the full size (seed ${String(SEED)})`, async () => {
    const hub = createHub({
      subsystems: [
        createTime(),
        ...createUpdate({ store: createStore({ model: fullSizeModel() }), scripts: [moverScript({ frame: true })] }),
      ],
    })
    hub.start()
    const [client, server] = createChannelPair()
    serveLink(hub, server)
    const link = await openLink(client, [
      { id: 'page', kind: 'output' },
      { id: 'clock', kind: 'input' },
    ])

    const random = seeded(SEED)
    const below = (limit: number) => Math.floor(random() * limit)
    const pick = <T>(list: readonly T[]): T => list[below(list.length)]
    const model = () => hub.read().store as Model
    let added = 0

    const newMover = (): Entity => {
      added++
      const number = added.toString(16).padStart(12, '0')
      const [source] = fullSizeModel().entities.filter((entity) => entity.components[0].type === types.mover)
      return {
        id: `e_00000009-0000-4000-8000-${number}`,
        enabled: true,
        components: [{ ...source.components[0], id: `c_00000009-0000-4000-8000-${number}` }],
      }
    }

    const setField = (): Input => {
      const component = pick(model().entities.flatMap((entity) => entity.components))
      const [field, value] =
        component.type === types.room ? [fields.room.tiles, '#'.repeat(1 + below(40))]
        : component.type === types.mover ? [fields.mover.speed, 1 + below(200)]
        : [fields.thing.x, below(640)]
      return store.setField({ component: component.id, field, value })
    }

    const enabledFlag = (): Input => {
      const entity = pick(model().entities)
      return random() < 0.5 ?
          store.setEntityEnabled({ entity: entity.id, enabled: !entity.enabled })
        : store.setComponentEnabled({
            component: entity.components[0].id,
            enabled: !entity.components[0].enabled,
          })
    }

    const kinds: Record<string, number> = {}
    const nextInput = (): Input => {
      const kind = random()
      if (kind < 0.05) {
        const first = hub.recordStart().seq
        return hubInputs.rewind(first + below(hub.seq - first + 1))
      }
      if (kind < 0.45) {
        return timeInputs.advance(pick([50, 33, 16]))
      }
      if (kind < 0.7) {
        return setField()
      }
      if (kind < 0.8) {
        return store.addEntity(newMover(), below(model().entities.length + 1))
      }
      if (kind < 0.9) {
        return store.removeEntity(pick(model().entities).id)
      }
      return enabledFlag()
    }

    expect(await link.ports.clock.submit({ type: UPDATE_START })).toMatchObject({ ok: true })
    for (let count = 1; count <= INPUTS; count++) {
      const input = nextInput()
      kinds[input.type] = (kinds[input.type] ?? 0) + 1
      expect(await link.ports.clock.submit(input)).toMatchObject({ ok: true })
      expect(textOfParts(link.ports.page.read()), `input ${String(count)}: ${input.type}`).toEqual(
        textOfParts(hub.read()),
      )
    }

    expect((hub.read().update as UpdatePart).fault).toBeNull()
    for (const type of [
      'hub/rewind',
      'time/advance',
      'store/set-field',
      'store/add-entity',
      'store/remove-entity',
      'store/set-entity-enabled',
      'store/set-component-enabled',
    ]) {
      expect(kinds[type], type).toBeGreaterThan(20)
    }
    link.close()
    hub.stop()
  }, 60_000)
})
