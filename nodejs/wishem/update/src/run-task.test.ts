import type { Model } from '@thrashplay/wishem-core'
import {
  task,
  type Handler,
  type LoadedScript,
  type PropValue,
  type TaskContext,
  type TaskFetch,
  type TaskResponse,
} from '@thrashplay/wishem-scripts'
import { describe, expect, it, vi } from 'vitest'
import type { TaskEntry } from './part.js'
import { SECRET_MISSING, TASK_ENDED, runTask, type TaskRequest, type TaskServices } from './run-task.js'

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

describe('runTask', () => {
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
        'bytes',
        'component',
        'components',
        'entitiesWith',
        'entity',
        'event',
        'fetch',
        'newId',
        'progress',
        'ref',
        'secrets',
        'self',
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
      { image: undefined },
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
      Promise.resolve(
        Object.defineProperty({ image: H1 }, 'toJSON', {
          value: () => {
            call()
            return {}
          },
        }),
      ),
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
