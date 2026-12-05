// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs, type Hub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { parseStoredWish, wishCodeMark } from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { generateScriptTypes } from '@thrashplay/wishem-scripts/script-types'
import { createUpdate } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import color from '../model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json' with { type: 'json' }
import counter from '../model/definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json' with { type: 'json' }
import state from '../model/state.json' with { type: 'json' }
import { COLORS } from './colors.js'
import { COLOR_COMPONENT, COLOR_FIELD, COLOR_TYPE, COUNTER_TYPE, COUNT_FIELD, SAMPLE_ENTITY } from './ids.js'

const folder = resolve(import.meta.dirname, '..', 'scripts')
const scripts = await loadScripts(folder)
const stateEntities = state.entities as unknown as Model['entities']
const baseModel = { definitions: [color, counter], entities: stateEntities } as Model

const subsystems = (model: Model = baseModel): ModelSubsystem[] => [
  createTime(),
  ...createUpdate({ store: createStore({ model }), scripts }),
]

const open = (model?: Model, record?: HubRecord): Hub => {
  const hub = createHub({ subsystems: subsystems(model), ...(record ? { record } : {}) })
  hub.start()
  return hub
}

const startHub = async (model?: Model): Promise<Hub> => {
  const hub = open(model)
  const input = hub.attach({ id: 'input', kind: 'input' })
  await input.submit({ type: 'update/start' })
  input.close()
  return hub
}

const tick = async (hub: Hub, times: number): Promise<void> => {
  const controls = hub.attach({ id: 'ticker', kind: 'input' })
  for (let i = 0; i < times; i++) {
    await controls.submit(timeInputs.advance(100))
  }
  controls.close()
}

const fieldsOf = (hub: Hub, type: string) =>
  (hub.read().store as Model).entities
    .find((e) => e.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === type)?.fields
const colorOf = (hub: Hub) => fieldsOf(hub, COLOR_TYPE)?.[COLOR_FIELD]
const countOf = (hub: Hub) => fieldsOf(hub, COUNTER_TYPE)?.[COUNT_FIELD]

const withCount = (value: number): Model => ({
  ...baseModel,
  entities: stateEntities.map((entity) => ({
    ...entity,
    components: entity.components.map((component) =>
      component.type === COUNTER_TYPE ?
        { ...component, fields: { ...component.fields, [COUNT_FIELD]: value } }
      : component,
    ),
  })),
})

describe('The sample product has scripts', () => {
  it('The sidecars', async () => {
    const read = async (name: string) => JSON.parse(await readFile(resolve(folder, name), 'utf8')) as unknown
    expect(await read('Color.script.json')).toEqual({
      componentType: 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512',
      props: { color: 'fld_694d6cb2-97e8-444e-961e-aa76744837fb' },
      wish: { text: 'Change the color at each tick: blue, red, green, then yellow.', by: 'designer' },
      wishCode: 'fnv1a64-72196dd74696f764',
    })
    expect(await read('Count.script.json')).toEqual({
      componentType: 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d',
      props: { count: 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705' },
    })
  })

  it('The wish code of Color is the mark of its stored wish and its code', async () => {
    const sidecar = JSON.parse(await readFile(resolve(folder, 'Color.script.json'), 'utf8')) as unknown
    const { wish, problem } = parseStoredWish('Color.script.json', sidecar)
    expect(problem).toBeUndefined()
    expect(wish?.by).toBe('designer')
    const code = await readFile(resolve(folder, 'Color.ts'), 'utf8')
    expect(wishCodeMark(wish?.text, code)).toBe((sidecar as { wishCode: string }).wishCode)
  })

  it('The loader gives Color and Count with a handler of time/advance', () => {
    expect(scripts.map((script) => script.name)).toEqual(['Color', 'Count'])
    for (const script of scripts) {
      expect(Object.keys(script.handlers)).toEqual(['time/advance'])
    }
  })

  it('The generated files are current', async () => {
    const result = await generateScriptTypes({
      definitions: [color, counter] as Model['definitions'],
      scripts: folder,
      command: 'pnpm --filter @thrashplay/wishem-workbench-app generate',
      check: true,
    })
    expect(result.errors).toEqual([])
    expect(result.files.map(({ file, status }) => ({ file, status }))).toEqual([
      { file: 'Color.script.gen.ts', status: 'current' },
      { file: 'Count.script.gen.ts', status: 'current' },
    ])
  })
})

describe('A tick adds 1 to each count', () => {
  it('Three ticks', async () => {
    const hub = await startHub()
    await tick(hub, 3)
    expect(countOf(hub)).toBe(3)
  })

  it('A count that a person set', async () => {
    const hub = await startHub(withCount(41))
    await tick(hub, 1)
    expect(countOf(hub)).toBe(42)
  })

  it('A count that is not an integer', async () => {
    const hub = await startHub(withCount(1.5))
    await tick(hub, 1)
    expect(countOf(hub)).toBe(2.5)
  })

  it('A count that is not a number', async () => {
    const model = {
      ...baseModel,
      definitions: [color, { ...counter, fields: [{ ...counter.fields[0], type: 'string' }] }],
      entities: stateEntities.map((entity) => ({
        ...entity,
        components: entity.components.map((component) =>
          component.type === COUNTER_TYPE ? { ...component, fields: { [COUNT_FIELD]: 'many' } } : component,
        ),
      })),
    } as Model
    const hub = await startHub(model)
    const ticks = (hub.read().time as { ticks: number }).ticks
    await tick(hub, 1)
    expect(countOf(hub)).toBe('many')
    expect((hub.read().time as { ticks: number }).ticks).toBe(ticks + 1)
  })

  it('A tick with no counter', async () => {
    const model = {
      ...baseModel,
      entities: stateEntities.map((entity) => ({
        ...entity,
        components: entity.components.filter(
          (component) => component.type !== COUNTER_TYPE && component.type !== COLOR_TYPE,
        ),
      })),
    }
    const hub = await startHub(model)
    const before = hub.read().store
    await tick(hub, 1)
    expect(hub.read().store).toBe(before)
  })

  it('An input of the store', async () => {
    const hub = await startHub()
    const controls = hub.attach({ id: 'controls', kind: 'input' })
    await controls.submit(storeInputs().setField({ component: COLOR_COMPONENT, field: COLOR_FIELD, value: '#15803d' }))
    expect(colorOf(hub)).toBe('#15803d')
  })
})

describe('The count follows the record', () => {
  it('A replay', async () => {
    const first = await startHub()
    await tick(first, 5)
    const second = open(undefined, { start: first.recordStart(), inputs: first.record() })
    expect(countOf(second)).toBe(5)
    expect(countOf(second)).toBe(countOf(first))
  })

  it('A rewind', async () => {
    const hub = await startHub()
    await tick(hub, 5)
    const controls = hub.attach({ id: 'rewinder', kind: 'input' })
    const result = await controls.submit(hubInputs.rewind(3))
    expect(result.ok).toBe(true)
    expect(countOf(hub)).toBe(2)
  })
})

describe('A tick sets each color', () => {
  it('Color gives the colors of COLORS in order', async () => {
    const hub = await startHub()
    expect(colorOf(hub)).toBe(COLORS[0])
    for (let ticks = 1; ticks <= 8; ticks++) {
      await tick(hub, 1)
      expect(colorOf(hub)).toBe(COLORS[ticks % COLORS.length])
    }
  })

  it('One tick', async () => {
    const hub = await startHub()
    await tick(hub, 1)
    expect(colorOf(hub)).toBe('#b91c1c')
  })

  it('Four ticks', async () => {
    const hub = await startHub()
    await tick(hub, 4)
    expect(colorOf(hub)).toBe('#1d4ed8')
  })

  it('A color that a person set', async () => {
    const hub = await startHub()
    await tick(hub, 1)
    const controls = hub.attach({ id: 'controls', kind: 'input' })
    await controls.submit(storeInputs().setField({ component: COLOR_COMPONENT, field: COLOR_FIELD, value: '#000000' }))
    expect(colorOf(hub)).toBe('#000000')
    await tick(hub, 1)
    expect(colorOf(hub)).toBe('#15803d')
  })

  it('A rewind', async () => {
    const hub = await startHub()
    await tick(hub, 3)
    const controls = hub.attach({ id: 'rewinder', kind: 'input' })
    const result = await controls.submit(hubInputs.rewind(2))
    expect(result.ok).toBe(true)
    expect(colorOf(hub)).toBe('#b91c1c')
    expect(countOf(hub)).toBe(1)
  })
})
