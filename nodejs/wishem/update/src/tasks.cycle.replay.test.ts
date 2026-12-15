import { createTime } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue, type TaskSignal } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_RESULT, UPDATE_SEND, UPDATE_START } from './names.js'
import type { TasksPart } from './part.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner, type TaskExecutor, type TaskRequest } from './task-runner.js'
import { createTasks } from './tasks.js'
import { createUpdateSubsystem, createWritesStore } from './update.js'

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

const workbench = (): Model => ({
  definitions: [definition()],
  entities: [A, B, C, D].map((id) => ({
    id: `e_${id.slice(2)}`,
    enabled: true,
    components: [{ id, type: STAGE, enabled: true, fields: { [IMAGE]: 'old', [ROUND]: 0, [SEEN]: 0 } }],
  })),
  assets: [],
})

type Link = readonly [string, typeof NEXT | typeof NEXT2, string]

interface Call {
  readonly request: TaskRequest
  readonly signal: TaskSignal
  readonly end: (outcome: TaskOutcome) => void
}

/**
 * An executor that holds each task until the test ends it.
 */
const held = () => {
  const calls: Call[] = []
  const waiting: { component: string; count: number; resolve: (call: Call) => void }[] = []
  const callsOf = (component: string) => calls.filter((call) => call.request.component === component)
  const execute: TaskExecutor = (request, signal) =>
    new Promise<TaskOutcome>((resolve) => {
      calls.push({ request, signal, end: resolve })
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

const open = (links: readonly Link[], record?: HubRecord) => {
  const h = held()
  const store = createStore({ model: workbench() })
  const scripts: LoadedScript[] = [
    {
      name: 'Stage',
      code: '',
      componentType: STAGE,
      props: { image: IMAGE, round: ROUND, seen: SEEN, next: NEXT, next2: NEXT2 },
      handlers: {
        generate: asTask(() => Promise.resolve(undefined)),
        changed: asTask(() => Promise.resolve(undefined)),
      },
    },
  ]
  const update = createUpdateSubsystem({ store, library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }) })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  const runner = attachTaskRunner(hub, { execute: h.execute })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const field = (component: string, id: string) =>
    (hub.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((candidate) => candidate.id === component)?.fields[id]
  const generate = async (component: string) => {
    await input.submit({ type: UPDATE_SEND, payload: { component, name: 'generate' } })
  }
  const prepare = async () => {
    for (const [from, fieldId, to] of links) {
      await input.submit(storeInputs().setField({ component: from, field: fieldId, value: to }))
    }
    await input.submit({ type: UPDATE_START })
  }
  const types = () => hub.record().map((recorded) => recorded.type)
  const recordOf = (): HubRecord => ({ start: hub.recordStart(), inputs: hub.record() })
  const resultSeq = (component: string) =>
    hub.record().find((recorded) => {
      const payload = recorded.payload as { component?: string } | undefined
      return recorded.type === TASKS_RESULT && payload?.component === component
    })?.seq ?? -1
  return { hub, input, runner, h, tasks, field, generate, prepare, types, recordOf, resultSeq }
}

let probes = 0

/**
 * Resolves when the state satisfies the test after an event. Call it before the action.
 */
const when = (hub: Hub, test: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `replay-probe-${String(probes++)}`, kind: 'output' })
    const stop = probe.subscribe(() => {
      if (test()) {
        stop()
        probe.close()
        resolve()
      }
    })
  })

const intoBoth = { through: { next: { image: 'a' }, next2: { image: 'a' } } }
const intoNext = (image: string, round?: number) => ({
  through: { next: { image, ...(round === undefined ? {} : { round }) } },
})

const CYCLE: readonly Link[] = [
  [A, NEXT, B],
  [B, NEXT, A],
]
const DIAMOND: readonly Link[] = [
  [A, NEXT, B],
  [A, NEXT2, C],
  [B, NEXT, D],
  [C, NEXT, D],
]

/**
 * The cycle of two until the result of B is refused.
 */
const cycleOfTwo = async () => {
  const o = open(CYCLE)
  await o.prepare()
  const a = o.h.call(A, 1)
  await o.generate(A)
  ;(await a).end({ result: intoNext('a', 3) })
  const b = await o.h.call(B, 1)
  const failed = when(o.hub, () => o.tasks()[B].status === 'failed')
  b.end({ result: { seen: 2, ...intoNext('b', 4) } })
  await failed
  return o
}

/**
 * The diamond until D works with one pending mark.
 */
const waitingDiamond = async () => {
  const o = open(DIAMOND)
  await o.prepare()
  const a = o.h.call(A, 1)
  await o.generate(A)
  ;(await a).end({ result: intoBoth })
  const b = await o.h.call(B, 1)
  const c = await o.h.call(C, 1)
  const first = o.h.call(D, 1)
  b.end({ result: intoNext('b') })
  const d = await first
  const queued = when(o.hub, () => o.tasks()[D].pending.length === 1)
  c.end({ result: intoNext('c') })
  await queued
  return { o, d }
}

describe('the replay of a refused cycle', () => {
  it('gives an equal part tasks and equal fields in a new hub (a cycle of two), and runs no task', async () => {
    const first = await cycleOfTwo()
    try {
      expect(first.tasks()[A].cycle).toEqual([A, B, A])
      const replay = open([], first.recordOf())
      try {
        expect(replay.tasks()).toEqual(first.tasks())
        expect(replay.hub.read().store).toEqual(first.hub.read().store)
        expect(replay.h.calls).toHaveLength(0)
      } finally {
        replay.runner.close()
      }
    } finally {
      first.runner.close()
    }
  })

  it('gives an equal part tasks and equal fields in a new hub (the diamond), and runs no task', async () => {
    const { o, d } = await waitingDiamond()
    try {
      const second = o.h.call(D, 2)
      d.end({ result: { seen: 1 } })
      const call = await second
      const done = when(o.hub, () => o.tasks()[D].status === 'idle')
      call.end({ result: undefined })
      await done
      expect(o.h.callsOf(D).map((item) => item.request.mark.path)).toEqual([
        [A, B, D],
        [A, C, D],
      ])
      const replay = open([], o.recordOf())
      try {
        expect(replay.tasks()).toEqual(o.tasks())
        expect(replay.hub.read().store).toEqual(o.hub.read().store)
        expect(replay.h.calls).toHaveLength(0)
      } finally {
        replay.runner.close()
      }
    } finally {
      o.runner.close()
    }
  })
})

describe('a rewind after a refused cycle', () => {
  it('restores cycle of A to null, and sends tasks/interrupt for B', async () => {
    const o = await cycleOfTwo()
    try {
      expect(o.tasks()[A].cycle).toEqual([A, B, A])
      await o.input.submit(storeInputs().setField({ component: C, field: SEEN, value: 9 }))
      expect((await o.input.submit(hubInputs.rewind(o.resultSeq(A)))).ok).toBe(true)

      expect(o.tasks()[A]).toMatchObject({ status: 'idle', cycle: null })
      expect(o.field(C, SEEN)).toBe(0)
      expect(o.tasks()[B]).toMatchObject({ status: 'interrupted', path: [A, B], cycle: null })
      expect(o.types().filter((type) => type === TASKS_INTERRUPT)).toHaveLength(1)
      expect(o.hub.record().at(-1)).toMatchObject({ type: TASKS_INTERRUPT, payload: { component: B } })
      expect(o.h.callsOf(A)).toHaveLength(1)
      expect(o.h.callsOf(B)).toHaveLength(1)
    } finally {
      o.runner.close()
    }
  })
})

describe('a rewind with a pending mark', () => {
  /**
   * D works (run 1), and the result of C gives D one pending mark. The result of D gives `seen` 5.
   */
  const queued = async () => {
    const o = open([[C, NEXT, D]])
    await o.prepare()
    const first = o.h.call(D, 1)
    await o.generate(D)
    const d = await first
    const generated = o.h.call(C, 1)
    await o.generate(C)
    const waiting = when(o.hub, () => o.tasks()[D].pending.length === 1)
    ;(await generated).end({ result: intoNext('c') })
    await waiting
    return { o, d, pendingSeq: o.resultSeq(C) }
  }

  it('drops pending, starts no task, and sends tasks/interrupt at a rewind to before the mark of the running task', async () => {
    const { o, d, pendingSeq } = await queued()
    try {
      const second = o.h.call(D, 2)
      d.end({ result: { seen: 5 } })
      const run = await second
      expect(o.field(D, SEEN)).toBe(5)
      expect(o.tasks()[D]).toMatchObject({ status: 'working', path: [C, D], pending: [] })
      const interrupted = when(o.hub, () => o.tasks()[D].status === 'interrupted')

      expect((await o.input.submit(hubInputs.rewind(pendingSeq))).ok).toBe(true)

      expect(o.field(D, SEEN)).toBe(0)
      expect(run.signal.aborted).toBe(true)
      await interrupted
      expect(o.tasks()[D]).toMatchObject({ status: 'interrupted', pending: [] })
      expect(o.hub.record().at(-1)).toMatchObject({ type: TASKS_INTERRUPT, payload: { component: D } })
      expect(o.h.callsOf(D)).toHaveLength(2)
    } finally {
      o.runner.close()
    }
  })

  it('keeps pending at a rewind to after the mark while the run continues, and starts it one time', async () => {
    const { o, d, pendingSeq } = await queued()
    try {
      await o.input.submit(storeInputs().setField({ component: D, field: SEEN, value: 7 }))
      expect(o.field(D, SEEN)).toBe(7)
      const types = o.types().length

      expect((await o.input.submit(hubInputs.rewind(pendingSeq))).ok).toBe(true)

      expect(o.field(D, SEEN)).toBe(0)
      expect(d.signal.aborted).toBe(false)
      expect(o.types().slice(types)).toEqual(['hub/rewind'])
      expect(o.tasks()[D].pending).toMatchObject([{ path: [C, D] }])

      const second = o.h.call(D, 2)
      d.end({ result: { seen: 5 } })
      const run = await second
      expect(run.request.mark.path).toEqual([C, D])
      const done = when(o.hub, () => o.tasks()[D].status === 'idle')
      run.end({ result: undefined })
      await done
      expect(o.h.callsOf(D)).toHaveLength(2)
      expect(o.types().filter((type) => type === TASKS_INTERRUPT)).toEqual([])
    } finally {
      o.runner.close()
    }
  })
})
