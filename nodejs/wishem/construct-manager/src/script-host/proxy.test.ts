import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import {
  InputRefusedError,
  createHub,
  hubInputs,
  type ApplyContext,
  type InputProblem,
  type RecordedInput,
} from '@thrashplay/wishem-hub'
import { UPDATE_ID, createWritesStore, type UpdatePart } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import type { CallResult } from './call-sync.js'
import type { ApplyRequest, HostReply } from './protocol.js'
import { createUpdateProxy } from './proxy.js'

const BAR = 'ct_11111111-1111-4111-8111-111111111111'
const TITLE = 'fld_11111111-1111-4111-8111-111111111111'
const RENAMES = 'fld_22222222-2222-4222-8222-222222222222'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const NOT_RUNNING = 'The workbench script process is not running. Restart the workbench.'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: BAR,
      label: 'AppBar',
      fields: [
        { id: TITLE, label: 'title', type: 'string' },
        { id: RENAMES, label: 'renames', type: 'number' },
      ],
    },
  ],
  entities: [
    { id: E1, enabled: true, components: [{ id: C1, type: BAR, enabled: true, fields: { [TITLE]: 'Wishem' } }] },
  ],
}

const INPUTS = ['store/set-field', 'store/clear-field', 'update/start', 'update/send', 'update/resume']

const initial: UpdatePart = {
  begun: false,
  started: [],
  fault: null,
  missed: null,
  writes: [],
  version: 1,
  digest: '',
  reloadError: null,
  marks: [],
  taskResult: null,
  waiting: [],
}

const input = (seq: number, type = 'store/set-field'): RecordedInput => ({ seq, source: 'page', type, payload: null })

const context = (joined: Record<string, unknown>): ApplyContext => ({ read: () => joined })

describe('the proxy of the update subsystem', () => {
  it('sends with each apply if the source of the input is a person', () => {
    const requests: ApplyRequest[] = []
    const proxy = createUpdateProxy({
      initial,
      inputs: INPUTS,
      callTimeoutMs: 1000,
      isPerson: (source) => source === 'page',
      call: (request) => {
        requests.push(request)
        return { kind: 'reply', reply: { id: request.id, type: 'same' } }
      },
    })
    proxy.update.apply(initial, input(1), context({ store: model }))
    proxy.update.apply(initial, { ...input(2), source: 'reconciler' }, context({ store: model }))
    expect(requests.map((request) => request.person)).toEqual([true, false])
  })

  it('sends no key person with no isPerson', () => {
    const requests: ApplyRequest[] = []
    const proxy = createUpdateProxy({
      initial,
      inputs: INPUTS,
      callTimeoutMs: 1000,
      call: (request) => {
        requests.push(request)
        return { kind: 'reply', reply: { id: request.id, type: 'same' } }
      },
    })
    proxy.update.apply(initial, input(1), context({ store: model }))
    expect(Object.keys(requests[0] ?? {})).not.toContain('person')
  })

  const make = (
    answer: (request: ApplyRequest) => CallResult<HostReply>,
    byteIndex?: string,
    extra: Partial<Parameters<typeof createUpdateProxy>[0]> = {},
  ) => {
    const requests: ApplyRequest[] = []
    const limits: number[] = []
    const downs: string[] = []
    const proxy = createUpdateProxy({
      initial,
      inputs: INPUTS,
      callTimeoutMs: 1000,
      ...(byteIndex === undefined ? {} : { byteIndex }),
      call: (request, limit) => {
        requests.push(request)
        limits.push(limit)
        return answer(request)
      },
      onDown: (message) => downs.push(message),
      ...extra,
    })
    return { proxy, requests, limits, downs }
  }

  it('sends the part update, the input, and the parts store and time, and no other part', () => {
    const { proxy, requests, limits } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    const joined = {
      store: model,
      time: { ticks: 3, now: 9 },
      product: { x: 1 },
      constructs: { y: 2 },
      update: initial,
    }
    const one = input(2)
    proxy.update.apply(initial, one, context(joined))
    expect(requests).toHaveLength(1)
    const request = requests[0]
    expect(Object.keys(request).sort()).toEqual(['id', 'input', 'part', 'state', 'type'])
    expect(request.type).toBe('apply')
    expect(request.part).toBe(initial)
    expect(request.input).toBe(one)
    expect(request.state).toEqual({ store: model, time: { ticks: 3, now: 9 } })
    expect(Object.keys(request.state)).toEqual(['store', 'time'])
    expect(limits).toEqual([1000])
  })

  it('sends no part time when the joined state has none', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    proxy.update.apply(initial, input(2), context({ store: model, product: {} }))
    expect(Object.keys(requests[0]?.state ?? {})).toEqual(['store'])
  })

  it('sends the part of the byte index when the proxy has byteIndex', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }), 'bytes')
    const bytes = { entries: {} }
    proxy.update.apply(initial, input(2), context({ bytes, store: model, other: {} }))
    expect(requests[0]?.state).toEqual({ store: model, bytes })
  })

  it('sends no part of the byte index with no byteIndex', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    proxy.update.apply(initial, input(2), context({ bytes: { entries: {} }, store: model }))
    expect(Object.keys(requests[0]?.state ?? {})).toEqual(['store'])
  })

  it('sends the parts store, bytes, product, and product-bytes with targets, and no part constructs or time', () => {
    const { proxy, requests } = make(
      (request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }),
      'bytes',
      { targets: ['product'] },
    )
    const bytes = { entries: {} }
    const productBytes = { entries: {} }
    const product: Model = { ...model, definitions: [] }
    proxy.update.apply(
      initial,
      input(2),
      context({ bytes, store: model, product, 'product-bytes': productBytes, constructs: { y: 2 } }),
    )
    expect(requests[0]?.state).toEqual({ store: model, bytes, product, 'product-bytes': productBytes })
    expect(Object.keys(requests[0]?.state ?? {}).sort()).toEqual(['bytes', 'product', 'product-bytes', 'store'])
  })

  it('sends no part product with no targets', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }), 'bytes')
    proxy.update.apply(
      initial,
      input(2),
      context({ bytes: { entries: {} }, store: model, product: model, 'product-bytes': { entries: {} } }),
    )
    expect(Object.keys(requests[0]?.state ?? {}).sort()).toEqual(['bytes', 'store'])
  })

  it('sends no part product with targets when the joined state has none', () => {
    const { proxy, requests } = make(
      (request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }),
      'bytes',
      {
        targets: ['product'],
      },
    )
    proxy.update.apply(initial, input(2), context({ bytes: { entries: {} }, store: model }))
    expect(Object.keys(requests[0]?.state ?? {}).sort()).toEqual(['bytes', 'store'])
  })

  it('calls onRefused with the input and the problems of the answer refused, and throws InputRefusedError', () => {
    const refusals: { input: RecordedInput; problems: readonly InputProblem[] }[] = []
    const problems = [{ message: 'no.', path: ['through', C1, 'target'] }]
    const { proxy } = make(
      (request) => ({ kind: 'reply', reply: { id: request.id, type: 'refused', problems } }),
      undefined,
      { onRefused: (refused, found) => refusals.push({ input: refused, problems: found }) },
    )
    const one = input(2, 'update/reload')
    expect(() => proxy.update.apply(initial, one, context({ store: model }))).toThrow(InputRefusedError)
    expect(refusals).toEqual([{ input: one, problems }])
    expect(proxy.state).toBe('running')
  })

  it('gives the same part object for the answer same', () => {
    const { proxy } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    expect(proxy.update.apply(initial, input(2), context({ store: model }))).toBe(initial)
  })

  it('gives the part of the answer part', () => {
    const next: UpdatePart = { ...initial, begun: true }
    const { proxy } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'part', part: next } }))
    expect(proxy.update.apply(initial, input(2), context({ store: model }))).toBe(next)
  })

  it('gives made of the taskResult of the answer part, and sends made of an entry in the part tasks', () => {
    const made = { fields: ['fld_22222222-2222-4222-8222-222222222222'], hash: 'fnv1a64-0123456789abcdef' }
    const next: UpdatePart = { ...initial, taskResult: { seq: 1, component: C1, error: null, cycle: null, made } }
    const { proxy, requests } = make((request) => ({
      kind: 'reply',
      reply: { id: request.id, type: 'part', part: next },
    }))
    const tasks = { [C1]: { status: 'idle', seq: 1, made, outOfDate: true } }
    const part = proxy.update.apply(initial, input(2, 'tasks/result'), context({ store: model, tasks }))
    expect(part.taskResult?.made).toEqual(made)
    expect(requests[0]?.state).toEqual({ store: model, tasks })
  })

  it('throws InputRefusedError with the problems for the answer refused', () => {
    const { proxy } = make((request) => ({
      kind: 'reply',
      reply: { id: request.id, type: 'refused', problems: [{ message: 'no' }] },
    }))
    try {
      proxy.update.apply(initial, input(2), context({ store: model }))
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(InputRefusedError)
      expect((error as InputRefusedError).problems).toEqual([{ message: 'no' }])
    }
    expect(proxy.state).toBe('running')
  })

  it('goes down with the message of the answer error', () => {
    const { proxy, downs } = make((request) => ({
      kind: 'reply',
      reply: { id: request.id, type: 'error', message: 'bug' },
    }))
    const part = proxy.update.apply(initial, input(2), context({ store: model }))
    expect(proxy.state).toBe('down')
    expect(proxy.failure).toBe('bug')
    expect(downs).toEqual(['bug'])
    expect(part.fault).toMatchObject({ script: 'workbench scripts', message: 'bug', entity: '', component: '' })
    expect(part.writes).toEqual([])
  })

  it('sends the part tasks when the joined state has it, and none when it has not', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    const tasks = { [C1]: { status: 'working', seq: 3 } }
    proxy.update.apply(initial, input(2), context({ store: model, tasks }))
    proxy.update.apply(initial, input(3), context({ store: model }))
    expect(requests[0]?.state).toEqual({ store: model, tasks })
    expect(Object.keys(requests[1]?.state ?? {})).toEqual(['store'])
  })

  it('gives marks [] in the faulted part of an input that no handler ran for', () => {
    const marked = {
      ...initial,
      marks: [
        {
          component: C1,
          entity: E1,
          script: 'AppBar',
          event: { type: 'start' as const },
          props: {},
          version: 1,
          digest: '',
          timeLimit: 120,
          seq: 1,
          path: [C1],
        },
      ],
    }
    const { proxy } = make(() => ({ kind: 'timed-out' }))
    const part = proxy.update.apply(marked, input(2), context({ store: model }))
    expect(part.fault).not.toBeNull()
    expect(part.marks).toEqual([])
  })

  it('goes down with a message for a timeout, and makes no more calls', () => {
    const { proxy, requests, downs } = make(() => ({ kind: 'timed-out' }))
    const part = proxy.update.apply(initial, input(2), context({ store: model }))
    expect(proxy.state).toBe('down')
    expect(proxy.failure).toBe('The workbench script process did not answer in 1 second.')
    expect(downs).toEqual([proxy.failure])
    expect(part.fault?.message).toBe(proxy.failure)
    proxy.update.apply(part, input(3), context({ store: model }))
    expect(requests).toHaveLength(1)
    expect(downs).toHaveLength(1)
  })

  it('goes down with the exit code when the process ended', () => {
    const { proxy } = make(() => ({ kind: 'ended', code: 3, signal: null }))
    proxy.update.apply(initial, input(2), context({ store: model }))
    expect(proxy.failure).toBe('The workbench script process ended with the exit code 3.')
  })

  it('gives the limit in seconds with a plural for a timeout', () => {
    const { proxy } = make(() => ({ kind: 'timed-out' }), undefined, { callTimeoutMs: 2500 })
    proxy.update.apply(initial, input(2), context({ store: model }))
    expect(proxy.failure).toBe('The workbench script process did not answer in 2.5 seconds.')
  })

  it('gives the signal, or unknown, when the process ended with no exit code', () => {
    const signaled = make(() => ({ kind: 'ended', code: null, signal: 'SIGTERM' }))
    signaled.proxy.update.apply(initial, input(2), context({ store: model }))
    expect(signaled.proxy.failure).toBe('The workbench script process ended with the signal SIGTERM.')
    const unknown = make(() => ({ kind: 'ended', code: null, signal: null }))
    unknown.proxy.update.apply(initial, input(2), context({ store: model }))
    expect(unknown.proxy.failure).toBe('The workbench script process ended with the signal unknown.')
  })

  it('names the input type and the seq of the input in the fault', () => {
    const { proxy } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'error', message: 'bug' } }))
    const part = proxy.update.apply(initial, input(7, 'store/clear-field'), context({ store: model }))
    expect(part.fault).toMatchObject({ event: 'store/clear-field', seq: 7 })
  })

  it('gives a taskResult with the fault text for a tasks/result input after the failure', () => {
    const { proxy } = make(() => ({ kind: 'ended', code: null, signal: 'SIGKILL' }))
    proxy.update.apply(initial, input(1), context({ store: model }))
    const result = { ...input(2, 'tasks/result'), payload: { component: C1, seq: 1, result: { title: 'x' } } }
    const part = proxy.update.apply(initial, result, context({ store: model }))
    const message = 'The workbench script process ended with the signal SIGKILL.'
    expect(part.fault).toMatchObject({ event: 'tasks/result', message })
    expect(part.taskResult).toEqual({ seq: 1, component: C1, error: message, cycle: null, made: null })
    expect(part.writes).toEqual([])
  })

  it('gives no taskResult for a tasks/result input with a bad payload after the failure', () => {
    const { proxy } = make(() => ({ kind: 'timed-out' }))
    proxy.update.apply(initial, input(1), context({ store: model }))
    const part = proxy.update.apply(initial, input(2, 'tasks/result'), context({ store: model }))
    expect(part.taskResult).toBeNull()
  })

  it('keeps the fault that the part has, and clears the writes', () => {
    const fault = { script: 'Old', event: 'e', entity: 'x', component: 'y', message: 'old', seq: 1 }
    const write = { type: 'set-field', script: 'Old', payload: { component: C1, field: TITLE, value: 'a' } }
    const withFault = { ...initial, fault } as UpdatePart
    const withWrites = { ...withFault, writes: [write] } as unknown as UpdatePart
    const { proxy } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'error', message: 'bug' } }))
    const same = proxy.update.apply(withFault, input(2), context({ store: model }))
    expect(same).toBe(withFault)
    const cleared = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'error', message: 'bug' } }))
    const part = cleared.proxy.update.apply(withWrites, input(2), context({ store: model }))
    expect(part.fault).toBe(fault)
    expect(part.writes).toEqual([])
  })

  it('sends no part of the byte index when the joined state has none', () => {
    const { proxy, requests } = make(() => ({ kind: 'timed-out' }), 'bytes')
    proxy.update.apply(initial, input(2), context({ store: model }))
    expect(Object.keys(requests[0]?.state ?? {})).toEqual(['store'])
  })

  it('gives each call its own ID', () => {
    const { proxy, requests } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } }))
    proxy.update.apply(initial, input(2), context({ store: model }))
    proxy.update.apply(initial, input(3), context({ store: model }))
    expect(requests.map((request) => request.id)).toEqual([1, 2])
  })

  it('goes down with the type of an unknown answer', () => {
    const { proxy } = make((request) => ({ kind: 'reply', reply: { id: request.id, type: 'weird' } as never }))
    proxy.update.apply(initial, input(2), context({ store: model }))
    expect(proxy.failure).toBe('The workbench script process gave the answer weird.')
  })

  it('refuses an input that is older than the highest seq, and not an input with the highest seq', () => {
    const replies: HostReply['type'][] = ['same', 'same', 'error']
    const { proxy } = make((request) => ({
      kind: 'reply',
      reply: { id: request.id, type: replies.shift() ?? 'error', message: 'bug' } as HostReply,
    }))
    proxy.update.apply(initial, input(9), context({ store: model }))
    proxy.update.apply(initial, input(4), context({ store: model }))
    proxy.update.apply(initial, input(5), context({ store: model }))
    expect(proxy.state).toBe('down')
    expect(() => proxy.update.apply(initial, input(7), context({ store: model }))).toThrow(InputRefusedError)
    expect(proxy.update.apply(initial, input(9), context({ store: model })).fault).not.toBeNull()
  })

  it('gives the kept part of the answer same for the same input, after the failure', () => {
    const replies: HostReply['type'][] = ['same', 'error']
    const { proxy } = make((request) => ({
      kind: 'reply',
      reply: { id: request.id, type: replies.shift() ?? 'error', message: 'bug' } as HostReply,
    }))
    const first = input(2)
    expect(proxy.update.apply(initial, first, context({ store: model }))).toBe(initial)
    proxy.update.apply(initial, input(3), context({ store: model }))
    expect(proxy.update.apply(initial, first, context({ store: model }))).toBe(initial)
  })
})

const rename = (title: string) => storeInputs('store').setField({ component: C1, field: TITLE, value: title })

const renamesOf = (request: ApplyRequest): number => {
  const fields = request.state.store.entities[0]?.components[0]?.fields ?? {}
  return (fields[RENAMES] as number | undefined) ?? 0
}

describe('the down policy with a real hub', () => {
  /**
   * The result of a call that fails, or `undefined` for a call that the fake process answers.
   */
  type Failing = (request: ApplyRequest, calls: readonly number[]) => CallResult<HostReply> | undefined

  /**
   * A fake process: each rename adds 1 to `renames`. By default, the input 8 times out.
   */
  const open = (failing: Failing = (request) => (request.input.seq === 8 ? { kind: 'timed-out' } : undefined)) => {
    const calls: number[] = []
    const downs: string[] = []
    const store = createStore({ model })
    const proxy = createUpdateProxy({
      initial,
      inputs: INPUTS,
      callTimeoutMs: 1000,
      call: (request) => {
        calls.push(request.input.seq)
        const failed = failing(request, calls)
        if (failed !== undefined) {
          return failed
        }
        if (request.input.type === 'update/start') {
          return { kind: 'reply', reply: { id: request.id, type: 'part', part: { ...request.part, begun: true } } }
        }
        if (request.input.type === 'store/set-field') {
          const write = {
            type: 'set-field' as const,
            payload: { component: C1, field: RENAMES, value: renamesOf(request) + 1 },
            script: 'AppBar',
          }
          return { kind: 'reply', reply: { id: request.id, type: 'part', part: { ...request.part, writes: [write] } } }
        }
        return { kind: 'reply', reply: { id: request.id, type: 'same' } }
      },
      onDown: (message) => downs.push(message),
    })
    const hub = createHub({ subsystems: [proxy.update, createWritesStore(store)], checkpointInterval: 1000 })
    const port = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    const fields = () => (hub.read().store as Model).entities[0]?.components[0]?.fields ?? {}
    const part = () => hub.read()[UPDATE_ID] as UpdatePart
    return { hub, port, proxy, calls, downs, fields, part }
  }

  /**
   * The history: start (1), T2 to T7 (2 to 7), then T8 (the failure) and T9.
   */
  const history = async () => {
    const run = open()
    await run.port.submit({ type: 'update/start', payload: null })
    for (let n = 2; n <= 9; n++) {
      const result = await run.port.submit(rename(`T${n}`))
      expect(result).toEqual({ ok: true, seq: n })
    }
    return run
  }

  it('holds the scripts after the failure and refuses a custom event and a resume', async () => {
    const run = await history()
    expect(run.proxy.state).toBe('down')
    expect(run.calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(run.fields()).toMatchObject({ [TITLE]: 'T9', [RENAMES]: 6 })
    expect(run.part().fault).toMatchObject({ script: 'workbench scripts', entity: '', component: '' })
    expect(run.part().writes).toEqual([])
    const refusal = { ok: false, reason: 'invalid', problems: [{ message: NOT_RUNNING }] }
    expect(await run.port.submit({ type: 'update/send', payload: { component: C1, name: 'reset' } })).toEqual(refusal)
    expect(await run.port.submit({ type: 'update/resume', payload: null })).toEqual(refusal)
    expect(run.hub.record().at(-1)?.seq).toBe(9)
  })

  it('gives the kept answers after a rewind, before and after the failure', async () => {
    const run = await history()
    const callsBefore = run.calls.length

    expect(await run.port.submit(hubInputs.rewind(3))).toMatchObject({ ok: true })
    expect(run.fields()).toMatchObject({ [TITLE]: 'T3', [RENAMES]: 2 })
    expect(run.part().fault).toBeNull()
    expect(run.calls).toHaveLength(callsBefore)

    expect(await run.port.submit(hubInputs.rewind(8))).toMatchObject({ ok: true })
    expect(run.fields()).toMatchObject({ [TITLE]: 'T8', [RENAMES]: 6 })
    expect(run.part().fault).toMatchObject({ script: 'workbench scripts', message: run.proxy.failure })
    expect(run.calls).toHaveLength(callsBefore)
  })

  const failures: [string, (id: number) => CallResult<HostReply>][] = [
    ['the process ended', () => ({ kind: 'ended', code: 3, signal: null })],
    ['the answer is error', (id) => ({ kind: 'reply', reply: { id, type: 'error', message: 'bug' } })],
    ['the answer is unknown', (id) => ({ kind: 'reply', reply: { id, type: 'bogus' } as never })],
  ]

  it.each(failures)('gives the kept answers after a failure during a replay: %s', async (_name, failure) => {
    const run = open((request, calls) =>
      request.input.seq === 3 && calls.filter((seq) => seq === 3).length === 2 ? failure(request.id) : undefined,
    )
    const parts = new Map<number, UpdatePart>()
    await run.port.submit({ type: 'update/start', payload: null })
    for (let n = 2; n <= 5; n++) {
      expect(await run.port.submit(rename(`T${n}`))).toEqual({ ok: true, seq: n })
      parts.set(n, run.part())
    }

    expect(await run.port.submit(hubInputs.rewind(4))).toMatchObject({ ok: true })
    expect(run.fields()).toMatchObject({ [TITLE]: 'T4', [RENAMES]: 3 })
    expect(run.part()).toEqual(parts.get(4))
    expect(run.downs).toHaveLength(1)
    const callsBefore = run.calls.length

    expect(await run.port.submit(hubInputs.rewind(3))).toMatchObject({ ok: true })
    expect(run.fields()).toMatchObject({ [TITLE]: 'T3', [RENAMES]: 2 })
    expect(run.part()).toEqual(parts.get(3))
    expect(run.part().fault).toBeNull()
    expect(run.calls).toHaveLength(callsBefore)
  })

  it('throws for a replayed input with no kept answer', async () => {
    const run = await history()
    const stranger = { seq: 3, source: 'input', type: 'store/set-field', payload: null }
    const joined = { store: run.hub.read().store }
    let thrown: unknown
    try {
      run.proxy.update.apply(run.part(), stranger, context(joined))
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(InputRefusedError)
    expect((thrown as InputRefusedError).problems).toEqual([{ message: NOT_RUNNING }])
  })
})

describe('switchAt', () => {
  const RELOAD = 'update/reload'
  const restartedText = (seq: number) =>
    `The workbench script process started again. The input ${String(seq)} has no kept answer.`
  const reloadedPart: UpdatePart = { ...initial, version: 2, digest: 'two' }

  type Answer = (request: ApplyRequest) => CallResult<HostReply>
  const same: Answer = (request) => ({ kind: 'reply', reply: { id: request.id, type: 'same' } })
  const part: Answer = (request) => ({ kind: 'reply', reply: { id: request.id, type: 'part', part: reloadedPart } })

  const open = (answer: Answer = part, extra: Partial<Parameters<typeof createUpdateProxy>[0]> = {}) => {
    const old: number[] = []
    const next: number[] = []
    const switches: number[] = []
    const proxy = createUpdateProxy({
      initial,
      inputs: INPUTS,
      callTimeoutMs: 1000,
      call: (request) => {
        old.push(request.input.seq)
        return same(request)
      },
      ...extra,
    })
    const prepare = () =>
      proxy.switchAt(
        (request) => {
          next.push(request.input.seq)
          return answer(request)
        },
        () => switches.push(next.length),
      )
    const apply = (one: RecordedInput) => proxy.update.apply(initial, one, context({ store: model }))
    return { proxy, old, next, switches, prepare, apply }
  }

  const problemsOf = (run: () => unknown): readonly InputProblem[] => {
    try {
      run()
    } catch (error) {
      expect(error).toBeInstanceOf(InputRefusedError)
      return (error as InputRefusedError).problems
    }
    throw new Error('The input was not refused.')
  }

  it('sends each input before the next update/reload to the old call', () => {
    const run = open()
    run.apply(input(1))
    run.prepare()
    run.apply(input(2))
    expect(run.old).toEqual([1, 2])
    expect(run.next).toEqual([])
    expect(run.switches).toEqual([])
  })

  it('sends the reload and each later input to the new call after a part', () => {
    const run = open()
    run.prepare()
    expect(run.apply(input(1, RELOAD))).toBe(reloadedPart)
    run.apply(input(2))
    expect(run.old).toEqual([])
    expect(run.next).toEqual([1, 2])
    expect(run.switches).toEqual([1])
  })

  it('keeps the old call and refuses the reload with the problems of a refusal', () => {
    const problems = [{ message: 'no.' }]
    const refusals: (readonly InputProblem[])[] = []
    const run = open((request) => ({ kind: 'reply', reply: { id: request.id, type: 'refused', problems } }), {
      onRefused: (_input, found) => refusals.push(found),
    })
    run.prepare()
    expect(problemsOf(() => run.apply(input(1, RELOAD)))).toEqual(problems)
    run.apply(input(2, RELOAD))
    expect(run.old).toEqual([2])
    expect(run.switches).toEqual([])
    expect(refusals).toEqual([problems])
    expect(run.proxy.state).toBe('running')
  })

  const failures: [string, Answer, string][] = [
    ['does not answer', () => ({ kind: 'timed-out' }), 'The workbench script process did not answer in 1 second.'],
    [
      'ended',
      () => ({ kind: 'ended', code: 3, signal: null }),
      'The workbench script process ended with the exit code 3.',
    ],
    [
      'gives an error',
      (request) => ({ kind: 'reply', reply: { id: request.id, type: 'error', message: 'bug' } }),
      'bug',
    ],
  ]

  it.each(failures)('keeps the old call and stays up when the new process %s', (_name, answer, message) => {
    const run = open(answer)
    run.prepare()
    expect(problemsOf(() => run.apply(input(1, RELOAD)))).toEqual([{ message }])
    expect(run.proxy.state).toBe('running')
    run.apply(input(2))
    expect(run.old).toEqual([2])
  })

  it('does not switch after the cancel of switchAt', () => {
    const run = open()
    const cancel = run.prepare()
    cancel()
    run.apply(input(1, RELOAD))
    expect(run.old).toEqual([1])
    expect(run.next).toEqual([])
  })

  it('sends a replayed reload to the old call', () => {
    const run = open()
    const earlier = input(1, RELOAD)
    run.apply(earlier)
    run.apply(input(2))
    run.prepare()
    run.apply(earlier)
    expect(run.old).toEqual([1, 2, 1])
    expect(run.next).toEqual([])
  })

  it('gives the kept answer for a replayed input from before the switch', () => {
    const run = open()
    const first = input(1)
    const kept = run.apply(first)
    run.prepare()
    run.apply(input(2, RELOAD))
    expect(run.apply(first)).toBe(kept)
    expect(run.next).toEqual([2])
    expect(run.old).toEqual([1])
  })

  it('refuses a replayed input from before the switch with no kept answer', () => {
    const run = open()
    run.prepare()
    run.apply(input(5, RELOAD))
    expect(problemsOf(() => run.apply(input(3)))).toEqual([{ message: restartedText(3) }])
    expect(run.next).toEqual([5])
  })

  it('calls the new process again for a replay of the reload of the switch', () => {
    const run = open()
    run.prepare()
    const reload = input(2, RELOAD)
    run.apply(reload)
    run.apply(reload)
    expect(run.next).toEqual([2, 2])
  })
})
