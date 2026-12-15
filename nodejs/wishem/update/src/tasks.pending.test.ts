import { createTime } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_RESULT, TASKS_STOP, UPDATE_SEND, UPDATE_START } from './names.js'
import type { TaskEntry, TasksPart, UpdatePart } from './part.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner, type TaskExecutor, type TaskRequest } from './task-runner.js'
import { createTasks } from './tasks.js'
import { UPDATE_ID, createUpdateSubsystem, createWritesStore } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const STAGE = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const ROUND = 'fld_22222222-2222-4222-8222-222222222222'
const SEEN = 'fld_33333333-3333-4333-8333-333333333333'
const NEXT = 'fld_44444444-4444-4444-8444-444444444444'
const NEXT2 = 'fld_66666666-6666-4666-8666-666666666666'
const A = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const C = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const D = 'c_dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const LEAF = 'ct_22222222-2222-4222-8222-222222222222'
const LEAF_IMAGE = 'fld_55555555-5555-4555-8555-555555555555'
const L = 'c_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

const definition = () => ({
  id: STAGE,
  label: 'Stage',
  fields: [
    { id: IMAGE, label: 'image', type: 'string' as const },
    { id: ROUND, label: 'round', type: 'number' as const },
    { id: SEEN, label: 'seen', type: 'number' as const },
    {
      id: NEXT,
      label: 'next',
      type: 'component' as const,
      requires: [
        { name: 'image', type: 'string' as const },
        { name: 'round', type: 'number' as const },
      ],
    },
    { id: NEXT2, label: 'next2', type: 'component' as const, requires: [{ name: 'image', type: 'string' as const }] },
  ],
})

const stage = (id: string) => ({
  id,
  type: STAGE,
  enabled: true,
  fields: { [IMAGE]: 'old', [ROUND]: 0, [SEEN]: 0 },
})

const workbench = (): Model => ({
  definitions: [
    definition(),
    { id: LEAF, label: 'Leaf', fields: [{ id: LEAF_IMAGE, label: 'image', type: 'string' as const }] },
  ],
  entities: [
    ...[A, B, C, D].map((id) => ({ id: `e_${id.slice(2)}`, enabled: true, components: [stage(id)] })),
    {
      id: `e_${L.slice(2)}`,
      enabled: true,
      components: [{ id: L, type: LEAF, enabled: true, fields: { [LEAF_IMAGE]: 'old' } }],
    },
  ],
  assets: [],
})

const scriptsOf = (): LoadedScript[] => [
  {
    name: 'Stage',
    code: '',
    componentType: STAGE,
    props: { image: IMAGE, round: ROUND, seen: SEEN, next: NEXT, next2: NEXT2 },
    handlers: {
      generate: asTask(() => Promise.resolve(undefined)),
      changed: asTask(() => Promise.resolve(undefined)),
      boom: () => {
        throw new Error('boom')
      },
    },
  },
  {
    name: 'Leaf',
    code: '',
    componentType: LEAF,
    props: { image: LEAF_IMAGE },
    handlers: {
      changed: () => {
        throw new Error('leaf boom')
      },
    },
  },
]

/**
 * The references of the model: `[from, field, to]`. They apply before `update/start`, so no mark comes from them.
 */
type Link = readonly [string, typeof NEXT | typeof NEXT2, string]

const open = (options: { links?: readonly Link[]; execute?: TaskExecutor; record?: HubRecord } = {}) => {
  const store = createStore({ model: workbench() })
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts: scriptsOf(), digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({
    subsystems,
    checkpointInterval: 1000,
    ...(options.record === undefined ? {} : { record: options.record }),
  })
  const runner = options.execute === undefined ? undefined : attachTaskRunner(hub, { execute: options.execute })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const field = (component: string, id: string) =>
    (hub.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((candidate) => candidate.id === component)?.fields[id]
  const generate = async (component: string, name = 'generate') => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component, name } })
    return sent.ok ? sent.seq : -1
  }
  const result = (component: string, payload: Record<string, unknown> = {}) =>
    input.submit({ type: TASKS_RESULT, payload: { component, seq: tasks()[component].seq, ...payload } })
  const prepare = async () => {
    for (const [from, fieldId, to] of options.links ?? []) {
      await input.submit(storeInputs().setField({ component: from, field: fieldId, value: to }))
    }
    await input.submit({ type: UPDATE_START })
  }
  return { hub, input, runner, part, tasks, field, generate, result, prepare }
}

/**
 * A to B and C; B and C to D.
 */
const DIAMOND: readonly Link[] = [
  [A, NEXT, B],
  [A, NEXT2, C],
  [B, NEXT, D],
  [C, NEXT, D],
]

const intoBoth = { result: { through: { next: { image: 'a' }, next2: { image: 'a' } } } }
const intoD = (image: string) => ({ result: { through: { next: { image } } } })

/**
 * The diamond until the second path reaches D: D works with the path [A, B, D] and has one pending mark [A, C, D].
 */
const waiting = async (extra: readonly Link[] = []) => {
  const o = open({ links: [...DIAMOND, ...extra] })
  await o.prepare()
  await o.generate(A)
  await o.result(A, intoBoth)
  await o.result(B, intoD('b'))
  await o.result(C, intoD('c'))
  return o
}

/**
 * As `waiting`, then B works again and ends: D has two pending marks, [A, C, D] and then [B, D].
 */
const waitingTwo = async () => {
  const o = await waiting()
  await o.generate(B)
  await o.result(B, intoD('b2'))
  return o
}

const entry = (o: { tasks: () => TasksPart }, id: string): TaskEntry => o.tasks()[id]

describe('the pending mark of a second path', () => {
  it('keeps made of the result at a promotion', async () => {
    const o = await waiting()
    await o.result(D, { result: { image: 'd' } })
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, C, D], outOfDate: false })
    expect(entry(o, D).made).not.toBeNull()
    expect(entry(o, D).made).toBe(o.part().taskResult?.made)
  })

  it('runs D two times with the two paths', async () => {
    const o = open({ links: DIAMOND })
    await o.prepare()
    await o.generate(A)
    await o.result(A, intoBoth)
    expect(o.tasks()[B]).toMatchObject({ status: 'working', path: [A, B] })
    expect(o.tasks()[C]).toMatchObject({ status: 'working', path: [A, C] })
    await o.result(B, intoD('b'))
    const first = entry(o, D)
    expect(first).toMatchObject({ status: 'working', path: [A, B, D], pending: [] })
    await o.result(C, intoD('c'))
    expect(entry(o, D)).toMatchObject({ status: 'working', seq: first.seq, path: [A, B, D] })
    expect(entry(o, D).pending).toMatchObject([{ component: D, path: [A, C, D], event: { type: 'changed' } }])
    expect(o.field(D, IMAGE)).toBe('c')

    const sent = await o.result(D, {})
    expect(sent.ok).toBe(true)
    expect(entry(o, D)).toMatchObject({
      status: 'working',
      seq: sent.ok ? sent.seq : -1,
      path: [A, C, D],
      pending: [],
      error: null,
      cycle: null,
    })
    await o.result(D, {})
    expect(entry(o, D)).toMatchObject({ status: 'idle', path: [A, C, D] })
  })

  it('works in the order: the result ends B and promotes its mark, and a mark of the working D appends', async () => {
    const o = open({
      links: [
        [C, NEXT, B],
        [B, NEXT, D],
      ],
    })
    await o.prepare()
    await o.generate(B)
    await o.generate(D)
    await o.generate(C)
    await o.result(C, intoD('c'))
    expect(entry(o, B).pending).toMatchObject([{ path: [C, B] }])
    const dSeq = entry(o, D).seq

    const sent = await o.result(B, intoD('b'))
    expect(sent.ok).toBe(true)
    expect(entry(o, B)).toMatchObject({
      status: 'working',
      seq: sent.ok ? sent.seq : -1,
      path: [C, B],
      pending: [],
      event: { type: 'changed' },
    })
    expect(entry(o, D)).toMatchObject({ status: 'working', seq: dSeq, path: [D] })
    expect(entry(o, D).pending).toMatchObject([{ path: [B, D] }])
  })

  it('keeps cycle of an entry at a promotion', async () => {
    const o = await waiting([[D, NEXT, A]])
    const sent = await o.result(D, intoD('x'))
    expect(sent.ok).toBe(true)
    const cycle = [A, B, D, A]
    expect(o.part().taskResult).toMatchObject({ component: D, cycle })
    expect(entry(o, A).cycle).toEqual(cycle)
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, C, D], pending: [], error: null, cycle })
  })

  it('starts the pending mark after a result with an error of the task', async () => {
    const o = await waiting()
    const sent = await o.result(D, { error: 'boom' })
    expect(sent.ok).toBe(true)
    expect(o.part().taskResult).toMatchObject({ component: D, error: 'boom' })
    expect(o.hub.record().at(-1)).toMatchObject({ type: TASKS_RESULT, payload: { component: D, error: 'boom' } })
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, C, D], error: null, pending: [] })
  })

  it('starts the pending mark after a result with a write problem, and applies no write', async () => {
    const o = await waiting()
    const writes = o.part().writes
    const sent = await o.result(D, { result: { seen: 6, colour: 'red' } })
    expect(sent.ok).toBe(true)
    expect(o.part().taskResult?.error).toBe('The prop "colour" is not in the prop map.')
    expect(o.field(D, SEEN)).toBe(0)
    expect(o.part().writes).not.toBe(writes)
    expect(o.part().writes).toEqual([])
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, C, D], error: null, pending: [] })
  })

  it('starts the pending mark after a result with a cycle', async () => {
    const o = await waiting([[D, NEXT, A]])
    await o.result(D, intoD('x'))
    expect(o.field(A, IMAGE)).toBe('old')
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, C, D] })
  })

  it('drops pending and starts no task for a result while a fault is held', async () => {
    const o = await waiting()
    await o.generate(A, 'boom')
    expect(o.part().fault).not.toBeNull()
    const sent = await o.result(D, intoD('x'))
    expect(sent.ok).toBe(true)
    expect(entry(o, D)).toMatchObject({
      status: 'failed',
      pending: [],
      error: 'A fault of the script Stage holds the construct.',
    })
    expect(Object.values(o.tasks()).filter((candidate) => candidate.status === 'working')).toEqual([])
    expect(o.part().marks).toEqual([])
  })

  it('starts no task for a result when a handler of a target faults in the same input', async () => {
    const o = await waiting([[D, NEXT2, L]])
    const sent = await o.result(D, { result: { through: { next2: { image: 'x' } } } })
    expect(sent.ok).toBe(true)
    expect(o.part().fault).toMatchObject({ script: 'Leaf', component: L })
    expect(entry(o, D)).toMatchObject({ status: 'idle', pending: [], error: null })
    expect(Object.values(o.tasks()).filter((candidate) => candidate.status === 'working')).toEqual([])
    expect(o.field(L, LEAF_IMAGE)).toBe('x')
  })

  it('drops pending at tasks/stop', async () => {
    const o = await waiting()
    expect((await o.input.submit({ type: TASKS_STOP, payload: { component: D } })).ok).toBe(true)
    expect(entry(o, D)).toMatchObject({ status: 'failed', error: 'The task was stopped.', pending: [] })
  })

  it('drops pending at tasks/interrupt', async () => {
    const o = await waiting()
    const seq = entry(o, D).seq
    expect((await o.input.submit({ type: TASKS_INTERRUPT, payload: { component: D, seq } })).ok).toBe(true)
    expect(entry(o, D)).toMatchObject({ status: 'interrupted', pending: [] })
  })

  it('ignores a mark of a working entry for an input that is not a task result', async () => {
    const o = open()
    await o.prepare()
    await o.generate(A)
    await o.input.submit(storeInputs().setField({ component: A, field: SEEN, value: 4 }))
    expect(entry(o, A)).toMatchObject({ status: 'working', path: [A], pending: [] })
  })
})

describe('two pending marks of a working entry', () => {
  it('keeps the two marks in the order of arrival', async () => {
    const o = await waitingTwo()
    expect(entry(o, D)).toMatchObject({ status: 'working', path: [A, B, D] })
    expect(entry(o, D).pending).toMatchObject([{ path: [A, C, D] }, { path: [B, D] }])
  })

  it('promotes the first mark, keeps the second, and then promotes the second', async () => {
    const o = await waitingTwo()
    const first = await o.result(D, {})
    expect(first.ok).toBe(true)
    expect(entry(o, D)).toMatchObject({
      status: 'working',
      seq: first.ok ? first.seq : -1,
      path: [A, C, D],
      event: { type: 'changed' },
    })
    expect(entry(o, D).pending).toMatchObject([{ path: [B, D] }])
    const second = await o.result(D, {})
    expect(second.ok).toBe(true)
    expect(entry(o, D)).toMatchObject({
      status: 'working',
      seq: second.ok ? second.seq : -1,
      path: [B, D],
      pending: [],
    })
    await o.result(D, {})
    expect(entry(o, D)).toMatchObject({ status: 'idle', path: [B, D], pending: [] })
  })

  it('drops the two marks at tasks/stop', async () => {
    const o = await waitingTwo()
    expect(entry(o, D).pending).toHaveLength(2)
    await o.input.submit({ type: TASKS_STOP, payload: { component: D } })
    expect(entry(o, D)).toMatchObject({ status: 'failed', pending: [] })
  })

  it('drops the two marks at tasks/interrupt', async () => {
    const o = await waitingTwo()
    expect(entry(o, D).pending).toHaveLength(2)
    await o.input.submit({ type: TASKS_INTERRUPT, payload: { component: D, seq: entry(o, D).seq } })
    expect(entry(o, D)).toMatchObject({ status: 'interrupted', pending: [] })
  })

  it('drops the two marks at a result while a fault is held', async () => {
    const o = await waitingTwo()
    await o.generate(A, 'boom')
    expect(o.part().fault).not.toBeNull()
    await o.result(D, intoD('x'))
    expect(entry(o, D)).toMatchObject({ status: 'failed', pending: [] })
    expect(Object.values(o.tasks()).filter((candidate) => candidate.status === 'working')).toEqual([])
  })
})

let probes = 0

/**
 * Resolves when the state satisfies the test after an event. Call it before the action.
 */
const when = (hub: Hub, test: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `pending-probe-${String(probes++)}`, kind: 'output' })
    const stop = probe.subscribe(() => {
      if (test()) {
        stop()
        probe.close()
        resolve()
      }
    })
  })

interface Call {
  readonly request: TaskRequest
  readonly end: (outcome: TaskOutcome) => void
}

/**
 * An executor that holds each task until the test ends it.
 */
const held = () => {
  const calls: Call[] = []
  const waiting: { component: string; count: number; resolve: (call: Call) => void }[] = []
  const callsOf = (component: string) => calls.filter((call) => call.request.component === component)
  const execute: TaskExecutor = (request) =>
    new Promise<TaskOutcome>((resolve) => {
      calls.push({ request, end: resolve })
      for (const waiter of waiting.filter((item) => callsOf(item.component).length >= item.count)) {
        waiting.splice(waiting.indexOf(waiter), 1)
        waiter.resolve(callsOf(waiter.component)[waiter.count - 1])
      }
    })
  /**
   * Resolves with the nth call of the component, when it exists.
   */
  const call = (component: string, count: number): Promise<Call> => {
    const existing = callsOf(component)[count - 1] as Call | undefined
    return existing === undefined ?
        new Promise((resolve) => waiting.push({ component, count, resolve }))
      : Promise.resolve(existing)
  }
  return { calls, callsOf, execute, call }
}

describe('the runner and the pending mark', () => {
  /**
   * The diamond with the executor: D#1 works, and D has one pending mark.
   */
  const running = async () => {
    const h = held()
    const o = open({ links: DIAMOND, execute: h.execute })
    await o.prepare()
    const a = h.call(A, 1)
    await o.generate(A)
    ;(await a).end({ result: intoBoth.result })
    const b = await h.call(B, 1)
    const c = await h.call(C, 1)
    const d = h.call(D, 1)
    b.end({ result: intoD('b').result })
    const first = await d
    const queued = when(o.hub, () => o.tasks()[D].pending.length === 1)
    c.end({ result: intoD('c').result })
    await queued
    return { h, o, first }
  }

  it('runs D two times with the two paths, and each service once', async () => {
    const { h, o, first } = await running()
    try {
      expect(h.callsOf(D)).toHaveLength(1)
      const second = h.call(D, 2)
      first.end({ result: { seen: 5 } })
      const call = await second
      expect(h.callsOf(D).map((item) => item.request.mark.path)).toEqual([
        [A, B, D],
        [A, C, D],
      ])
      const done = when(o.hub, () => o.tasks()[D].status === 'idle')
      call.end({ result: undefined })
      await done
      expect(h.callsOf(D)).toHaveLength(2)
      expect(h.calls).toHaveLength(5)
    } finally {
      o.runner?.close()
    }
  })

  it('gives a promoted task the state of the promotion input, and the event and the props of the mark', async () => {
    const { h, o, first } = await running()
    try {
      const second = h.call(D, 2)
      first.end({ result: { seen: 5 } })
      const { request } = await second
      expect(request.mark.event).toMatchObject({ type: 'changed', props: ['image'] })
      expect(request.mark.props).toMatchObject({ seen: 0, image: 'c' })
      const store = request.state.store as Model
      const seen = store.entities.flatMap((entity) => entity.components).find((item) => item.id === D)?.fields[SEEN]
      expect(seen).toBe(5)
    } finally {
      o.runner?.close()
    }
  })

  it('runs D three times in the order of the marks', async () => {
    const { h, o, first } = await running()
    try {
      await o.generate(B)
      const b = await h.call(B, 2)
      const queued = when(o.hub, () => o.tasks()[D].pending.length === 2)
      b.end({ result: intoD('b2').result })
      await queued
      const second = h.call(D, 2)
      first.end({ result: undefined })
      const call2 = await second
      expect(call2.request.mark.path).toEqual([A, C, D])
      expect(o.tasks()[D].pending).toMatchObject([{ path: [B, D] }])
      const third = h.call(D, 3)
      call2.end({ result: undefined })
      const call3 = await third
      expect(call3.request.mark.path).toEqual([B, D])
      expect(call3.request.mark.props).toMatchObject({ image: 'b2' })
      expect(o.tasks()[D].pending).toEqual([])
    } finally {
      o.runner?.close()
    }
  })

  it('starts no task for D after tasks/stop, and aborts the run', async () => {
    const { h, o, first } = await running()
    try {
      const sent = await o.input.submit({ type: TASKS_STOP, payload: { component: D } })
      expect(sent.ok).toBe(true)
      expect(o.tasks()[D]).toMatchObject({ status: 'failed', pending: [] })
      expect(first.request.mark.path).toEqual([A, B, D])
      expect(h.callsOf(D)).toHaveLength(1)
    } finally {
      o.runner?.close()
    }
  })

  it('starts no task for D after tasks/interrupt', async () => {
    const { h, o } = await running()
    try {
      const sent = await o.input.submit({
        type: TASKS_INTERRUPT,
        payload: { component: D, seq: o.tasks()[D].seq },
      })
      expect(sent.ok).toBe(true)
      expect(o.tasks()[D]).toMatchObject({ status: 'interrupted', pending: [] })
      expect(h.callsOf(D)).toHaveLength(1)
    } finally {
      o.runner?.close()
    }
  })
})
