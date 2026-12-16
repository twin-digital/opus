import type { Model } from '@thrashplay/wishem-core'
import {
  task,
  type EachImage,
  type Handler,
  type ImageListItem,
  type ImageResult,
  type LoadedScript,
  type PropValue,
  type TaskContext,
  type TaskFetch,
  type TaskModel,
  type TaskResponse,
} from '@thrashplay/wishem-scripts'
import { describe, expect, it, vi } from 'vitest'
import { createImageCache, type ImageCache } from './each-image.js'
import type { TaskEntry } from './part.js'
import {
  NO_MODEL_SERVICE,
  SECRET_MISSING,
  TASK_ENDED,
  runTask,
  type RunTaskOptions,
  type TaskRequest,
  type TaskServices,
} from './run-task.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const SPRITE = 'ct_33333333-3333-4333-8333-333333333333'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const TARGET = 'fld_33333333-3333-4333-8333-333333333333'
const SPRITE_IMAGE = 'fld_55555555-5555-4555-8555-555555555555'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C_SPRITE = 'c_33333333-3333-4333-8333-333333333333'
const IMAGE_ITEM = { name: 'image', type: 'bytes', accept: 'image/*' } as const
const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: PROMPT, label: 'prompt', type: 'string' },
        { id: TARGET, label: 'target', type: 'component', requires: [IMAGE_ITEM] },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'cat', [TARGET]: C_SPRITE } }],
    },
  ],
}

const product: Model = {
  assets: [],
  definitions: [
    { id: SPRITE, label: 'Sprite', fields: [{ id: SPRITE_IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [SPRITE_IMAGE]: H1 } }],
    },
  ],
}

const entry: TaskEntry = {
  entity: E1,
  script: 'Generator',
  event: { type: 'generate', values: {} },
  props: { image: H1, prompt: 'cat', target: C_SPRITE },
  version: 1,
  digest: 'd1',
  timeLimit: 120,
  seq: 41,
  path: [C1],
  pending: [],
  cycle: null,
  status: 'working',
  error: null,
  progress: null,
  made: null,
  outOfDate: false,
}

const request: TaskRequest = { component: C1, mark: entry, state: { store: workbench, product } }

const scriptOf = (generate: LoadedScript['handlers'][string]): LoadedScript => ({
  name: 'Generator',
  code: '',
  componentType: GEN,
  props: { image: IMAGE, prompt: PROMPT, target: TARGET },
  handlers: { generate },
})

const servicesOf = (): TaskServices => ({
  bytes: { put: () => Promise.resolve(H1), get: () => Promise.resolve(undefined) },
  fetch: () => Promise.reject(new Error('no network in this test')),
  signal: new AbortController().signal,
  progress: () => undefined,
})

const run = (generate: LoadedScript['handlers'][string], services = servicesOf(), options = {}) =>
  runTask(scriptOf(generate), request, services, options)

const keyed = (generate: LoadedScript['handlers'][string], secrets: readonly string[]): LoadedScript => ({
  ...scriptOf(generate),
  secrets,
})

describe('runTask and undefined as a clear', () => {
  it('gives null for undefined of an own prop and of a name of through, and keeps the object of the script', async () => {
    const given = { image: undefined, prompt: 'dog', through: { target: { image: undefined, other: H1 } } }
    expect(await run(asTask(() => Promise.resolve(given as never)))).toEqual({
      result: { image: null, prompt: 'dog', through: { target: { image: null, other: H1 } } },
    })
    expect(Object.hasOwn(given, 'image')).toBe(true)
    expect(given.image).toBeUndefined()
    expect(given.through.target.image).toBeUndefined()
  })

  it('refuses null of the script at the two places', async () => {
    expect(await run(asTask(() => Promise.resolve({ image: null } as never)))).toEqual({
      error: 'The value of the prop "image" is not a prop value.',
    })
    expect(await run(asTask(() => Promise.resolve({ through: { target: { prompt: null } } } as never)))).toEqual({
      error: 'The value of "through.target.prompt" is not a prop value.',
    })
  })

  it('keeps the error for undefined at another place', async () => {
    const error = 'The task gives a value that is not JSON data.'
    const bad: unknown[] = [
      { newAssets: [{ id: 'a_1', product: undefined, components: [] }] },
      { newAssets: [{ id: 'a_1', components: [{ id: 'c_1', type: 't', fields: { x: [undefined] } }] }] },
      { image: [undefined] },
      { through: { target: { image: [undefined] } } },
      { through: { target: undefined, image: H1 } },
      { through: [undefined] },
    ]
    for (const value of bad) {
      expect(await run(asTask(() => Promise.resolve(value as never)))).toEqual({ error })
    }
  })
})

describe('runTask and a component-list prop', () => {
  it('gives the prop to the task as a list of strings', async () => {
    const STAGES = 'fld_66666666-6666-4666-8666-666666666666'
    const model: Model = {
      ...workbench,
      definitions: [{ id: GEN, label: 'Generator', fields: [{ id: STAGES, label: 'stages', type: 'component-list' }] }],
      entities: [
        {
          id: E1,
          enabled: true,
          components: [{ id: C1, type: GEN, enabled: true, fields: { [STAGES]: [C_SPRITE, C1] } }],
        },
      ],
    }
    let seen: unknown
    const handler = asTask((props) => {
      seen = (props as Record<string, PropValue>).stages
      return Promise.resolve(undefined)
    })
    await runTask(
      { ...scriptOf(handler), props: { stages: STAGES } },
      { component: C1, mark: { ...entry, props: { stages: [C_SPRITE, C1] } }, state: { store: model, product } },
      servicesOf(),
    )
    expect(seen).toEqual([C_SPRITE, C1])
  })
})

describe('runTask and the sidecar of the script', () => {
  const sidecarOf = async (script: Partial<LoadedScript>) => {
    let sidecar: unknown
    const handler = asTask((_props, context) => {
      sidecar = context.sidecar
      return Promise.resolve(undefined)
    })
    await runTask({ ...scriptOf(handler), ...script }, request, servicesOf())
    return sidecar
  }

  it('gives context.sidecar with the prop names, the key stage, and the code hash of the loaded script', async () => {
    const stage = { state: ['prompt'], each: true }
    expect(await sidecarOf({ stage, code: 'fnv1a64-0123456789abcdef' })).toStrictEqual({
      props: ['image', 'prompt', 'target'],
      stage,
      code: 'fnv1a64-0123456789abcdef',
    })
  })

  it('gives no member stage for a script with no key stage', async () => {
    expect(await sidecarOf({ code: 'fnv1a64-0123456789abcdef' })).toStrictEqual({
      props: ['image', 'prompt', 'target'],
      code: 'fnv1a64-0123456789abcdef',
    })
  })
})

describe('runTask and the model service', () => {
  const answer = { text: 'ok', tokens: 7 }
  const modelOf = (ask: TaskModel['ask'] = () => Promise.resolve(answer)): TaskModel => ({ criteriaMark: 'abc', ask })
  const seenModel = async (script: Partial<LoadedScript>, services: TaskServices) => {
    let seen: TaskModel | undefined | 'none'
    const handler = asTask((_props, context) => {
      seen = 'model' in context ? context.model : 'none'
      return Promise.resolve(undefined)
    })
    await runTask({ ...scriptOf(handler), ...script }, request, services)
    return seen
  }

  it('gives a script with model true the model of the services', async () => {
    const model = modelOf()
    expect(await seenModel({ model: true }, { ...servicesOf(), model })).toBe(model)
  })

  it('gives a script with no model field no model, also with a model service', async () => {
    expect(await seenModel({}, { ...servicesOf(), model: modelOf() })).toBe('none')
  })

  it('gives a script with model true and no model service a model that fails the ask', async () => {
    let failure: unknown
    let mark: string | undefined
    const handler = asTask(async (_props, context) => {
      mark = context.model?.criteriaMark
      try {
        await context.model?.ask({ model: 'm', system: 's', text: 't', images: [] })
      } catch (error) {
        failure = error
      }
    })
    await runTask({ ...scriptOf(handler), model: true }, request, servicesOf())
    expect(mark).toBe('none')
    expect((failure as Error).message).toBe(NO_MODEL_SERVICE)
  })
})

describe('runTask and the declared secrets', () => {
  it('gives a frozen context.secrets with only the declared names', async () => {
    let seen: { keys: string[]; frozen: boolean; value: unknown } | undefined
    const outcome = await runTask(
      keyed(
        asTask((_props, context) => {
          seen = {
            keys: Object.keys(context.secrets),
            frozen: Object.isFrozen(context.secrets),
            value: (context.secrets as Record<string, string>)['fake-image'],
          }
          return Promise.resolve(undefined)
        }),
        ['fake-image'],
      ),
      request,
      { ...servicesOf(), secrets: { 'fake-image': 'fake-key-5f2c', other: 'fake-key-9b03' } },
    )
    expect(outcome).toEqual({ result: undefined })
    expect(seen).toEqual({ keys: ['fake-image'], frozen: true, value: 'fake-key-5f2c' })
  })

  it('gives an empty frozen object when the script declares no secret', async () => {
    let seen: { keys: string[]; frozen: boolean } | undefined
    await run(
      asTask((_props, context) => {
        seen = { keys: Object.keys(context.secrets), frozen: Object.isFrozen(context.secrets) }
        return Promise.resolve(undefined)
      }),
      { ...servicesOf(), secrets: { other: 'fake-key-9b03' } },
    )
    expect(seen).toEqual({ keys: [], frozen: true })
  })

  it('gives an empty context.secrets when the services have no secrets', async () => {
    let keys: string[] | undefined
    await run(
      asTask((_props, context) => {
        keys = Object.keys(context.secrets)
        return Promise.resolve(undefined)
      }),
    )
    expect(keys).toEqual([])
  })

  it('gives the error SECRET_MISSING and calls no handler when a declared name has no value', async () => {
    const handler = vi.fn(() => Promise.resolve(undefined))
    const outcome = await runTask(keyed(asTask(handler), ['fake-image']), request, {
      ...servicesOf(),
      secrets: { other: 'fake-key-9b03' },
    })
    expect(outcome).toEqual({ error: 'The secret "fake-image" is not in the secret store.' })
    expect(SECRET_MISSING('fake-image')).toBe('The secret "fake-image" is not in the secret store.')
    expect(handler).not.toHaveBeenCalled()
  })
})

describe('runTask and the props of a second script type', () => {
  const C_OTHER = 'c_66666666-6666-4666-8666-666666666666'
  const withSprite: Model = {
    ...workbench,
    definitions: [
      ...workbench.definitions,
      {
        id: SPRITE,
        label: 'Sprite',
        fields: [{ id: SPRITE_IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }],
      },
    ],
    entities: [
      ...workbench.entities,
      {
        id: 'e_66666666-6666-4666-8666-666666666666',
        enabled: true,
        components: [{ id: C_OTHER, type: SPRITE, enabled: true, fields: { [SPRITE_IMAGE]: H1 } }],
      },
    ],
  }
  const spriteProps = (type: string) => (type === SPRITE ? { image: SPRITE_IMAGE } : undefined)

  const readOther = async (options: RunTaskOptions) => {
    let seen: unknown
    const outcome = await runTask(
      scriptOf(
        asTask((_props, context) => {
          seen = context.component(C_OTHER)?.props
          return Promise.resolve(undefined)
        }),
      ),
      { ...request, state: { store: withSprite, product } },
      servicesOf(),
      options,
    )
    expect(outcome).toEqual({ result: undefined })
    return seen
  }

  it('reads the props of a component of a second script type with propMapOf', async () => {
    expect(await readOther({ propMapOf: spriteProps })).toEqual({
      image: H1,
    })
  })

  it('gives no props for a component type that propMapOf has no map for', async () => {
    expect(await readOther({ propMapOf: () => undefined })).toBeUndefined()
  })

  it('reads the props of the script of the task only by default', async () => {
    expect(await readOther({})).toBeUndefined()
  })
})

describe('runTask', () => {
  it('reads the Image of an asset of its workbench model with assetComponent', async () => {
    const IMAGE_TYPE = 'ct_44444444-4444-4444-8444-444444444444'
    const BYTES = 'fld_66666666-6666-4666-8666-666666666666'
    const A = 'a_11111111-1111-4111-8111-111111111111'
    const withAsset: Model = {
      ...workbench,
      definitions: [
        ...workbench.definitions,
        { id: IMAGE_TYPE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      assets: [
        { id: A, enabled: true, components: [{ id: 'c_i', type: IMAGE_TYPE, enabled: true, fields: { [BYTES]: H1 } }] },
      ],
    }
    let seen: unknown
    const outcome = await runTask(
      scriptOf(
        asTask((_props, context) => {
          seen = context.assetComponent(A, IMAGE_TYPE)
          return Promise.resolve(undefined)
        }),
      ),
      { ...request, state: { store: withAsset, product } },
      servicesOf(),
    )
    expect(outcome).toEqual({ result: undefined })
    expect(seen).toEqual({ id: 'c_i', asset: A, componentType: IMAGE_TYPE, fields: { bytes: H1 } })
  })

  it('gives the context keys of a task and no handle on the hub', async () => {
    let keys: string[] = []
    await run(
      asTask((_props, context) => {
        keys = Object.keys(context).sort()
        return Promise.resolve(undefined)
      }),
    )
    expect(keys).toEqual(
      [
        'assetComponent',
        'bytes',
        'component',
        'components',
        'eachImage',
        'entitiesWith',
        'entity',
        'event',
        'fetch',
        'newId',
        'progress',
        'ref',
        'secrets',
        'self',
        'sidecar',
        'signal',
      ].sort(),
    )
    expect(keys).not.toContain('submit')
    expect(keys).not.toContain('read')
    expect(keys).not.toContain('random')
  })

  it('gives a new random ID of each kind with newId', async () => {
    let ids: string[] = []
    await run(
      asTask((_props, { newId }) => {
        ids = [newId('asset'), newId('asset'), newId('component'), newId('component')]
        return Promise.resolve(undefined)
      }),
    )
    expect(ids[0]).toMatch(/^a_[0-9a-f-]{36}$/u)
    expect(ids[1]).toMatch(/^a_[0-9a-f-]{36}$/u)
    expect(ids[2]).toMatch(/^c_[0-9a-f-]{36}$/u)
    expect(ids[3]).toMatch(/^c_[0-9a-f-]{36}$/u)
    expect(new Set(ids).size).toBe(4)
  })

  it.each([
    ['a Map', new Map()],
    ['a function', () => 1],
  ])('refuses a result whose newAssets holds %s', async (_name, held) => {
    const outcome = await run(asTask(() => Promise.resolve({ newAssets: [held] } as never)))
    expect(outcome).toEqual({ error: 'The task gives a value that is not JSON data.' })
  })

  it('reads the props of the mark, the event, the self, and the state of the mark', async () => {
    const seen: unknown[] = []
    await run(
      asTask((props, context) => {
        seen.push(props, context.event, context.self, context.component(C1)?.props, context.entity(E1)?.id)
        seen.push(context.entitiesWith(GEN).length, context.components(E1, GEN).length)
        return Promise.resolve(undefined)
      }),
    )
    expect(seen).toEqual([
      entry.props,
      { type: 'generate', values: {} },
      { component: C1, entity: E1, componentType: GEN },
      { image: H1, prompt: 'cat', target: C_SPRITE },
      E1,
      1,
      1,
    ])
  })

  it('reads a reference of the targets', async () => {
    let target: unknown
    const script = scriptOf(
      asTask((_props, context) => {
        target = (context as unknown as { ref: (name: string) => unknown }).ref('target')
        return Promise.resolve(undefined)
      }),
    )
    await runTask(script, request, servicesOf(), { targets: ['product'] })
    expect(target).toEqual({ image: H1 })
  })

  it('gives the result of the handler, or no result', async () => {
    expect(await run(asTask(() => Promise.resolve({ image: H1, prompt: 'dog' })))).toEqual({
      result: { image: H1, prompt: 'dog' },
    })
    expect(await run(asTask(() => Promise.resolve(undefined)))).toEqual({ result: undefined })
  })

  it('gives the text of a thrown error', async () => {
    expect(await run(asTask(() => Promise.reject(new Error('The service answered 500.'))))).toEqual({
      error: 'The service answered 500.',
    })
    expect(
      await run(
        asTask(() => {
          throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })
        }),
      ),
    ).toEqual({ error: 'ECONNREFUSED: refused' })
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a task can reject with a string
    expect(await run(asTask(() => Promise.reject('plain text')))).toEqual({ error: 'plain text' })
  })

  it('gives the error of D6 for a result that is not JSON data', async () => {
    const error = 'The task gives a value that is not JSON data.'
    const bad: unknown[] = [
      { image: () => undefined },
      { image: Number.NaN },
      { image: new Date(0) },
      { image: 1n },
      'text',
      42,
      null,
      [{ image: H1 }],
    ]
    for (const value of bad) {
      expect(await run(asTask(() => Promise.resolve(value as never)))).toEqual({ error })
    }
    const cycle: Record<string, unknown> = {}
    cycle.self = cycle
    expect(await run(asTask(() => Promise.resolve(cycle as never)))).toEqual({ error })
  })

  it('takes bytes, signal, and progress from the services', async () => {
    const put = vi.fn(() => Promise.resolve(H1))
    const progress = vi.fn()
    const services: TaskServices = {
      bytes: { put, get: () => Promise.resolve(undefined) },
      fetch: servicesOf().fetch,
      signal: new AbortController().signal,
      progress,
    }
    let seen: unknown
    const outcome = await run(
      asTask(async (_props, context) => {
        seen = context.signal
        context.progress('1/2')
        return { image: await context.bytes.put(new Uint8Array([1]), 'image/png') }
      }),
      services,
    )
    expect(outcome).toEqual({ result: { image: H1 } })
    expect(seen).toBe(services.signal)
    expect(progress).toHaveBeenCalledWith('1/2')
    expect(put).toHaveBeenCalledWith(new Uint8Array([1]), 'image/png')
  })

  it('runs the handler and the checks with inScript', async () => {
    const names: string[] = []
    const inScript = <T>(script: LoadedScript, body: () => T): T => {
      names.push(script.name)
      return body()
    }
    await run(
      asTask(() => Promise.resolve({ image: H1 })),
      servicesOf(),
      { inScript },
    )
    expect(names.length).toBeGreaterThanOrEqual(2)
    expect(new Set(names)).toEqual(new Set(['Generator']))
  })

  it('gives an error for an event with no handler', async () => {
    const script = { ...scriptOf(asTask(() => Promise.resolve(undefined))), handlers: {} }
    expect(await runTask(script, request, servicesOf())).toEqual({
      error: 'The script Generator has no handler for the event "generate".',
    })
  })

  it('gives the no-handler error for an event named like a property of Object.prototype', async () => {
    const script = scriptOf(asTask(() => Promise.resolve(undefined)))
    const mark = { ...entry, event: { type: 'toString', values: {} } }
    expect(await runTask(script, { ...request, mark }, servicesOf())).toEqual({
      error: 'The script Generator has no handler for the event "toString".',
    })
  })

  it('gives no reference for a component that is not in the state', async () => {
    let target: unknown = 'unset'
    const script = scriptOf(
      asTask((_props, context) => {
        target = (context as unknown as { ref: (name: string) => unknown }).ref('target')
        return Promise.resolve(undefined)
      }),
    )
    await runTask(script, { ...request, component: 'c_99999999-9999-4999-8999-999999999999' }, servicesOf(), {
      targets: ['product'],
    })
    expect(target).toBeUndefined()
  })

  it('reads the model of the owner, not a target model, for the lookups', async () => {
    const copy: Model = {
      ...product,
      entities: [
        ...product.entities,
        {
          ...workbench.entities[0],
          components: [{ ...workbench.entities[0].components[0], fields: { [PROMPT]: 'dog' } }],
        },
      ],
    }
    let seen = ''
    const script = scriptOf(
      asTask((_props, context) => {
        seen = JSON.stringify(context.component(C1))
        return Promise.resolve(undefined)
      }),
    )
    await runTask(script, { ...request, state: { product: copy, store: workbench } }, servicesOf(), {
      targets: ['product'],
    })
    expect(seen).toContain('cat')
    expect(seen).not.toContain('dog')
  })
})

describe('the fetch of a task', () => {
  const RESPONSE = { ok: true } as unknown as TaskResponse

  /**
   * Services with a fake `fetch`, and the controller of the signal of the task.
   */
  const faked = () => {
    const controller = new AbortController()
    const fetch = vi.fn<TaskFetch>(() => Promise.resolve(RESPONSE))
    return { controller, fetch, services: { ...servicesOf(), fetch, signal: controller.signal } }
  }

  const using = async (services: TaskServices, body: (context: TaskContext) => Promise<void>) =>
    run(
      asTask(async (_props, context) => {
        await body(context as unknown as TaskContext)
        return undefined
      }),
      services,
    )

  it('gives the input, the options, and the response of services.fetch', async () => {
    const { fetch, services } = faked()
    let response: unknown
    const outcome = await using(services, async (context) => {
      response = await context.fetch('http://localhost/a', { method: 'POST', body: 'b' })
    })
    expect(outcome).toEqual({ result: undefined })
    expect(response).toBe(RESPONSE)
    expect(fetch).toHaveBeenCalledWith('http://localhost/a', { method: 'POST', body: 'b', signal: services.signal })
  })

  it('gives the signal of the task to a call with no signal', async () => {
    const { fetch, services } = faked()
    await using(services, async (context) => {
      await context.fetch('http://localhost/a')
    })
    expect(fetch.mock.calls[0]?.[1]?.signal).toBe(services.signal)
  })

  it.each(['task', 'call'] as const)('aborts the signal of a call when the signal of the %s aborts', async (which) => {
    const { controller, fetch, services } = faked()
    const own = new AbortController()
    const outcome = await using(services, async (context) => {
      await context.fetch('http://localhost/a', { signal: own.signal })
      const joined = fetch.mock.calls[0]?.[1]?.signal as AbortSignal
      expect(joined.aborted).toBe(false)
      ;(which === 'task' ? controller : own).abort()
      expect(joined.aborted).toBe(true)
    })
    expect(outcome).toEqual({ result: undefined })
    expect(controller.signal.aborted).toBe(which === 'task')
  })

  it.each(['returns', 'throws'])('rejects a call after a handler that %s, with no request', async (end) => {
    const { fetch, services } = faked()
    let kept: TaskContext | undefined
    await using(services, (context) => {
      kept = context
      return end === 'throws' ? Promise.reject(new Error('boom')) : Promise.resolve()
    })
    await expect(kept?.fetch('http://localhost/a')).rejects.toThrow(TASK_ENDED)
    expect(TASK_ENDED).toBe('The task ended, so it cannot use the network.')
    expect(fetch).not.toHaveBeenCalled()
  })

  /**
   * Runs a task whose handler ends with `end(call)`. `calls` holds each promise that `call` makes.
   */
  const ending = async (end: (call: () => void) => Promise<unknown>) => {
    const { fetch, services } = faked()
    const calls: Promise<unknown>[] = []
    const outcome = await run(
      asTask((_props, context) => {
        const call = () => {
          const made = (context as unknown as TaskContext).fetch('http://localhost/a')
          made.catch(() => undefined)
          calls.push(made)
        }
        return end(call) as never
      }),
      services,
    ).catch((thrown: unknown) => ({ thrown: String(thrown) }))
    return { outcome, calls, fetch }
  }

  it.each([
    [
      'toString of a thrown object',
      (call: () => void) => ({
        toString: () => {
          call()
          return 'boom'
        },
      }),
    ],
    [
      'message getter of a thrown error',
      (call: () => void) =>
        Object.defineProperty(new Error(), 'message', {
          get: () => {
            call()
            return 'boom'
          },
        }),
    ],
    [
      'code getter of a thrown error',
      (call: () => void) =>
        Object.defineProperty(new Error('boom'), 'code', {
          get: () => {
            call()
            return undefined
          },
        }),
    ],
  ])('sends no request from the %s', async (_name, thrownOf) => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a task can reject with an object
    const { outcome, calls, fetch } = await ending((call) => Promise.reject(thrownOf(call)))
    expect(outcome).toEqual({ error: 'boom' })
    expect(calls).toHaveLength(1)
    await expect(calls[0]).rejects.toThrow(TASK_ENDED)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends no request from a getter of the result', async () => {
    const { calls, fetch } = await ending((call) =>
      Promise.resolve({
        get image() {
          call()
          return H1
        },
      }),
    )
    expect(calls).toHaveLength(1)
    await expect(calls[0]).rejects.toThrow(TASK_ENDED)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends no request from toJSON of the result', async () => {
    const { outcome, calls, fetch } = await ending((call) =>
      Promise.resolve({
        image: Object.defineProperty({}, 'toJSON', {
          value: () => {
            call()
            return {}
          },
        }),
      }),
    )
    JSON.stringify(outcome)
    expect(calls).toHaveLength(1)
    await expect(calls[0]).rejects.toThrow(TASK_ENDED)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('takes a signal of null as no signal', async () => {
    const { fetch, services } = faked()
    const outcome = await using(services, async (context) => {
      await context.fetch('http://localhost/a', { signal: null as never })
    })
    expect(outcome).toEqual({ result: undefined })
    expect(fetch.mock.calls[0]?.[1]?.signal).toBe(services.signal)
  })

  it.each([
    ['a signal that is not a signal', { signal: {} as never }, () => Promise.resolve(RESPONSE)],
    [
      'an option that throws',
      {
        get method(): string {
          throw new TypeError('no method')
        },
      },
      () => Promise.resolve(RESPONSE),
    ],
    [
      'a services.fetch that throws',
      {},
      (): Promise<TaskResponse> => {
        throw new TypeError('no fetch')
      },
    ],
  ])('rejects, and does not throw, for %s', async (_name, init, raw) => {
    const services = { ...faked().services, fetch: raw }
    let made: Promise<unknown> | undefined
    const outcome = await using(services, async (context) => {
      made = context.fetch('http://localhost/a', init)
      await expect(made).rejects.toThrow(TypeError)
    })
    expect(outcome).toEqual({ result: undefined })
    expect(made).toBeInstanceOf(Promise)
  })
})

const SNAP = 'ct_44444444-4444-4444-8444-444444444444'
const LIST = 'fld_66666666-6666-4666-8666-666666666666'
const PALETTE = 'fld_77777777-7777-4777-8777-777777777777'
const SNAP_TARGET = 'fld_88888888-8888-4888-8888-888888888888'
const A1 = 'a_11111111-1111-4111-8111-111111111111'

const item = (image: string, notes: ImageListItem['notes'] = {}): ImageListItem => ({ image, notes })
const list = (...hashes: string[]) => hashes.map((hash) => item(hash))

const bytesOf = (text: string) => new TextEncoder().encode(text)
const textOf = (data: Uint8Array) => new TextDecoder().decode(data)

/**
 * A byte store that holds the bytes `<hash>` for each of four hashes. The hash of a put is `sha-<text of the bytes>`.
 */
const storeOf = () => {
  const get = vi.fn((hash: string) =>
    Promise.resolve(['H1', 'H2', 'H3', 'H4'].includes(hash) ? bytesOf(hash) : undefined),
  )
  const put = vi.fn((data: Uint8Array, _mediaType: string) => Promise.resolve(`sha-${textOf(data)}`))
  return { get, put }
}

interface SnapRun {
  readonly bytes: ReturnType<typeof storeOf>
  readonly cache?: ImageCache
  readonly version?: string
  readonly signal?: AbortSignal
  readonly props?: Record<string, PropValue>
  readonly event?: string
  readonly name?: string
}

/**
 * Runs `body` as a task of a `Snap` component, with the fields `images` (an `image-list`), `palette`, and `target`.
 */
const snap = async (body: (eachImage: EachImage) => Promise<unknown>, options: SnapRun) => {
  const event = options.event ?? 'changed'
  const script: LoadedScript = {
    name: options.name ?? 'Snap',
    code: '',
    componentType: SNAP,
    props: { images: LIST, palette: PALETTE, target: SNAP_TARGET },
    handlers: {
      [event]: asTask(async (_props, context) => {
        await body((context as unknown as TaskContext).eachImage)
        return undefined
      }),
    },
  }
  const model: Model = {
    assets: [],
    definitions: [
      {
        id: SNAP,
        label: 'Snap',
        fields: [
          { id: LIST, label: 'images', type: 'image-list' },
          { id: PALETTE, label: 'palette', type: 'string' },
          { id: SNAP_TARGET, label: 'target', type: 'component', requires: [IMAGE_ITEM] },
        ],
      },
    ],
    entities: [{ id: E1, enabled: true, components: [{ id: C1, type: SNAP, enabled: true, fields: {} }] }],
  }
  const mark: TaskEntry = {
    ...entry,
    script: script.name,
    event: { type: event, values: {} },
    props: options.props ?? { images: [], palette: '#000000', target: C_SPRITE },
  }
  return runTask(
    script,
    { component: C1, mark, state: { store: model } },
    {
      ...servicesOf(),
      bytes: options.bytes,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
      ...(options.cache === undefined ? {} : { images: { cache: options.cache, version: options.version ?? 'd1' } }),
    },
  )
}

/**
 * Runs one call of `eachImage`, and gives the list and the outcome.
 */
const mapped = async (
  items: readonly ImageListItem[] | undefined,
  fn: (image: Uint8Array) => ImageResult | Promise<ImageResult>,
  options: SnapRun,
  mediaType?: string,
) => {
  let made: ImageListItem[] | undefined
  const outcome = await snap(async (eachImage) => {
    made = await eachImage(items, fn, mediaType === undefined ? undefined : { mediaType })
  }, options)
  return { list: made, outcome }
}

describe('eachImage of a task', () => {
  it('repairs two images, in order', async () => {
    const bytes = storeOf()
    const seen: string[] = []
    const made = await mapped(
      [{ image: 'H1', candidate: A1, notes: { round: 1 } }, item('H2')],
      (image) => {
        seen.push(textOf(image))
        return textOf(image) === 'H1' ? { image: bytesOf('png'), notes: { snapped: 3 } } : { notes: { snapped: 0 } }
      },
      { bytes },
    )
    expect(made.list).toStrictEqual([
      { image: 'sha-png', candidate: A1, notes: { round: 1, snapped: 3 } },
      item('H2', { snapped: 0 }),
    ])
    expect(seen).toEqual(['H1', 'H2'])
    expect(bytes.put.mock.calls).toEqual([[bytesOf('png'), 'image/png']])
  })

  it('replaces a note of the same name', async () => {
    const made = await mapped([item('H1', { round: 1, ok: false })], () => ({ notes: { round: 2 } }), {
      bytes: storeOf(),
    })
    expect(made.list).toStrictEqual([item('H1', { round: 2, ok: false })])
  })

  it('keeps an item for the result {}', async () => {
    const made = await mapped([item('H2', { round: 1 })], () => Promise.resolve({}), { bytes: storeOf() })
    expect(made.list).toStrictEqual([item('H2', { round: 1 })])
  })

  it('puts a new image with the media type of the options', async () => {
    const bytes = storeOf()
    await mapped(list('H1'), () => ({ image: bytesOf('jpg') }), { bytes }, 'image/jpeg')
    expect(bytes.put.mock.calls).toEqual([[bytesOf('jpg'), 'image/jpeg']])
  })

  it.each([undefined, []])('gives an empty list for %j', async (items) => {
    const fn = vi.fn(() => ({}))
    const made = await mapped(items, fn, { bytes: storeOf() })
    expect(made.list).toEqual([])
    expect(fn).not.toHaveBeenCalled()
  })

  it('drops an item, with no put', async () => {
    const bytes = storeOf()
    const made = await mapped(list('H1'), () => ({ drop: 'fill 25 % is below 60 %', notes: { fill: 25 } }), { bytes })
    expect(made.list).toStrictEqual([item('H1', { fill: 25, dropped: 'fill 25 % is below 60 %' })])
    expect(bytes.put).not.toHaveBeenCalled()
  })

  it('passes a dropped item with no get and no call', async () => {
    const bytes = storeOf()
    const dropped = item('H1', { dropped: 'too small' })
    const fn = vi.fn(() => ({ notes: { seen: true } }))
    const made = await mapped([dropped, item('H2')], fn, { bytes, cache: createImageCache() })
    expect(made.list).toStrictEqual([dropped, item('H2', { seen: true })])
    expect(fn).toHaveBeenCalledTimes(1)
    expect(bytes.get.mock.calls).toEqual([['H2']])
  })

  const NOT_OBJECT = 'The function of eachImage gave a value that is not an object.'
  const NOT_DROP = 'The drop of a result of eachImage is not a text.'
  const noteText = (name: string) =>
    `The note "${name}" of a result of eachImage is not a string, a number, or a boolean.`

  it.each<[string, unknown, string]>([
    ['a value that is not an object', 'text', NOT_OBJECT],
    ['no value', undefined, NOT_OBJECT],
    ['null', null, NOT_OBJECT],
    ['a list', [], NOT_OBJECT],
    ['an image that is a hash', { image: 'H1' }, 'The image of a result of eachImage is not a Uint8Array.'],
    ['an empty drop', { drop: '' }, NOT_DROP],
    ['a drop that is a number', { drop: 1 }, NOT_DROP],
    [
      'both image and drop',
      { image: new Uint8Array(), drop: 'x' },
      'A result of eachImage gives image or drop, not both.',
    ],
    ['the note dropped', { notes: { dropped: 'x' } }, 'The note "dropped" is reserved. Give drop to drop an image.'],
    ['a note that is a list', { notes: { size: [1] } }, noteText('size')],
    ['a note that is not finite', { notes: { fill: Number.NaN } }, noteText('fill')],
  ])('rejects %s with a TypeError, and the task fails', async (_name, result, text) => {
    const bytes = storeOf()
    let thrown: unknown
    const outcome = await snap(
      async (eachImage) => {
        try {
          await eachImage(list('H1'), () => result as ImageResult)
        } catch (error) {
          thrown = error
          throw error
        }
      },
      { bytes },
    )
    expect(thrown).toBeInstanceOf(TypeError)
    expect(outcome).toEqual({ error: text })
    expect(bytes.put).not.toHaveBeenCalled()
  })

  it('rejects bytes that are not in the store', async () => {
    const fn = vi.fn(() => ({}))
    const made = await mapped(list('H9'), fn, { bytes: storeOf() })
    expect(made.outcome).toEqual({ error: 'The bytes of the image H9 are not in the store.' })
    expect(fn).not.toHaveBeenCalled()
  })

  it('rejects with the error of fn', async () => {
    const made = await mapped(list('H1'), () => Promise.reject(new Error('bad PNG')), { bytes: storeOf() })
    expect(made.outcome).toEqual({ error: 'bad PNG' })
  })

  it('rejects with the error of bytes.put', async () => {
    const bytes = storeOf()
    bytes.put.mockImplementation(() => Promise.reject(new Error('the store refused')))
    const made = await mapped(list('H1'), () => ({ image: bytesOf('png') }), { bytes })
    expect(made.outcome).toEqual({ error: 'the store refused' })
  })

  it('stops before the next item when the signal of the task is aborted', async () => {
    const controller = new AbortController()
    const fn = vi.fn(() => {
      controller.abort()
      return {}
    })
    const bytes = storeOf()
    const made = await mapped(list('H1', 'H2'), fn, { bytes, signal: controller.signal })
    expect(made.outcome).toEqual({ error: 'The task was stopped.' })
    expect(fn).toHaveBeenCalledTimes(1)
    expect(bytes.get.mock.calls).toEqual([['H1']])
  })
})

describe('the cache of eachImage', () => {
  /**
   * A function that gives a new image `new-<hash>` for `H1` and `H3`, and a note for each other image.
   */
  const repair = () =>
    vi.fn((image: Uint8Array): ImageResult => {
      const hash = textOf(image)
      return hash === 'H1' || hash === 'H3' ? { image: bytesOf(`new-${hash}`) } : { notes: { seen: hash } }
    })

  const base: Record<string, PropValue> = { images: [], palette: '#000000', target: C_SPRITE }

  it('runs only the new images of a second run with another list and another target', async () => {
    const cache = createImageCache()
    const first = await mapped(list('H1', 'H2'), repair(), {
      bytes: storeOf(),
      cache,
      props: { ...base, images: list('H1', 'H2') },
    })
    const bytes = storeOf()
    const fn = repair()
    const second = await mapped(list('H1', 'H2', 'H3', 'H4'), fn, {
      bytes,
      cache,
      props: { ...base, images: list('H1', 'H2', 'H3', 'H4'), target: C1 },
    })
    expect(fn.mock.calls.map(([image]) => textOf(image))).toEqual(['H3', 'H4'])
    expect(bytes.get.mock.calls).toEqual([['H3'], ['H4']])
    expect(second.list?.slice(0, 2)).toStrictEqual(first.list)
  })

  it('puts the cached bytes at a hit with a new image, and calls nothing at a hit with no new image', async () => {
    const cache = createImageCache()
    const buffer = bytesOf('png')
    await mapped(list('H1', 'H2'), (image) => (textOf(image) === 'H1' ? { image: buffer } : { drop: 'no' }), {
      bytes: storeOf(),
      cache,
    })
    // The cache holds its own copy of the bytes.
    buffer.fill(0)
    const bytes = storeOf()
    bytes.put.mockImplementation(() => Promise.resolve('sha-again'))
    const fn = vi.fn(() => ({}))
    const items = [{ image: 'H1', candidate: A1, notes: { round: 2 } }, item('H2')]
    const second = await mapped(items, fn, { bytes, cache })
    expect(second.list).toStrictEqual([
      { image: 'sha-again', candidate: A1, notes: { round: 2 } },
      item('H2', { dropped: 'no' }),
    ])
    expect(bytes.put.mock.calls).toEqual([[bytesOf('png'), 'image/png']])
    expect(bytes.get).not.toHaveBeenCalled()
    expect(fn).not.toHaveBeenCalled()
  })

  it.each<[string, Partial<SnapRun>]>([
    ['an option field', { props: { ...base, palette: '#ffffff' } }],
    ['the script name', { name: 'Fill' }],
    ['the digest', { version: 'd2' }],
    ['the event type', { event: 'generate' }],
  ])('misses after a change of %s', async (_name, change) => {
    const cache = createImageCache()
    await mapped(list('H1', 'H2'), repair(), { bytes: storeOf(), cache, props: base })
    const fn = repair()
    await mapped(list('H1', 'H2'), fn, { bytes: storeOf(), cache, props: base, ...change })
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('misses after a change of the media type', async () => {
    const cache = createImageCache()
    await mapped(list('H1'), repair(), { bytes: storeOf(), cache })
    const fn = repair()
    await mapped(list('H1'), fn, { bytes: storeOf(), cache }, 'image/webp')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('hits for the same option fields in another order', async () => {
    const cache = createImageCache()
    await mapped(list('H1'), repair(), { bytes: storeOf(), cache, props: { palette: '#000000', size: 8 } })
    const fn = repair()
    await mapped(list('H1'), fn, { bytes: storeOf(), cache, props: { size: 8, palette: '#000000' } })
    expect(fn).not.toHaveBeenCalled()
  })

  it('keeps the results of two calls of one run apart, and hits each call in the next run', async () => {
    const cache = createImageCache()
    const one = vi.fn(() => ({ notes: { call: 1 } }))
    const two = vi.fn(() => ({ notes: { call: 2 } }))
    const lists: ImageListItem[][] = []
    const body = async (eachImage: EachImage) => {
      lists.push(await eachImage(list('H1'), one), await eachImage(list('H1'), two))
    }
    await snap(body, { bytes: storeOf(), cache })
    await snap(body, { bytes: storeOf(), cache })
    const first = [item('H1', { call: 1 })]
    const second = [item('H1', { call: 2 })]
    expect(lists).toStrictEqual([first, second, first, second])
    expect(one).toHaveBeenCalledTimes(1)
    expect(two).toHaveBeenCalledTimes(1)
  })

  it('stores each item that is done, and nothing for the item that failed', async () => {
    const cache = createImageCache()
    const failing = await mapped(list('H1', 'H2'), (image) => (textOf(image) === 'H2' ? { drop: '' } : {}), {
      bytes: storeOf(),
      cache,
    })
    expect(failing.outcome).toEqual({ error: 'The drop of a result of eachImage is not a text.' })
    const fn = repair()
    await mapped(list('H1', 'H2'), fn, { bytes: storeOf(), cache })
    expect(fn.mock.calls.map(([image]) => textOf(image))).toEqual(['H2'])
  })

  it('stores nothing for an item whose put failed', async () => {
    const cache = createImageCache()
    const bytes = storeOf()
    bytes.put.mockImplementation(() => Promise.reject(new Error('the store refused')))
    await mapped(list('H1'), repair(), { bytes, cache })
    const fn = repair()
    await mapped(list('H1'), fn, { bytes: storeOf(), cache })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('calls fn for each item in each run with no images service', async () => {
    const fn = repair()
    const items = [...list('H1', 'H2'), item('H3', { dropped: 'x' })]
    await mapped(items, fn, { bytes: storeOf() })
    await mapped(items, fn, { bytes: storeOf() })
    expect(fn).toHaveBeenCalledTimes(4)
  })
})

describe('the counts of eachImage', () => {
  const note = () => ({ notes: { seen: true } })

  it('counts the calls of fn and the hits over all calls of a run, and not a dropped item', async () => {
    const cache = createImageCache()
    const body = (hashes: string[]) => async (eachImage: EachImage) => {
      await eachImage([...list(...hashes), item('H9', { dropped: 'x' })], note)
      await eachImage(list('H1'), note)
    }
    expect(await snap(body(['H1', 'H2']), { bytes: storeOf(), cache })).toStrictEqual({
      result: undefined,
      images: { run: 3, cached: 0 },
    })
    expect(await snap(body(['H1', 'H2', 'H3', 'H4']), { bytes: storeOf(), cache })).toStrictEqual({
      result: undefined,
      images: { run: 2, cached: 3 },
    })
  })

  it('counts the calls of fn with no cache', async () => {
    const made = await mapped(list('H1', 'H2'), note, { bytes: storeOf() })
    expect(made.outcome).toStrictEqual({ result: undefined, images: { run: 2, cached: 0 } })
  })

  it('gives counts of 0 for a call on an empty list', async () => {
    const made = await mapped([], note, { bytes: storeOf() })
    expect(made.outcome).toStrictEqual({ result: undefined, images: { run: 0, cached: 0 } })
  })

  it('gives no images for a run that did not call eachImage', async () => {
    expect(await snap(() => Promise.resolve(), { bytes: storeOf() })).toStrictEqual({ result: undefined })
  })

  it('gives no images for a run that failed', async () => {
    const thrown = await snap(
      async (eachImage) => {
        await eachImage(list('H1'), note)
        throw new Error('later')
      },
      { bytes: storeOf() },
    )
    expect(thrown).toStrictEqual({ error: 'later' })
    const notJson = await run(
      asTask(async (_props, context) => {
        await (context as unknown as TaskContext).eachImage([], note)
        return { image: Number.NaN }
      }),
    )
    expect(notJson).toStrictEqual({ error: 'The task gives a value that is not JSON data.' })
  })
})
