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
import { startProductConstruct } from './product-construct.js'
import type { ProductConstruct, ProductConstructOptions } from './product-construct.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

let model: Model

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

/** A timer that the test calls, and a source of real time that the test sets. */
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

  it('holds the parts time, update, and store, in this order', async () => {
    const { construct } = await start({ scripts: [script({})] })
    expect(Object.keys(construct.hub.read())).toEqual(['time', 'update', 'store'])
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
})
