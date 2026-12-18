// @vitest-environment node
/// <reference types="node" />
import { createHash } from 'node:crypto'
import { storeInputs, type Id, type ImageItem, type Model } from '@thrashplay/wishem-core'
import {
  FAKE_PNG,
  FAKE_PNGS,
  startFakeImageService,
  type FakeImageService,
} from '@thrashplay/wishem-fake-image-service'
import {
  SEND_INPUT,
  stage,
  taskOptions,
  type EntityInfo,
  type LoadedScript,
  type PropValue,
} from '@thrashplay/wishem-scripts'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { png } from '@thrashplay/wishem-scripts/png'
import { runTask } from '@thrashplay/wishem-update'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { generatePrice } from '../stages/generate-price.js'
import { builtInDefinitions } from './definitions.js'
import {
  GENERATE_FIELDS,
  GENERATE_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
  SERVICES_FIELDS,
  SERVICES_TYPE,
} from './ids.js'
import { readStageFiles, stagesFolder } from './node.js'
import { stageTypesOf } from './stage-types.js'
import {
  createTestHub,
  fieldOf,
  FLIP_TYPE,
  made as current,
  pipelineComponent,
  shipIds,
  stageComponent,
  stageTypes,
  type Execute,
  type TestHubOptions,
} from './test/hub.js'

type Props = Record<string, PropValue>

const KEY = 'test-key'
const NO_PICTURE = 'The answer of the service holds no picture.'
const SIZE_PROBLEM =
  'The size is not valid: each side is from 32 to 400 and a multiple of 4, and the area is at most 65,536 pixels.'
const COUNT_PROBLEM = 'The number of pictures is not an integer from 1 to 8.'
const STOPPED = 'The task was stopped.'

const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`
const base64Of = (data: Uint8Array) => Buffer.from(data).toString('base64')

/**
 * A PNG of one color. Each `seed` gives different bytes.
 */
const colored = (seed: number, width = 8, height = 8) =>
  png.encode({
    width,
    height,
    data: new Uint8Array(Array.from({ length: width * height }, () => [seed, 0, 0, 255]).flat()),
  })

const answer = (pictures: readonly Uint8Array[], usd: number | null = 0.08) => ({
  ...(usd === null ? {} : { usage: { type: 'usd', usd } }),
  images: pictures.map((data) => ({ type: 'base64', base64: base64Of(data), format: 'png' })),
})

/**
 * A byte storage in memory.
 */
const storage = () => {
  const held = new Map<string, Uint8Array>()
  const hold = (data: Uint8Array): string => {
    held.set(hashOf(data), data)
    return hashOf(data)
  }
  return {
    held,
    hold,
    bytes: {
      put: (data: Uint8Array) => Promise.resolve(hold(data)),
      get: (hash: string) => Promise.resolve(held.get(hash)),
    },
  }
}

let scripts: readonly LoadedScript[]
const scriptNamed = (name: string) => scripts.find((script) => script.name === name) as LoadedScript

beforeAll(async () => {
  scripts = await loadScripts(stagesFolder)
})

const services: FakeImageService[] = []

const startService = async (options: Partial<Parameters<typeof startFakeImageService>[0]> = {}) => {
  const service = await startFakeImageService({ key: KEY, images: 'sequence', ...options })
  services.push(service)
  return service
}

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await Promise.all(services.splice(0).map((service) => service.close()))
})

// Each limit of a wait is below the limit of the test, and far above the expected time of some milliseconds.
const WAIT_MS = 5000

/**
 * Rejects when `promise` does not settle in `WAIT_MS`.
 */
const within = async <T>(promise: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = realTimeout(() => {
          reject(new Error(`no result in ${WAIT_MS} ms`))
        }, WAIT_MS)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

const realTimeout = globalThis.setTimeout

const requestsOf = (service: FakeImageService) =>
  service.requests().map(({ method, path, body }) => ({ method, path, body: body as Record<string, unknown> }))

const pathsOf = (service: FakeImageService) => service.requests().map(({ path }) => path)

interface Options {
  values?: Props
  store?: ReturnType<typeof storage>
  signal?: AbortSignal
  progress?: (message: string) => void
  fetch?: typeof fetch
  /**
   * The entities of the workbench model that `entitiesWith` gives.
   */
  entities?: readonly EntityInfo[]
}

/**
 * Calls the handler `run` of the script `Generate` with a fake task context, whose `fetch` reaches the service.
 */
const run = async (service: FakeImageService, settings: Props = {}, options: Options = {}) => {
  const script = scriptNamed('Generate')
  const store = options.store ?? storage()
  const signal = options.signal ?? new AbortController().signal
  const progress: string[] = []
  const send = options.fetch ?? fetch
  const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  const result = await handler(
    { name: 'Generate', prompt: 'a red ship', service: `${service.url}/v2`, ...settings },
    {
      sidecar: { props: Object.keys(script.props), stage: script.stage, code: script.code },
      event: { type: 'run', values: options.values ?? {} },
      self: { component: 'c_1', entity: 'e_1', componentType: script.componentType },
      bytes: store.bytes,
      secrets: { pixellab: KEY },
      signal,
      progress: (message: string) => {
        progress.push(message)
        options.progress?.(message)
      },
      fetch: (input: string, init?: RequestInit) => send(input, { ...init, signal }),
      ref: () => undefined,
      entitiesWith: (type: string) =>
        (options.entities ?? []).filter(({ components }) =>
          components.some(({ componentType }) => componentType === type),
        ),
    },
  )
  const items = (name: string) => (result[name] ?? []) as readonly ImageItem[]
  return { result, progress, store, output: items('output'), runs: items('runs') }
}

const notesOf = (items: readonly ImageItem[]) => items.map(({ notes }) => notes)

describe('the stage type Generate comes with Wishem', () => {
  it('has the fixed ID, the settings, the action, the reference setting, and the secret', () => {
    const script = scriptNamed('Generate')
    const definition = builtInDefinitions.find(({ id }) => id === GENERATE_TYPE)

    expect(GENERATE_TYPE).toBe(script.componentType)
    expect(script.props).toEqual({ ...GENERATE_FIELDS })
    expect(script.props).toEqual(Object.fromEntries((definition?.fields ?? []).map(({ label, id }) => [label, id])))
    expect(definition?.fields.slice(9).map(({ label, type }) => [label, type])).toEqual([
      ['prompt', 'string'],
      ['width', 'number'],
      ['height', 'number'],
      ['count', 'number'],
      ['references', 'image-list'],
      ['transparent', 'boolean'],
      ['service', 'string'],
    ])
    expect(script.stage).toEqual({ action: 'Generate', references: ['references'] })
    expect(script.secrets).toEqual(['pixellab'])
  })

  it('is a stage type that costs money, for a start that adds the missing definitions', async () => {
    const types = stageTypesOf(await readStageFiles(), builtInDefinitions, true)

    expect(types.find(({ label }) => label === 'Generate')).toMatchObject({
      componentType: GENERATE_TYPE,
      offered: true,
      cost: true,
    })
  })

  it('has a task with a time limit of 900 seconds and the option partial', () => {
    expect(taskOptions(scriptNamed('Generate').handlers.run)).toEqual({ timeLimit: 900, partial: true })
  })
})

describe('a run asks the service for the pictures', () => {
  it('sends one request to create-image-pixen for each of four pictures', async () => {
    const service = await startService()

    const { output, runs } = await run(service, { count: 4 })

    expect(requestsOf(service)).toEqual(
      Array.from({ length: 4 }, () => ({
        method: 'POST',
        path: '/v2/create-image-pixen',
        body: { description: 'a red ship', image_size: { width: 64, height: 64 }, no_background: true },
      })),
    )
    expect(output.map(({ image }) => image)).toEqual(FAKE_PNGS.slice(0, 4).map(hashOf))
    expect(notesOf(output).map(({ run, number }) => [run, number])).toEqual([
      [1, 1],
      [1, 2],
      [1, 3],
      [1, 4],
    ])
    expect(runs).toEqual(output)
  })

  it('sends one request with no count, and keeps the background when transparent is false', async () => {
    const service = await startService()

    await run(service, { transparent: false })

    expect(requestsOf(service).map(({ body }) => body.no_background)).toEqual([false])
  })

  it('takes each picture of an answer with more than one', async () => {
    const service = await startService()
    service.failNext(200, answer([colored(1), colored(2), colored(3)]))

    const { output } = await run(service, { count: 3 })

    expect(output.map(({ image }) => image)).toEqual([1, 2, 3].map((seed) => hashOf(colored(seed))))
    expect(service.requests()).toHaveLength(1)
  })

  it('keeps the pictures that are still missing from an answer with more pictures', async () => {
    const service = await startService({ job: 0, pictures: 16 })
    fastWaits()

    const { output, result } = await run(service, { count: 4 })

    expect(service.requests().filter(({ method }) => method === 'POST')).toHaveLength(1)
    expect(output).toHaveLength(4)
    expect(notesOf(output).map(({ run, number }) => [run, number])).toEqual([
      [1, 1],
      [1, 2],
      [1, 3],
      [1, 4],
    ])
    expect(notesOf(output).map(({ price }) => price)).toEqual([0.02, 0.02, 0.02, 0.02])
    expect(result.spent).toBe(0.08)
  })

  it('sends a reference with its picture, its size, and its name to generate-image-v2', async () => {
    const service = await startService()
    const store = storage()
    const reference = colored(9, 6, 4)
    const references = [{ image: store.hold(reference), notes: { name: 'hero' } }]

    await run(service, { references, count: 2 }, { store })

    expect(requestsOf(service)).toEqual(
      Array.from({ length: 2 }, () => ({
        method: 'POST',
        path: '/v2/generate-image-v2',
        body: {
          description: 'a red ship',
          image_size: { width: 64, height: 64 },
          no_background: true,
          reference_images: [
            {
              image: { type: 'base64', base64: base64Of(reference), format: 'png' },
              size: { width: 6, height: 4 },
              usage_description: 'hero',
            },
          ],
        },
      })),
    )
  })

  it.each([
    ['a data: URL', false],
    ['plain base64', true],
  ])('decodes a picture that is %s', async (_, plain) => {
    const service = await startService({ plain })

    const { output, store } = await run(service)

    expect(store.held.get(output[0].image)).toEqual(new Uint8Array(FAKE_PNG))
  })

  it('fails when an answer holds no picture', async () => {
    const service = await startService()
    service.failNext(200, {})

    await expect(run(service)).rejects.toThrow(NO_PICTURE)
  })
})

describe('the values of a run are checked before the first request', () => {
  it.each([0, 9, 1.5])('refuses the count %s', async (count) => {
    const service = await startService()

    await expect(run(service, { count })).rejects.toThrow(COUNT_PROBLEM)
    expect(service.requests()).toEqual([])
  })

  it.each([
    [30, 64],
    [64, 30],
    [28, 64],
    [404, 64],
    [64, 66],
    [400, 400],
  ])('refuses the size %s by %s', async (width, height) => {
    const service = await startService()

    await expect(run(service, { width, height })).rejects.toThrow(SIZE_PROBLEM)
    expect(service.requests()).toEqual([])
  })

  it.each([
    [32, 32],
    [400, 160],
    [256, 256],
  ])('takes the size %s by %s', async (width, height) => {
    const service = await startService()

    await run(service, { width, height })

    expect(requestsOf(service)[0].body.image_size).toEqual({ width, height })
  })

  it('refuses more than 4 references', async () => {
    const service = await startService()
    const references = Array.from({ length: 5 }, (_, at) => ({ image: `sha256-${at}`, notes: { name: `r${at}` } }))

    await expect(run(service, { references })).rejects.toThrow('A run takes at most 4 references.')
    expect(service.requests()).toEqual([])
  })

  it('fails for a reference picture that is not in the byte storage', async () => {
    const service = await startService()

    await expect(run(service, { references: [{ image: 'sha256-none', notes: { name: 'a' } }] })).rejects.toThrow(
      'The picture sha256-none is not in the byte storage.',
    )
    expect(service.requests()).toEqual([])
  })

  it.each([{ prompt: undefined }, { prompt: '' }, { prompt: '  ' }])('refuses an empty prompt %o', async (settings) => {
    const service = await startService()

    await expect(run(service, settings as Props)).rejects.toThrow('The prompt is empty.')
    expect(service.requests()).toEqual([])
  })

  it('asks for 64 by 64 pixels with an empty size, and the pipeline crops to its size', async () => {
    const service = await startService()
    service.failNext(200, answer([colored(3, 64, 64)]))
    const store = storage()

    const { output } = await run(service, {}, { store })
    const pipeline = scriptNamed('Pipeline').handlers.run as unknown as (
      props: Props,
      context: unknown,
    ) => Promise<Props>
    const result = await pipeline(
      { input: output, width: 32, height: 32 },
      {
        sidecar: { props: Object.keys(scriptNamed('Pipeline').props), stage: scriptNamed('Pipeline').stage },
        event: { type: 'run', values: {} },
        bytes: store.bytes,
        ref: () => ({}),
      },
    )

    expect(requestsOf(service)[0].body.image_size).toEqual({ width: 64, height: 64 })
    const [active] = result.output as readonly ImageItem[]
    expect(png.decode(store.held.get(active.image) as Uint8Array)).toMatchObject({ width: 32, height: 32 })
  })
})

/**
 * Runs each wait of 5 seconds at once, and keeps the delays. `first` runs before the first wait ends.
 */
const fastWaits = (first?: () => void) => {
  const delays: number[] = []
  const real = globalThis.setTimeout
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: () => void, ms?: number) => {
    if (ms !== 5000) {
      return real(callback, ms)
    }
    delays.push(ms)
    if (delays.length === 1) {
      first?.()
    }
    return real(callback, 0)
  }) as typeof setTimeout)
  return delays
}

describe('a background job', () => {
  it('reads the job each 5 seconds until it is completed', async () => {
    const service = await startService({ job: 2 })
    const delays = fastWaits()

    const { output, progress } = await run(service)

    expect(delays).toEqual([5000, 5000, 5000])
    expect(service.requests().map(({ method, path }) => [method, path])).toEqual([
      ['POST', '/v2/create-image-pixen'],
      ['GET', '/v2/background-jobs/fake-job-1'],
      ['GET', '/v2/background-jobs/fake-job-1'],
      ['GET', '/v2/background-jobs/fake-job-1'],
    ])
    expect(output.map(({ image }) => image)).toEqual([hashOf(FAKE_PNG)])
    expect(notesOf(output)[0].price).toBe(0.08)
    expect(progress).toEqual(Array.from({ length: 4 }, () => 'Picture 1 of 1, 0 s'))
  })

  it('takes the pictures of last_response.images of a job of a subscription, which has no price in dollars', async () => {
    const service = await startService({ job: 0 })
    const base64 = (png: Uint8Array) => Buffer.from(png).toString('base64')
    const completed = {
      status: 'completed',
      usage: { type: 'generations', generations: 10 },
      last_response: {
        images: [FAKE_PNGS[1], FAKE_PNGS[2]].map((picture) => ({
          type: 'base64',
          width: 32,
          height: 32,
          base64: base64(picture),
        })),
        billing_usage: { usd: 0, type: 'generations', generations: 10 },
      },
    }
    fastWaits(() => {
      service.failNext(200, completed)
    })

    const { output, result } = await run(service, { count: 2 })

    expect(output.map(({ image }) => image)).toEqual([hashOf(FAKE_PNGS[1]), hashOf(FAKE_PNGS[2])])
    expect(notesOf(output).map((notes) => notes.price)).toEqual([undefined, undefined])
    expect(result.spent).toBeUndefined()
  })

  const completedJob = (last: Record<string, unknown>) => ({
    status: 'completed',
    usage: { type: 'generations', generations: 1 },
    last_response: {
      images: [{ type: 'base64', width: 32, height: 32, base64: base64Of(FAKE_PNGS[1]) }],
      ...last,
    },
  })

  it('takes the price of a job of generations from last_response.usage_cost_usd', async () => {
    const service = await startService({ job: 0 })
    fastWaits(() => {
      service.failNext(200, completedJob({ usage_cost_usd: 0.05 }))
    })

    const { output, result } = await run(service, { spent: 1 })

    expect(notesOf(output)[0].price).toBe(0.05)
    expect(result.spent).toBeCloseTo(1.05, 10)
  })

  it('adds no price and no spent for a job with neither usage.usd nor usage_cost_usd', async () => {
    const service = await startService({ job: 0 })
    fastWaits(() => {
      service.failNext(200, completedJob({}))
    })

    const { output, result } = await run(service)

    expect(notesOf(output)[0]).not.toHaveProperty('price')
    expect(result).not.toHaveProperty('spent')
  })

  it('takes a failed job as a failed request', async () => {
    const service = await startService({ job: 0 })
    fastWaits(() => {
      service.failNext(200, { status: 'failed' })
    })

    await expect(run(service)).rejects.toThrow('The background job failed.')
  })

  it('gives the reason of a refused read of the job', async () => {
    const service = await startService({ job: 0 })
    fastWaits(() => {
      service.failNext(500, {})
    })

    await expect(run(service)).rejects.toThrow('The service answered 500.')
  })

  it('keeps the pictures when a stop comes during a wait', async () => {
    const service = await startService({ job: 0 })
    const controller = new AbortController()
    const real = globalThis.setTimeout
    let waits = 0
    // The second wait does not end: only the stop ends it.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: () => void, ms?: number) => {
      if (ms !== 5000) {
        return real(callback, ms)
      }
      waits += 1
      if (waits === 1) {
        return real(callback, 0)
      }
      real(() => {
        controller.abort()
      }, 0)
      return real(() => undefined, 0)
    }) as typeof setTimeout)

    const { output, result } = await within(run(service, { count: 2 }, { signal: controller.signal }))

    expect(output).toHaveLength(1)
    expect(result.problem).toBe(`1 of 2 pictures were made: ${STOPPED}`)
    expect(service.requests()).toHaveLength(3)
  })
})

describe('each picture holds what made it', () => {
  it('holds the prompt, the references, and the price', async () => {
    const service = await startService()
    const store = storage()
    const references = [
      { image: store.hold(colored(9)), notes: { name: 'hero' } },
      { image: store.hold(colored(8)), notes: { name: 'first try' } },
    ]

    const { output } = await run(service, { references }, { store })

    expect(notesOf(output)).toEqual([
      { prompt: 'a red ship', references: 'hero, first try', price: 0.08, run: 1, number: 1 },
    ])
  })

  it('holds no references note and no price note when there is none', async () => {
    const service = await startService()
    service.failNext(200, answer([colored(1)], null))

    const { output, result } = await run(service)

    expect(notesOf(output)).toEqual([{ prompt: 'a red ship', run: 1, number: 1 }])
    expect(result).not.toHaveProperty('spent')
  })
})

describe('a run records its price', () => {
  it('gives each picture its price, and adds the prices to spent', async () => {
    const service = await startService()

    const { output, result } = await run(service, { count: 2, spent: 1 })

    expect(notesOf(output).map(({ price }) => price)).toEqual([0.08, 0.08])
    expect(result.spent).toBeCloseTo(1.16, 10)
  })

  it('divides the price of an answer by its pictures', async () => {
    const service = await startService()
    service.failNext(200, answer([colored(1), colored(2)], 0.5))

    const { output, result } = await run(service, { count: 2 })

    expect(notesOf(output).map(({ price }) => price)).toEqual([0.25, 0.25])
    expect(result.spent).toBe(0.5)
  })

  it('gives no price for a usage of generations', async () => {
    const service = await startService()
    service.failNext(200, { ...answer([colored(1)], null), usage: { type: 'generations', generations: 1 } })

    const { output, result } = await run(service)

    expect(notesOf(output)[0]).not.toHaveProperty('price')
    expect(result).not.toHaveProperty('spent')
  })
})

/**
 * A stored picture as a picture of `runs` of the stage, with the label `Generate <run>.<number>`.
 */
const made = (store: ReturnType<typeof storage>, seed: number, number: number): ImageItem => ({
  image: store.hold(colored(seed)),
  notes: { prompt: 'old', run: 1, number },
})

describe('a refine makes new pictures from selected results', () => {
  const earlier = () => {
    const store = storage()
    const runs = [made(store, 1, 1), made(store, 2, 2)]
    return { store, settings: { runs, output: runs, run: 1 } }
  }

  it('sends the selected pictures and the instructions to edit-images-v2', async () => {
    const service = await startService()
    const { store, settings } = earlier()
    const values = { refine: 'Generate 1.2', instructions: 'longer wings' }

    const { output, runs } = await run(service, settings, { store, values })

    expect(requestsOf(service)).toEqual([
      {
        method: 'POST',
        path: '/v2/edit-images-v2',
        body: {
          method: 'edit_with_text',
          description: 'longer wings',
          image_size: { width: 64, height: 64 },
          no_background: true,
          edit_images: [
            { image: { type: 'base64', base64: base64Of(colored(2)), format: 'png' }, width: 8, height: 8 },
          ],
        },
      },
    ])
    expect(notesOf(output)).toEqual([{ prompt: 'longer wings', from: 'Generate 1.2', price: 0.08, run: 2, number: 1 }])
    expect(runs.map(({ image }) => image)).toEqual([...settings.runs.map(({ image }) => image), output[0].image])
  })

  it('takes two pictures, sends no reference, and needs no prompt', async () => {
    const service = await startService()
    const { store, settings } = earlier()
    const references = [{ image: store.hold(colored(9)), notes: { name: 'hero' } }]
    const values = { refine: 'Generate 1.1\nGenerate 1.2', instructions: 'blue' }

    const { output } = await run(service, { ...settings, prompt: '', references }, { store, values })

    const [{ body }] = requestsOf(service)
    expect(body.edit_images).toHaveLength(2)
    expect(body.method).toBe('edit_with_text')
    expect(body).not.toHaveProperty('reference_images')
    expect(body).not.toHaveProperty('reference_image')
    expect(notesOf(output)[0]).toMatchObject({ from: 'Generate 1.1, Generate 1.2' })
    expect(notesOf(output)[0]).not.toHaveProperty('references')
  })

  it('takes the labels of a stage name with a comma', async () => {
    const service = await startService()
    const { store, settings } = earlier()
    const values = { refine: 'Hero, v2 1.1\nHero, v2 1.2', instructions: 'blue' }

    const { output } = await run(service, { ...settings, name: 'Hero, v2' }, { store, values })

    expect(requestsOf(service)[0].body.edit_images).toHaveLength(2)
    expect(notesOf(output)[0]).toMatchObject({ from: 'Hero, v2 1.1, Hero, v2 1.2' })
  })

  it('refuses a label that names no result', async () => {
    const service = await startService()
    const { store, settings } = earlier()
    const values = { refine: 'Generate 1.2\nGenerate 7.1', instructions: 'longer wings' }

    await expect(run(service, settings, { store, values })).rejects.toThrow(
      'The picture Generate 7.1 is not a result of this stage.',
    )
    expect(service.requests()).toEqual([])
  })

  it.each([undefined, '', ' '])('refuses the instructions %o', async (instructions) => {
    const service = await startService()
    const { store, settings } = earlier()
    const values = { refine: 'Generate 1.2', ...(instructions === undefined ? {} : { instructions }) }

    await expect(run(service, settings, { store, values })).rejects.toThrow('The instructions are empty.')
    expect(service.requests()).toEqual([])
  })
})

describe('a run keeps the pictures that it has', () => {
  it('ends with two pictures and a problem when the third request fails', async () => {
    const service = await startService({ failAt: 3 })

    const { output, result } = await run(service, { count: 4 })

    expect(output).toHaveLength(2)
    expect(result.problem).toBe('2 of 4 pictures were made: The service answered 500.')
    expect(result.spent).toBeCloseTo(0.16, 10)
    expect(service.requests()).toHaveLength(3)
  })

  it('has no problem when it has all pictures', async () => {
    const service = await startService()

    const { result } = await run(service, { count: 2 })

    expect(result.problem).toBeUndefined()
  })

  /**
   * A held run of four pictures that lets `pictures` requests through, and stops while the next request waits.
   */
  const stopAfter = async (pictures: number, before?: () => void) => {
    const service = await startService({ hold: true })
    const controller = new AbortController()
    let arrived = service.nextRequest()
    const running = run(service, { count: 4 }, { signal: controller.signal })
    for (let at = 0; at < pictures; at += 1) {
      await within(arrived)
      arrived = service.nextRequest()
      service.release()
      service.hold()
    }
    await within(arrived)
    before?.()
    controller.abort()
    return within(running)
  }

  it('keeps two pictures after a stop', async () => {
    const { output, result } = await stopAfter(2)

    expect(output).toHaveLength(2)
    expect(result.problem).toBe(`2 of 4 pictures were made: ${STOPPED}`)
  })

  it('gives the text of the time limit for an abort at the end of 900 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })

    const { result } = await stopAfter(1, () => {
      vi.setSystemTime(Date.now() + 899_000)
    })

    expect(result.problem).toBe('1 of 4 pictures were made: The task did not end in 900 seconds.')
  })

  it('fails with the text of a stop when it has no picture', async () => {
    await expect(stopAfter(0)).rejects.toThrow(STOPPED)
  })

  it('sends no request after a stop between two requests', async () => {
    const service = await startService()
    const controller = new AbortController()
    let answers = 0
    const send: typeof fetch = async (input, init) => {
      const response = await fetch(input, init)
      const body = await response.text()
      answers += 1
      if (answers === 2) {
        controller.abort()
      }
      return new Response(body, { status: response.status })
    }

    const { output, progress, result } = await run(service, { count: 4 }, { signal: controller.signal, fetch: send })

    expect(output).toHaveLength(2)
    expect(progress).toHaveLength(2)
    expect(result.problem).toBe(`2 of 4 pictures were made: ${STOPPED}`)
    expect(service.requests()).toHaveLength(2)
  })

  it('gives the reason of a refused request', async () => {
    const service = await startService()
    service.failNext(422, { detail: [{ msg: 'description too long' }] })

    await expect(run(service)).rejects.toThrow('The service answered 422: [{"msg":"description too long"}]')
  })

  it('gives a text detail as it is', async () => {
    const service = await startService()
    service.failNext(402, { detail: 'Not enough credits' })

    await expect(run(service)).rejects.toThrow('The service answered 402: Not enough credits')
  })

  it('fails with no result when the first request fails', async () => {
    const service = await startService()
    service.failNext(401, {})

    await expect(run(service, { count: 4 })).rejects.toThrow(/^The service answered 401\.$/)
    expect(service.requests()).toHaveLength(1)
  })
})

describe('the progress of a run', () => {
  it('gives the number of the picture and the seconds since the start', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const service = await startService({ hold: true })
    const arrived = service.nextRequest()
    const running = run(service, { count: 4 })
    await within(arrived)
    vi.setSystemTime(Date.now() + 37_000)
    service.release()

    expect((await within(running)).progress.slice(0, 2)).toEqual(['Picture 1 of 4, 0 s', 'Picture 2 of 4, 37 s'])
  })
})

describe('the estimate of the price', () => {
  it.each([
    [{}, false, 0.00718],
    [{ count: 4 }, false, 4 * 0.00718],
    [{ width: 128, height: 128 }, false, 0.00793],
    [{ count: 4, references: [{}] }, false, 0.08],
    [{ width: 32, height: 32, count: 8, references: [{}] }, false, 0.08],
    [{ width: 128, height: 128, count: 8, references: [{}] }, false, 0.16],
    [{ width: 200, height: 200, count: 2, references: [{}] }, false, 0.16],
    [{ width: 40, height: 40, count: 3, references: [{}] }, false, 0.24],
    [{ width: 256, height: 256, references: [{}] }, false, 0.08],
    [{}, true, 0.08],
  ])('gives the price of %o, refine %s', (settings, refine, price) => {
    expect(generatePrice(settings, refine)).toBeCloseTo(price, 10)
  })

  it.each([
    [{ width: 32, height: 32 }, false],
    [{ width: 128, height: 64 }, false],
    [{ width: 400, height: 160, references: [{}] }, false],
    [{ width: 128, height: 128 }, true],
  ])('gives no price for %o, refine %s', (settings, refine) => {
    expect(generatePrice(settings, refine)).toBeUndefined()
  })
})

/**
 * A fake runner of the hub that calls the handler of a script.
 */
const executing = (
  script: LoadedScript,
  type: Id,
  store: ReturnType<typeof storage>,
  signal = new AbortController().signal,
): Execute => {
  const { code } = stageTypes.find((each) => each.componentType === type) as (typeof stageTypes)[number]
  const handler = script.handlers.run as unknown as (props: Props, context: unknown) => Promise<Props>
  return ({ component, props, values }) =>
    handler(props, {
      sidecar: {
        props: Object.keys(stageTypes.find((each) => each.componentType === type)?.props ?? {}),
        stage: stageTypes.find((each) => each.componentType === type)?.stage,
        code,
      },
      event: { type: 'run', values },
      self: { component, entity: shipIds.entity, componentType: type },
      bytes: store.bytes,
      secrets: { pixellab: KEY },
      signal,
      progress: () => undefined,
      fetch: (input: string, init?: RequestInit) => fetch(input, { ...init, signal }),
      ref: () => undefined,
      entitiesWith: () => [],
    })
}

const generateStage = (service: FakeImageService, values: Record<string, PropValue> = {}) =>
  stageComponent(GENERATE_TYPE, shipIds.first, {
    name: 'Generate',
    prompt: 'a red ship',
    service: `${service.url}/v2`,
    ...values,
  })

/**
 * A started hub with the reconciler. Only the source `test` is a person.
 */
const running = async (options: TestHubOptions) => {
  const test = createTestHub({ isPerson: (source) => source === 'test', ...options })
  test.hub.start()
  test.attach()
  await test.idle()
  return test
}

const runInput = (values?: Record<string, PropValue>) => ({
  type: SEND_INPUT,
  payload: { component: shipIds.first, name: 'run', ...(values === undefined ? {} : { values }) },
})

const generateShip = (stage: ReturnType<typeof stageComponent>) => ({
  stages: [stage, current(pipelineComponent({ stages: [shipIds.first] }))],
})

describe('the reconciler and the money gate with the stage Generate', () => {
  const setup = async () => {
    const service = await startService()
    const execute = { [GENERATE_TYPE]: executing(scriptNamed('Generate'), GENERATE_TYPE, storage()) }
    return { service, execute }
  }

  it('makes the stage out of date for a changed prompt, and starts no task', async () => {
    const { service, execute } = await setup()
    const test = await running({ ship: generateShip(current(generateStage(service))), execute })
    expect(test.view()?.stages[0]).toMatchObject({ outOfDate: false })

    const seq = await test.submit(
      storeInputs().setField({
        component: shipIds.first,
        field: fieldOf(GENERATE_TYPE, 'prompt'),
        value: 'a blue ship',
      }),
    )

    expect(test.view()?.stages[0]).toMatchObject({ outOfDate: true })
    expect(test.runs(seq - 1).map(({ component }) => component)).not.toContain(shipIds.first)
    expect(service.requests()).toEqual([])
  })

  it('refuses a run from the reconciler, and the service gets no request', async () => {
    const { service, execute } = await setup()
    const test = await running({ ship: generateShip(generateStage(service)), execute })

    const outcome = await test.submitAsReconciler(runInput())
    await within(test.settled())

    expect(outcome).toMatchObject({ ok: false })
    expect(service.requests()).toEqual([])
  })

  it('leaves the stage out of date after a restart during a run, and starts no task', async () => {
    const { service, execute } = await setup()
    service.hold()
    const test = await running({ ship: generateShip(generateStage(service)), execute })
    const arrived = service.nextRequest()
    const seq = await test.submit(runInput())
    await within(arrived)

    await test.submit({ type: 'tasks/interrupt', payload: { component: shipIds.first } })
    await test.restart()

    expect(test.view()?.stages[0]).toMatchObject({ outOfDate: true })
    expect(test.runs(seq)).toEqual([])
    expect(service.requests()).toHaveLength(1)
    service.release()
    await within(test.settled())
  })
})

describe('Generate more adds one batch', () => {
  it('collects the passing pictures of three rounds through a filter', async () => {
    const service = await startService()
    // The service has 8 different pictures, and this test needs 12.
    Array.from({ length: 12 }, (_, at) => answer([colored(at + 1)])).forEach((body) => {
      service.failNext(200, body)
    })
    const store = storage()
    const taken: number[] = []
    const filter: LoadedScript = {
      name: 'Filter',
      code: '',
      componentType: FLIP_TYPE,
      props: {},
      handlers: stage(({ input }) => {
        taken.push(input.length)
        return { pictures: input.slice(0, 1).map(({ image }) => ({ image })) }
      }) as unknown as LoadedScript['handlers'],
    }
    const test = await running({
      ship: {
        stages: [
          current(generateStage(service, { count: 4 })),
          current(stageComponent(FLIP_TYPE, shipIds.second, { name: 'Filter' })),
          current(pipelineComponent({ stages: [shipIds.first, shipIds.second] })),
        ],
      },
      execute: {
        [GENERATE_TYPE]: executing(scriptNamed('Generate'), GENERATE_TYPE, store),
        [FLIP_TYPE]: executing(filter, FLIP_TYPE, store),
      },
    })

    for (const values of [undefined, { add: true }, { add: true }]) {
      await test.submit(runInput(values))
      await within(test.settled())
    }

    const [generated, filtered] = test.view()?.stages ?? []
    expect(generated.output).toHaveLength(12)
    expect(generated.output.map(({ label }) => label).slice(4, 6)).toEqual(['Generate 2.1', 'Generate 2.2'])
    expect(filtered.output.map(({ image }) => image)).toEqual([1, 5, 9].map((seed) => hashOf(colored(seed))))
    expect(taken).toEqual([4, 4, 4])
    expect(service.requests()).toHaveLength(12)
  })
})

const entityOf = (id: string, type: string, props: Props, enabled = true, componentEnabled = true): EntityInfo => ({
  id: `e_${id}`,
  enabled,
  components: [{ id: `c_${id}`, entity: `e_${id}`, componentType: type, enabled: componentEnabled, props }],
})

const servicesOf = (image: string | undefined, id = 's1', enabled = true, componentEnabled = true) =>
  entityOf(id, SERVICES_TYPE, { image }, enabled, componentEnabled)

const pipelineOf = (id: string, stages: readonly string[], target?: string) =>
  entityOf(id, PIPELINE_TYPE, { stages, target })

/**
 * A `fetch` that keeps the URL and the headers of each call.
 */
const recording = () => {
  const calls: { url: string; method: string; headers: Record<string, string> }[] = []
  const send = (input: string, init?: RequestInit) => {
    calls.push({ url: input, method: init?.method ?? 'GET', headers: { ...(init?.headers as Record<string, string>) } })
    return fetch(input, init)
  }
  return { calls, send: send as typeof fetch }
}

describe('the service bases of a project', () => {
  it('has the type Services with the field image and a script with no handler', () => {
    const script = scriptNamed('Services')
    const definition = builtInDefinitions.find(({ id }) => id === SERVICES_TYPE)

    expect(script.componentType).toBe(SERVICES_TYPE)
    expect(script.handlers).toEqual({})
    expect(script.stage).toBeUndefined()
    expect(script.props).toEqual({ image: SERVICES_FIELDS.image })
    expect(definition?.label).toBe('Services')
    expect(definition?.fields).toEqual([{ id: SERVICES_FIELDS.image, label: 'image', type: 'string' }])
  })

  it('is no stage type', async () => {
    const types = stageTypesOf(await readStageFiles(), builtInDefinitions, true)

    expect(types.find(({ label }) => label === 'Services')?.offered).not.toBe(true)
  })

  it('sends the requests to image of the Services component when the stage has no service', async () => {
    const service = await startService()

    await run(service, { service: undefined }, { entities: [servicesOf(`${service.url}/v2`)] })

    expect(pathsOf(service)).toEqual(['/v2/create-image-pixen'])
  })

  it('lets a setting win over a Services component', async () => {
    const service = await startService()
    const other = await startService()

    await run(service, {}, { entities: [servicesOf(`${other.url}/v2`)] })

    expect(pathsOf(service)).toEqual(['/v2/create-image-pixen'])
    expect(other.requests()).toEqual([])
  })

  it('takes the first enabled Services component in the order of the entities', async () => {
    const first = await startService()
    const second = await startService()
    const third = await startService()
    const entities = [
      servicesOf(`${first.url}/v2`, 's1', false),
      servicesOf(`${first.url}/v2`, 's2', true, false),
      servicesOf(`${second.url}/v2`, 's3'),
      servicesOf(`${third.url}/v2`, 's4'),
    ]

    await run(first, { service: undefined }, { entities })

    expect(first.requests()).toEqual([])
    expect(pathsOf(second)).toEqual(['/v2/create-image-pixen'])
    expect(third.requests()).toEqual([])
  })

  it('uses the PixelLab API with no setting and no Services image', async () => {
    const service = await startService()
    const sent: string[] = []
    const refuse = ((input: string) => {
      sent.push(input)
      return Promise.reject(new Error('stop'))
    }) as unknown as typeof fetch

    await expect(
      run(service, { service: undefined }, { entities: [servicesOf(undefined)], fetch: refuse }),
    ).rejects.toThrow('stop')

    expect(sent).toEqual(['https://api.pixellab.ai/v2/create-image-pixen'])
  })
})

describe('the target of the request', () => {
  const TARGET = 'c_hero'

  it('sends the target of the pipeline whose stages hold the stage with each request that starts a job', async () => {
    const service = await startService()
    const { calls, send } = recording()
    const entities = [pipelineOf('p0', ['c_other'], 'c_wrong'), pipelineOf('p1', ['c_2', 'c_1'], TARGET)]

    await run(service, { count: 2 }, { entities, fetch: send })

    expect(calls.map(({ method, headers }) => [method, headers['x-wishem-target']])).toEqual([
      ['POST', TARGET],
      ['POST', TARGET],
    ])
  })

  it('sends no header for a stage in no pipeline', async () => {
    const service = await startService()
    const { calls, send } = recording()

    await run(service, {}, { entities: [pipelineOf('p0', ['c_other'], TARGET)], fetch: send })

    expect(calls).toHaveLength(1)
    expect(Object.keys(calls[0].headers)).not.toContain('x-wishem-target')
  })

  it('sends no header for a pipeline with no target', async () => {
    const service = await startService()
    const { calls, send } = recording()

    await run(service, {}, { entities: [pipelineOf('p0', ['c_1'])], fetch: send })

    expect(Object.keys(calls[0].headers)).not.toContain('x-wishem-target')
  })

  it('sends the header with the request that starts a background job only', async () => {
    const service = await startService({ job: 1 })
    fastWaits()
    const { calls, send } = recording()

    await run(service, {}, { entities: [pipelineOf('p0', ['c_1'], TARGET)], fetch: send })

    const posts = calls.filter(({ method }) => method === 'POST')
    expect(posts.map(({ headers }) => headers['x-wishem-target'])).toEqual([TARGET])
    expect(calls.filter(({ method }) => method === 'GET').length).toBeGreaterThan(0)
    expect(calls.filter(({ method }) => method === 'GET').every(({ headers }) => !('x-wishem-target' in headers))).toBe(
      true,
    )
  })
})

describe('Generate in a task of the real loaded set', () => {
  const STAGE = 'c_11111111-1111-4111-8111-111111111111'
  const PIPE = 'c_22222222-2222-4222-8222-222222222222'
  const SVC = 'c_33333333-3333-4333-8333-333333333333'
  const TARGET = 'c_44444444-4444-4444-8444-444444444444'
  const field = (type: Id, name: string) =>
    builtInDefinitions.find(({ id }) => id === type)?.fields.find(({ label }) => label === name)?.id as string

  it('reads image of Services and stages and target of Pipeline', async () => {
    const service = await startService()
    const { calls, send } = recording()
    const store = storage()
    const model: Model = {
      assets: [],
      definitions: [...builtInDefinitions],
      entities: [
        {
          id: 'e_11111111-1111-4111-8111-111111111111',
          enabled: true,
          components: [
            {
              id: SVC,
              type: SERVICES_TYPE,
              enabled: true,
              fields: { [SERVICES_FIELDS.image]: `${service.url}/v2` },
            },
            {
              id: PIPE,
              type: PIPELINE_TYPE,
              enabled: true,
              fields: { [PIPELINE_FIELDS.stages]: [STAGE], [PIPELINE_FIELDS.target]: TARGET },
            },
            {
              id: STAGE,
              type: GENERATE_TYPE,
              enabled: true,
              fields: { [field(GENERATE_TYPE, 'prompt')]: 'a red ship' },
            },
          ],
        },
      ],
    }
    const script = scriptNamed('Generate')
    const outcome = await runTask(
      script,
      {
        component: STAGE,
        mark: {
          entity: 'e_11111111-1111-4111-8111-111111111111',
          script: 'Generate',
          event: { type: 'run', values: {} },
          props: { name: 'Generate', prompt: 'a red ship' },
          version: 1,
          digest: 'd1',
          timeLimit: 900,
          seq: 1,
          path: [STAGE],
          pending: [],
          cycle: null,
          status: 'working',
          error: null,
          progress: null,
          made: null,
          outOfDate: false,
        },
        state: { store: model, product: { assets: [], definitions: [], entities: [] } },
      },
      {
        bytes: store.bytes,
        fetch: send as never,
        signal: new AbortController().signal,
        progress: () => undefined,
        secrets: { pixellab: KEY },
      },
      { propMapOf: (type) => scripts.find(({ componentType }) => componentType === type)?.props },
    )

    expect(outcome).not.toHaveProperty('error')
    expect(pathsOf(service)).toEqual(['/v2/create-image-pixen'])
    expect(calls.map(({ headers }) => headers['x-wishem-target'])).toEqual([TARGET])
  })
})
