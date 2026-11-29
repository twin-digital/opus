import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { createRandom, type LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { attachScripts } from './scripts-port.js'
import { UPDATE_ID, createUpdate } from './update.js'

const TYPE = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const COLOR = 'fld_22222222-2222-4222-8222-222222222222'
const ENTITY = 'e_11111111-1111-4111-8111-111111111111'
const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207']

const componentId = (n: number) => `c_${n.toString(16).padStart(8, '0')}-1111-4111-8111-111111111111`

const model = (component: string): Model => ({
  assets: [],
  definitions: [
    {
      id: TYPE,
      label: 'Thing',
      fields: [
        { id: COUNT, label: 'count', type: 'number' },
        { id: COLOR, label: 'color', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [{ id: component, type: TYPE, enabled: true, fields: { [COUNT]: 0, [COLOR]: COLORS[0] } }],
    },
  ],
})

const script = (handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Thing',
  componentType: TYPE,
  props: { count: COUNT, color: COLOR },
  handlers,
})

const randomColor: LoadedScript['handlers'] = {
  'time/advance': (_props, { random }) => ({ color: COLORS[Math.floor(random() * COLORS.length)] }),
}

const counting: LoadedScript['handlers'] = {
  start: () => ({ count: 100 }),
  'time/advance': (props) => ({ count: (props.count as number) + 1 }),
}

const subsystems = (component: string, handlers: LoadedScript['handlers']): ModelSubsystem[] => [
  createTime(),
  ...createUpdate({ store: createStore({ model: model(component) }), scripts: [script(handlers)] }),
]

/** A hub with a checkpoint interval larger than the number of inputs: no target of a rewind is a checkpoint. */
const open = (list: ModelSubsystem[], record?: HubRecord) => {
  const hub = createHub({ subsystems: list, checkpointInterval: 1000, ...(record ? { record } : {}) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const field = (id: string) => (hub.read().store as Model).entities[0]?.components[0]?.fields[id]
  return { hub, input, field }
}

const recordOf = (hub: ReturnType<typeof open>['hub']): HubRecord => ({
  start: hub.recordStart(),
  inputs: hub.record(),
})

describe('the scripts follow the record', () => {
  it('gives the same parts in a replay', async () => {
    const id = componentId(1)
    const first = open(subsystems(id, counting))
    await first.input.submit({ type: 'update/start' })
    for (let i = 0; i < 5; i++) {
      await first.input.submit(timeInputs.advance(50))
    }
    const second = open(subsystems(id, counting), recordOf(first.hub))
    expect(second.hub.read().store).toEqual(first.hub.read().store)
    expect(second.hub.read()[UPDATE_ID]).toEqual(first.hub.read()[UPDATE_ID])
    expect(second.field(COUNT)).toBe(105)
  })

  it('gives the count after a rewind', async () => {
    const first = open(
      subsystems(componentId(1), { 'time/advance': (props) => ({ count: (props.count as number) + 1 }) }),
    )
    await first.input.submit({ type: 'update/start' })
    for (let i = 0; i < 5; i++) {
      await first.input.submit(timeInputs.advance(50))
    }
    expect(first.field(COUNT)).toBe(5)
    await first.input.submit(hubInputs.rewind(3))
    expect(first.field(COUNT)).toBe(2)
  })

  describe('random values', () => {
    // seq 1 is update/start, so the ticks have the sequence numbers 2 to 6.
    const colorsOf = (id: string) => [2, 3, 4, 5, 6].map((seq) => COLORS[Math.floor(createRandom(seq, id)() * 4)])
    const id = Array.from({ length: 200 }, (_, n) => componentId(n + 1)).find((candidate) => {
      const colors = colorsOf(candidate)
      return new Set(colors).size > 1 && colors[1] !== colors[4]
    }) as string

    const play = async () => {
      const first = open(subsystems(id, randomColor))
      await first.input.submit({ type: 'update/start' })
      const noted: unknown[] = []
      for (let i = 0; i < 5; i++) {
        await first.input.submit(timeInputs.advance(50))
        noted.push(first.field(COLOR))
      }
      return { first, noted }
    }

    it('has a component whose colors differ', () => {
      const colors = colorsOf(id)
      expect(new Set(colors).size).toBeGreaterThan(1)
      expect(colors[1]).not.toBe(colors[4])
    })

    it('gives the color of the fifth tick in a replay, and each noted color after a rewind of the replay', async () => {
      const { first, noted } = await play()
      expect(noted).toEqual(colorsOf(id))
      expect(new Set(noted).size).toBeGreaterThan(1)
      const replay = open(subsystems(id, randomColor), recordOf(first.hub))
      expect(replay.field(COLOR)).toBe(noted[4])
      for (const [index, color] of noted.entries()) {
        await replay.input.submit(hubInputs.rewind(index + 2))
        expect(replay.field(COLOR)).toBe(color)
      }
    })

    it('gives the noted color after a rewind of the first hub, and it differs from the color of the fifth tick', async () => {
      const { first, noted } = await play()
      await first.input.submit(hubInputs.rewind(3))
      expect(first.field(COLOR)).toBe(noted[1])
      expect(first.field(COLOR)).not.toBe(noted[4])
    })
  })

  it('gives the count 103 in a replay when the start handler sets 100', async () => {
    const id = componentId(1)
    const first = open(subsystems(id, counting))
    await first.input.submit({ type: 'update/start' })
    for (let i = 0; i < 3; i++) {
      await first.input.submit(timeInputs.advance(50))
    }
    const replay = open(subsystems(id, counting), recordOf(first.hub))
    expect(replay.field(COUNT)).toBe(103)
  })

  it('gives the count of the model and begun false after a rewind to the position before the start', async () => {
    const first = open(subsystems(componentId(1), counting))
    await first.input.submit({ type: 'update/start' })
    for (let i = 0; i < 3; i++) {
      await first.input.submit(timeInputs.advance(50))
    }
    expect(first.field(COUNT)).toBe(103)
    await first.input.submit(hubInputs.rewind(0))
    expect(first.field(COUNT)).toBe(0)
    expect((first.hub.read()[UPDATE_ID] as UpdatePart).begun).toBe(false)
  })
})

describe('attachScripts', () => {
  it('sends update/start from the source scripts as the first input', () => {
    const { hub, field } = open(subsystems(componentId(1), counting))
    const port = attachScripts(hub)
    expect(hub.record()[0]).toMatchObject({ seq: 1, source: 'scripts', type: 'update/start' })
    expect(hub.record()).toHaveLength(1)
    expect(field(COUNT)).toBe(100)
    port.close()
  })

  it('refuses a hub that is not running', () => {
    const hub = createHub({ subsystems: subsystems(componentId(1), counting) })
    expect(() => attachScripts(hub)).toThrow(/running/)
  })

  it('refuses a hub with no update subsystem', () => {
    const { hub } = open([createTime()])
    expect(() => attachScripts(hub)).toThrow(/update/)
  })
})
