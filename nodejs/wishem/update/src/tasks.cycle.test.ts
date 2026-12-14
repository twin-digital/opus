import { TIME_ID, createTime } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import {
  createHub,
  type ApplyContext,
  type HubRecord,
  type ModelSubsystem,
  type RecordedInput,
} from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT, UPDATE_SEND, UPDATE_START } from './names.js'
import type { TaskEntry, TasksPart, UpdatePart } from './part.js'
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
const A = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const C = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'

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
  ],
})

const stage = (id: string, next?: string) => ({
  id,
  type: STAGE,
  enabled: true,
  fields: { [IMAGE]: 'old', [ROUND]: 0, [SEEN]: 0, ...(next === undefined ? {} : { [NEXT]: next }) },
})

const workbench = (): Model => ({
  definitions: [definition()],
  entities: [
    { id: 'e_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', enabled: true, components: [stage(A, B)] },
    { id: 'e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', enabled: true, components: [stage(B, C)] },
    { id: 'e_cccccccc-cccc-4ccc-8ccc-cccccccccccc', enabled: true, components: [stage(C)] },
  ],
  assets: [],
})

const open = (record?: HubRecord) => {
  const store = createStore({ model: workbench() })
  const scripts: LoadedScript[] = [
    {
      name: 'Stage',
      code: '',
      componentType: STAGE,
      props: { image: IMAGE, round: ROUND, seen: SEEN, next: NEXT },
      handlers: {
        generate: asTask(() => Promise.resolve(undefined)),
        changed: asTask(() => Promise.resolve(undefined)),
      },
    },
  ]
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const field = (component: string, id: string) =>
    (hub.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .find((candidate) => candidate.id === component)?.fields[id]
  const link = (component: string, target: string) =>
    input.submit(storeInputs().setField({ component, field: NEXT, value: target }))
  const generate = async (component: string) => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component, name: 'generate' } })
    return sent.ok ? sent.seq : -1
  }
  const result = (component: string, payload: Record<string, unknown> = {}) =>
    input.submit({ type: TASKS_RESULT, payload: { component, seq: tasks()[component].seq, ...payload } })
  const begin = async () => {
    await input.submit({ type: UPDATE_START })
  }
  return { hub, input, part, tasks, field, link, generate, result, begin }
}

const through = (value: Record<string, unknown>, own: Record<string, unknown> = {}) => ({
  result: { ...own, through: { next: value } },
})

const cycleText = (ids: readonly string[]) =>
  `The write through the reference "next" enters a cycle: ${ids.join(' -> ')}.`

/**
 * A cycle of two: `next` of A is B, `next` of B is A, and the result of A wrote into B.
 */
const cycleOfTwo = async () => {
  const o = open()
  await o.link(B, A)
  await o.begin()
  await o.generate(A)
  await o.result(A, through({ round: 3 }))
  expect(o.tasks()[B]).toMatchObject({ status: 'working', path: [A, B] })
  return o
}

describe('the refusal of a cycle', () => {
  it('fails the task, applies no write, and shows the cycle in both entries (a cycle of two)', async () => {
    const o = await cycleOfTwo()
    const time = (o.hub.read()[TIME_ID] as { running: boolean }).running
    const sent = await o.result(B, through({ round: 3 }, { seen: 2 }))
    expect(sent.ok).toBe(true)
    expect(o.field(B, SEEN)).toBe(0)
    expect(o.field(A, ROUND)).toBe(0)
    expect(o.part().writes).toEqual([])
    expect(o.part().marks).toEqual([])
    expect(o.part().fault).toBeNull()
    expect((o.hub.read()[TIME_ID] as { running: boolean }).running).toBe(time)
    expect(o.part().taskResult).toMatchObject({ component: B, error: cycleText([A, B, A]), cycle: [A, B, A] })
    expect(o.tasks()[B]).toMatchObject({ status: 'failed', error: cycleText([A, B, A]), cycle: [A, B, A] })
    expect(o.tasks()[A]).toMatchObject({ status: 'idle', error: null, cycle: [A, B, A] })
  })

  it('keeps made of the entry whose later result enters a cycle', async () => {
    const o = await cycleOfTwo()
    await o.result(B, {})
    const made = o.tasks()[B].made
    expect(made).not.toBeNull()
    await o.generate(A)
    await o.result(A, through({ round: 4 }))
    expect(o.tasks()[B]).toMatchObject({ status: 'working', path: [A, B] })
    await o.result(B, through({ round: 5 }))
    expect(o.tasks()[B]).toMatchObject({ status: 'failed', cycle: [A, B, A] })
    expect(o.tasks()[B].made).toBe(made)
  })

  it('keeps the status of a target that works, and gives it the cycle', async () => {
    const o = await cycleOfTwo()
    await o.generate(A)
    const before = o.tasks()[A]
    expect(before.status).toBe('working')
    await o.result(B, through({ round: 3 }))
    expect(o.tasks()[A]).toEqual({ ...before, cycle: [A, B, A] })
  })

  it('keeps outOfDate of an existing target at a cycle', async () => {
    const o = await cycleOfTwo()
    await o.input.submit(storeInputs().setField({ component: A, field: SEEN, value: 9 }))
    expect(o.tasks()[A].outOfDate).toBe(true)
    await o.result(B, through({ round: 3 }))
    expect(o.tasks()[A].cycle).toEqual([A, B, A])
    expect(o.tasks()[A].outOfDate).toBe(true)
  })

  it('refuses a write into the own component (a cycle of one)', async () => {
    const o = open()
    await o.link(A, A)
    await o.begin()
    await o.generate(A)
    const sent = await o.result(A, through({ round: 1 }, { seen: 4 }))
    expect(sent.ok).toBe(true)
    expect(o.field(A, ROUND)).toBe(0)
    expect(o.field(A, SEEN)).toBe(0)
    expect(o.tasks()[A]).toMatchObject({ status: 'failed', error: cycleText([A, A]), cycle: [A, A] })
  })

  it('refuses a write into a component of a longer path', async () => {
    const o = open()
    await o.link(C, A)
    await o.begin()
    await o.generate(A)
    await o.result(A, through({ round: 1 }))
    await o.result(B, through({ round: 1 }))
    expect(o.tasks()[C].path).toEqual([A, B, C])
    await o.result(C, through({ round: 7 }))
    expect(o.field(A, ROUND)).toBe(0)
    expect(o.tasks()[C]).toMatchObject({ status: 'failed', cycle: [A, B, C, A], error: cycleText([A, B, C, A]) })
    expect(o.tasks()[A].cycle).toEqual([A, B, C, A])
  })

  it('does not refuse a write of the value that the field holds', async () => {
    const o = await cycleOfTwo()
    const sent = await o.result(B, through({ round: 0, image: 'old' }, { seen: 2 }))
    expect(sent.ok).toBe(true)
    expect(o.tasks()[B]).toMatchObject({ status: 'idle', error: null, cycle: null })
    expect(o.field(B, SEEN)).toBe(2)
    expect(o.tasks()[A].cycle).toBeNull()
    expect(o.part().marks).toEqual([])
  })

  it('refuses a result that sets the value of one field and changes a second field', async () => {
    const o = await cycleOfTwo()
    await o.result(B, through({ round: 0, image: 'different' }))
    expect(o.field(A, IMAGE)).toBe('old')
    expect(o.tasks()[B]).toMatchObject({ status: 'failed', cycle: [A, B, A] })
  })

  it('sets cycle to null at the next mark of a component that is not a promotion', async () => {
    const o = await cycleOfTwo()
    await o.result(B, through({ round: 3 }))
    expect(o.tasks()[A].cycle).toEqual([A, B, A])
    expect(o.tasks()[B].cycle).toEqual([A, B, A])
    await o.generate(A)
    expect(o.tasks()[A]).toMatchObject({ status: 'working', cycle: null, path: [A] })
    expect(o.tasks()[B].cycle).toEqual([A, B, A])
    await o.generate(B)
    expect(o.tasks()[B]).toMatchObject({ status: 'working', cycle: null, path: [B] })
  })

  it('keeps cycle through an input that is not a mark', async () => {
    const o = await cycleOfTwo()
    await o.result(B, through({ round: 3 }))
    await o.input.submit(storeInputs().setField({ component: C, field: SEEN, value: 9 }))
    expect(o.tasks()[A].cycle).toEqual([A, B, A])
  })
})

describe('the entry of a target with no entry', () => {
  const outcome = {
    seq: 9,
    component: B,
    error: cycleText([A, B, A]),
    cycle: [A, B, A],
    made: null,
  }
  const context = (update: Partial<UpdatePart>): ApplyContext => ({
    read: () => ({ [UPDATE_ID]: { marks: [], fault: null, version: 3, digest: 'dg', ...update } }),
  })
  const result = (seq: number): RecordedInput =>
    ({ seq, type: TASKS_RESULT, payload: {}, source: 'x', time: 0 }) as unknown as RecordedInput
  const working = (): TaskEntry => ({
    status: 'working',
    entity: 'e_b',
    script: 'Stage',
    event: { type: 'changed', props: ['round'] },
    props: {},
    version: 3,
    digest: 'dg',
    timeLimit: 30,
    seq: 9,
    path: [A, B],
    pending: [],
    cycle: null,
    error: null,
    progress: null,
    made: null,
    outOfDate: false,
  })

  it('gets an entry with each field of the cycle entry', () => {
    const tasks = createTasks({ inputs: [] })
    const next = tasks.apply({ [B]: working() }, result(10), context({ taskResult: outcome }))
    expect(next[A]).toEqual({
      status: 'idle',
      entity: '',
      script: '',
      event: null,
      props: {},
      version: 3,
      digest: 'dg',
      timeLimit: 0,
      seq: 10,
      path: [A],
      pending: [],
      cycle: [A, B, A],
      error: null,
      progress: null,
      made: null,
      outOfDate: false,
    })
    expect(next[B]).toMatchObject({ status: 'failed', cycle: [A, B, A], error: cycleText([A, B, A]) })
  })

  it('keeps the entry of a target that has one', () => {
    const tasks = createTasks({ inputs: [] })
    const own = { ...working(), status: 'idle' as const, seq: 2, path: [A], entity: 'e_own' }
    const next = tasks.apply({ [A]: own, [B]: working() }, result(10), context({ taskResult: outcome }))
    expect(next[A]).toEqual({ ...own, cycle: [A, B, A] })
  })
})
