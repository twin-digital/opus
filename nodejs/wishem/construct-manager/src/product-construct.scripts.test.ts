import { TIME_ID, timeInputs } from '@thrashplay/wishem-clock'
import type { ClockTimer, TimePart } from '@thrashplay/wishem-clock'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { storeInputs } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import type { UpdatePart } from '@thrashplay/wishem-update'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { startProductConstruct, waitLine } from './product-construct.js'
import type { ProductConstruct, ProductConstructOptions } from './product-construct.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

/**
 * A timer that the test calls, and a source of real time that the test sets.
 */
const makeClock = () => {
  let callback: (() => void) | undefined
  let time = 0
  const timer: ClockTimer = {
    start: (next) => {
      callback = next
      return () => undefined
    },
  }
  return {
    timer,
    now: () => time,
    fire: (ms: number) => {
      time += ms
      callback?.()
    },
  }
}

const script = (handlers: LoadedScript['handlers']): LoadedScript => ({
  name: 'Counter',
  code: '',
  componentType: COUNTER_TYPE,
  props: { count: COUNT_FIELD },
  handlers,
})

const countOf = (construct: ProductConstruct): FieldValue | undefined =>
  (construct.hub.read().store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

const updateOf = (construct: ProductConstruct) => construct.hub.read().update as UpdatePart
const timeOf = (construct: ProductConstruct) => construct.hub.read()[TIME_ID] as TimePart
const typesOf = (construct: ProductConstruct) => construct.hub.record().map((input) => input.type)

describe('a product construct with scripts and a byte index', () => {
  const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
  const RING = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
  const IMAGE = 'ct_11111111-1111-4111-8111-111111111111'
  const READER = 'ct_22222222-2222-4222-8222-222222222222'
  const PICTURE = 'fld_11111111-1111-4111-8111-111111111111'
  const WIDTH = 'fld_22222222-2222-4222-8222-222222222222'
  const E1 = 'e_11111111-1111-4111-8111-111111111111'
  const C_IMAGE = 'c_11111111-1111-4111-8111-111111111111'
  const C_READER = 'c_22222222-2222-4222-8222-222222222222'

  const imageModel: Model = {
    assets: [],
    definitions: [
      { id: IMAGE, label: 'Image', fields: [{ id: PICTURE, label: 'picture', type: 'bytes', accept: ['image/*'] }] },
      { id: READER, label: 'Reader', fields: [{ id: WIDTH, label: 'width', type: 'number' }] },
    ],
    entities: [
      {
        id: E1,
        enabled: true,
        components: [
          { id: C_IMAGE, type: IMAGE, enabled: true, fields: { [PICTURE]: H1 } },
          { id: C_READER, type: READER, enabled: true, fields: {} },
        ],
      },
    ],
  }

  const reader: LoadedScript = {
    name: 'Reader',
    code: '',
    componentType: READER,
    props: { width: WIDTH },
    handlers: {
      start: (_props, context) => {
        const image = context.components(context.self.entity, IMAGE)[0]?.props?.picture
        return { width: typeof image === 'string' ? context.bytes(image)?.width : undefined }
      },
    },
  }

  const imageScript: LoadedScript = {
    name: 'Image',
    code: '',
    componentType: IMAGE,
    props: { picture: PICTURE },
    handlers: {},
  }

  const widthOf = (construct: ProductConstruct) =>
    (construct.hub.read().store as Model).entities[0]?.components.find((component) => component.id === C_READER)
      ?.fields[WIDTH]

  const started: ProductConstruct[] = []

  afterEach(async () => {
    for (const construct of started.splice(0)) {
      await construct.close()
    }
  })

  const begin = async (bytes: Record<string, typeof RING> | undefined) => {
    const clock = makeClock()
    const construct = await startProductConstruct({
      id: 'play',
      model: imageModel,
      running: false,
      scripts: [reader, imageScript],
      timer: clock.timer,
      now: clock.now,
      ...(bytes === undefined ? {} : { bytes }),
    })
    started.push(construct)
    return construct
  }

  it('gives the size of an image to a handler of start with context.bytes', async () => {
    const construct = await begin({ [H1]: RING })
    await vi.waitFor(() => {
      expect(updateOf(construct).begun).toBe(true)
    })
    expect(widthOf(construct)).toBe(2)
  })

  it('gives no value to context.bytes with no bytes option', async () => {
    const construct = await begin(undefined)
    await vi.waitFor(() => {
      expect(updateOf(construct).begun).toBe(true)
    })
    expect(widthOf(construct)).toBeUndefined()
  })
})

describe('a product construct with scripts', () => {
  const constructs: ProductConstruct[] = []

  const start = async (options: Partial<ProductConstructOptions>) => {
    const clock = makeClock()
    const construct = await startProductConstruct({
      id: 'play',
      model,
      running: true,
      timer: clock.timer,
      now: clock.now,
      ...options,
    })
    constructs.push(construct)
    return { construct, clock }
  }

  afterEach(async () => {
    for (const construct of constructs.splice(0)) {
      await construct.close()
    }
  })

  it('applies update/start as the first input, before the first tick', async () => {
    const { construct, clock } = await start({
      scripts: [script({ 'time/advance': ({ count }) => ({ count: Number(count) + 1 }) })],
    })
    clock.fire(50)
    await vi.waitFor(() => {
      expect(typesOf(construct)).toEqual(['update/start', 'time/advance'])
    })
    expect(updateOf(construct).begun).toBe(true)
    expect(countOf(construct)).toBe(1)
  })

  it('holds the parts time, update, store, and tasks, in this order', async () => {
    const { construct } = await start({ scripts: [script({})] })
    expect(Object.keys(construct.hub.read())).toEqual(['time', 'update', 'store', 'tasks'])
    expect(construct.hub.read().store).toEqual({ ...model, assets: [] })
  })

  it('records store/set-field before update/start for an input that the test sends during the hold', async () => {
    const seen: unknown[] = []
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { construct } = await start({
      scripts: [
        script({
          start: ({ count }) => {
            seen.push(count)
            return undefined
          },
        }),
      ],
      holdScriptsStart: gate,
    })
    const port = construct.hub.attach({ id: 'probe', kind: 'input' })
    const component = (model.entities.find((entity) => entity.id === SAMPLE_ENTITY)?.components ?? []).find(
      (item) => item.type === COUNTER_TYPE,
    )
    const result = await port.submit(
      storeInputs('store').setField({ component: component?.id ?? '', field: COUNT_FIELD, value: 41 }),
    )
    expect(result.ok).toBe(true)
    expect(typesOf(construct)).toEqual(['store/set-field'])
    expect(seen).toEqual([])
    release()
    await vi.waitFor(() => {
      expect(typesOf(construct)).toEqual(['store/set-field', 'update/start'])
    })
    expect(seen).toEqual([41])
  })

  it('gives each fault one line, and then pauses the time', async () => {
    const lines: string[] = []
    const { construct, clock } = await start({
      scripts: [
        script({
          'time/advance': () => {
            throw new Error('boom')
          },
        }),
      ],
      onFaultLine: (line) => lines.push(line),
    })
    clock.fire(50)
    await vi.waitFor(() => {
      expect(timeOf(construct).running).toBe(false)
    })
    expect(updateOf(construct).fault).toMatchObject({ script: 'Counter', event: 'time/advance', message: 'boom' })
    clock.fire(50)
    clock.fire(50)
    expect(lines).toEqual(['the script Counter failed at the event time/advance: boom'])

    const port = construct.hub.attach({ id: 'probe', kind: 'input' })
    await port.submit(timeInputs.setRunning(true))
    clock.fire(50)
    await vi.waitFor(() => {
      expect(lines).toHaveLength(2)
    })
    expect(lines[1]).toBe('the script Counter failed at the event time/advance: boom')
  })

  const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
  const SPEED = 'fld_33333333-3333-4333-8333-333333333333'

  const waiting = (props: LoadedScript['props']): LoadedScript => ({
    ...script({ 'time/advance': ({ count }) => ({ count: Number(count) + 1 }) }),
    props: { count: COUNT_FIELD, ...props },
  })

  it.each([
    [{ phase: PHASE }, `the field ${PHASE} of the prop "phase"`],
    [{ phase: PHASE, speed: SPEED }, `the field ${PHASE} of the prop "phase", the field ${SPEED} of the prop "speed"`],
  ])('gives a wait one line and no fault line, for the missing fields %o', async (props, clauses) => {
    const lines: string[] = []
    const { construct, clock } = await start({ scripts: [waiting(props)], onFaultLine: (line) => lines.push(line) })
    clock.fire(50)
    clock.fire(50)
    clock.fire(50)
    await vi.waitFor(() => {
      expect(typesOf(construct)).toEqual(['update/start', 'time/advance', 'time/advance', 'time/advance'])
    })
    expect(lines).toEqual([`the script Counter waits for ${clauses}`])
    expect(updateOf(construct).fault).toBeNull()
    expect(timeOf(construct).running).toBe(true)
  })
})

describe('waitLine', () => {
  it('names the script, and each missing field with its prop in the order of missing', () => {
    expect(
      waitLine({
        script: 'Color',
        componentType: COUNTER_TYPE,
        missing: [
          { prop: 'speed', field: 'fld_b' },
          { prop: 'phase', field: 'fld_a' },
        ],
      }),
    ).toBe('the script Color waits for the field fld_b of the prop "speed", the field fld_a of the prop "phase"')
  })
})
