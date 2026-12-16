import { TIME_ID, createTime } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT, UPDATE_RESUME } from './names.js'
import type { TasksPart, UpdatePart } from './part.js'
import { createTasks } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdateSubsystem, createWritesStore } from './update.js'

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
const X = 'c_dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const ASSET = 'c_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const P = 'c_ffffffff-ffff-4fff-8fff-ffffffffffff'
const LEAF = 'ct_22222222-2222-4222-8222-222222222222'
const LEAF_IMAGE = 'fld_55555555-5555-4555-8555-555555555555'
const NEXT2 = 'fld_66666666-6666-4666-8666-666666666666'
const L = 'c_99999999-9999-4999-8999-999999999999'

const leafDefinition = () => ({
  id: LEAF,
  label: 'Leaf',
  fields: [{ id: LEAF_IMAGE, label: 'image', type: 'string' as const }],
})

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

const stage = (id: string, next?: string, enabled = true) => ({
  id,
  type: STAGE,
  enabled,
  fields: { [IMAGE]: 'old', [ROUND]: 0, [SEEN]: 0, ...(next === undefined ? {} : { [NEXT]: next }) },
})

const leaf = (id: string) => ({ id, type: LEAF, enabled: true, fields: { [LEAF_IMAGE]: 'old' } })

const owner = (id: string, components: (ReturnType<typeof stage> | ReturnType<typeof leaf>)[]) => ({
  id,
  enabled: true,
  components,
})

const workbench = (): Model => ({
  definitions: [definition(), leafDefinition()],
  entities: [
    owner('e_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', [stage(A, B)]),
    owner('e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', [stage(B, C)]),
    owner('e_cccccccc-cccc-4ccc-8ccc-cccccccccccc', [stage(C)]),
    owner('e_dddddddd-dddd-4ddd-8ddd-dddddddddddd', [stage(X, undefined, false)]),
    owner('e_99999999-9999-4999-8999-999999999999', [leaf(L)]),
  ],
  assets: [owner('a_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', [stage(ASSET)])],
})

const product = (): Model => ({
  definitions: [definition()],
  entities: [owner('e_ffffffff-ffff-4fff-8fff-ffffffffffff', [stage(P)])],
  assets: [],
})

const open = (
  handlers: LoadedScript['handlers'],
  invalidReference?: 'refuse',
  leafChanged: Handler<Record<string, PropValue>> = () => undefined,
  record?: HubRecord,
) => {
  const store = createStore({ model: workbench() })
  const productStore = createStore({ id: 'product', model: product() })
  const scripts: LoadedScript[] = [
    {
      name: 'Stage',
      code: '',
      componentType: STAGE,
      props: { image: IMAGE, round: ROUND, seen: SEEN, next: NEXT, next2: NEXT2 },
      handlers: { generate: asTask(() => Promise.resolve(undefined)), ...handlers },
    },
    { name: 'Leaf', code: '', componentType: LEAF, props: { image: LEAF_IMAGE }, handlers: { changed: leafChanged } },
  ]
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    targets: [productStore],
    ...(invalidReference === undefined ? {} : { invalidReference }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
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
  const generate = async (component: string) => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component, name: 'generate' } })
    return sent.ok ? sent.seq : -1
  }
  const result = (component: string, seq: number, payload: Record<string, unknown> = {}) =>
    input.submit({ type: TASKS_RESULT, payload: { component, seq, ...payload } })
  const begin = async () => {
    await input.submit({ type: UPDATE_START })
  }
  return { hub, input, part, tasks, field, generate, result, begin }
}

const through = (value: Record<string, unknown>) => ({ result: { through: { next: value } } })

describe('changed from a task result', () => {
  it('gives a task target a mark with the event, the seq of the result, and the path', async () => {
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) })
    await o.begin()
    await o.generate(A)
    const seq = o.tasks()[A].seq
    const sent = await o.result(A, seq, through({ round: 3, image: 'new' }))
    expect(sent.ok).toBe(true)
    const resultSeq = sent.ok ? sent.seq : -1
    expect(o.part().marks).toMatchObject([
      { component: B, event: { type: 'changed', props: ['image', 'round'] }, seq: resultSeq, path: [A, B] },
    ])
    expect(o.tasks()[B]).toMatchObject({ status: 'working', seq: resultSeq, path: [A, B] })
    expect(o.tasks()[A]).toMatchObject({ status: 'idle', path: [A] })
  })

  it('runs a pure handler of the target', async () => {
    const o = open({ changed: () => ({ seen: 1 }) })
    await o.begin()
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, through({ image: 'new' }))
    expect(o.field(B, IMAGE)).toBe('new')
    expect(o.field(B, SEEN)).toBe(1)
    expect(o.part().writes).toHaveLength(2)
  })

  it('sends no changed for the same value, and none to the component of the task', async () => {
    const ran: string[] = []
    const o = open({
      changed: () => {
        ran.push('changed')
        return undefined
      },
    })
    await o.begin()
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, { result: { image: 'own', through: { next: { image: 'old' } } } })
    expect(o.field(A, IMAGE)).toBe('own')
    expect(ran).toEqual([])
    expect(o.part().marks).toEqual([])
  })

  it('sends no event to a target in a different store, a disabled component, or a component of an asset', async () => {
    const ran: string[] = []
    const o = open({
      changed: () => {
        ran.push('changed')
        return undefined
      },
    })
    await o.begin()
    for (const target of [P, X, ASSET]) {
      await o.input.submit(storeInputs().setField({ component: A, field: NEXT, value: target }))
      ran.length = 0
      await o.generate(A)
      const sent = await o.result(A, o.tasks()[A].seq, through({ image: `to-${target}` }))
      expect(sent.ok).toBe(true)
      expect(o.tasks()[A].status).toBe('idle')
      expect(ran, target).toEqual([])
      expect(o.part().marks, target).toEqual([])
    }
    expect(o.tasks()[P]).toBeUndefined()
  })

  it('sends no changed to a component that started and then became disabled', async () => {
    const ran: string[] = []
    const o = open({
      changed: () => {
        ran.push('changed')
        return undefined
      },
    })
    await o.begin()
    expect(o.part().started).toContain(B)
    await o.input.submit(storeInputs().setComponentEnabled({ component: B, enabled: false }))
    await o.generate(A)
    const sent = await o.result(A, o.tasks()[A].seq, through({ image: 'new' }))
    expect(sent.ok).toBe(true)
    expect(o.field(B, IMAGE)).toBe('new')
    expect(ran).toEqual([])
    expect(o.part().marks).toEqual([])
  })

  it('keeps the writes of the result and holds the fault when the handler of the target throws', async () => {
    const o = open({
      changed: () => {
        throw new Error('boom')
      },
    })
    await o.begin()
    await o.generate(A)
    const sent = await o.result(A, o.tasks()[A].seq, through({ image: 'new' }))
    expect(sent.ok).toBe(true)
    expect(o.field(B, IMAGE)).toBe('new')
    expect(o.part().fault).toMatchObject({ script: 'Stage', component: B, event: 'changed' })
    expect(o.part().writes).toHaveLength(1)
    expect(o.part().missed?.changed).toEqual({ [B]: ['image'] })
    expect(o.tasks()[A]).toMatchObject({ status: 'idle', error: null })
    expect(o.tasks()[A].made).not.toBeNull()
    expect(o.tasks()[A].made).toEqual(o.part().taskResult?.made)
  })

  describe('an invalid reference in the handler of a target', () => {
    const BAD = 'c_99999999-9999-4999-8999-999999999999'
    const handlers = {
      changed: (_props: unknown, { event }: { event: { type: string; props?: readonly string[] } }) =>
        event.type === 'changed' && event.props?.includes('image') === true ?
          { seen: 1, through: { next: { round: 1 } } }
        : undefined,
    } as LoadedScript['handlers']
    const run = async (mode?: 'refuse') => {
      const o = open(handlers, mode, undefined, undefined)
      await o.begin()
      await o.input.submit(storeInputs().setField({ component: B, field: NEXT, value: BAD }))
      await o.generate(A)
      const before = structuredClone(o.hub.read().store)
      const running = (o.hub.read()[TIME_ID] as { running: boolean }).running
      const sent = await o.result(A, o.tasks()[A].seq, {
        result: { image: 'own', through: { next: { image: 'new' } } },
      })
      return { o, sent, before, running }
    }

    it('fails the task and applies no write under refuse', async () => {
      const { o, sent, before, running } = await run('refuse')
      expect(sent.ok).toBe(true)
      expect(o.hub.read().store).toEqual(before)
      expect(o.field(A, IMAGE)).toBe('old')
      expect(o.field(B, IMAGE)).toBe('old')
      expect(o.part().writes).toEqual([])
      expect(o.part().marks).toEqual([])
      expect(o.tasks()[A].status).toBe('failed')
      expect(o.tasks()[A].error).toMatch(
        new RegExp(`^The script Stage cannot write through the reference "next" of the component ${B}: .+\\.$`),
      )
      expect(o.part().fault).toBeNull()
      expect((o.hub.read()[TIME_ID] as { running: boolean }).running).toBe(running)
    })

    it('gives the same state when a new hub replays the record under refuse', async () => {
      const { o } = await run('refuse')
      const replay = open(handlers, 'refuse', undefined, { start: o.hub.recordStart(), inputs: o.hub.record() })
      expect(replay.hub.read()).toEqual(o.hub.read())
      expect(replay.tasks()[A].status).toBe('failed')
    })

    it('holds the fault and keeps the writes of the result under the hold mode', async () => {
      const { o, sent } = await run()
      expect(sent.ok).toBe(true)
      expect(o.field(A, IMAGE)).toBe('own')
      expect(o.field(B, IMAGE)).toBe('new')
      expect(o.part().fault).toMatchObject({ component: B, reference: 'next' })
      expect(o.tasks()[A]).toMatchObject({ status: 'idle', error: null })
    })
  })

  it('holds the mark as a pending mark of the target when the target task works', async () => {
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) })
    await o.begin()
    await o.generate(A)
    await o.generate(B)
    const before = o.tasks()[B]
    const sent = await o.result(A, o.tasks()[A].seq, through({ image: 'new' }))
    expect(sent.ok).toBe(true)
    expect(o.field(B, IMAGE)).toBe('new')
    expect(o.part().marks).toMatchObject([{ component: B, path: [A, B] }])
    expect(o.tasks()[B]).toEqual({ ...before, pending: o.part().marks })
  })
})

describe('a fault of a target', () => {
  const both = { result: { through: { next: { image: 'new' }, next2: { image: 'leaf' } } } }

  it('holds the writes of the result only, not the writes of the handlers that ran before the fault', async () => {
    const o = open({ changed: () => ({ seen: 1 }) }, undefined, () => {
      throw new Error('boom')
    })
    await o.begin()
    await o.input.submit(storeInputs().setField({ component: A, field: NEXT2, value: L }))
    await o.generate(A)
    const sent = await o.result(A, o.tasks()[A].seq, both)
    expect(sent.ok).toBe(true)
    expect(o.part().fault).toMatchObject({ script: 'Leaf', component: L })
    expect(o.field(B, IMAGE)).toBe('new')
    expect(o.field(B, SEEN)).toBe(0)
    expect(o.part().writes).toHaveLength(2)
  })

  it('starts a new path of the target for a changed that the fault held, at the resume', async () => {
    let fail = true
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) }, undefined, () => {
      if (fail) {
        throw new Error('boom')
      }
      return undefined
    })
    await o.begin()
    await o.input.submit(storeInputs().setField({ component: A, field: NEXT2, value: L }))
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, both)
    expect(o.part().fault).not.toBeNull()
    expect(o.part().missed?.changed[B]).toEqual(['image'])
    expect(o.part().marks).toEqual([])
    fail = false
    const resumed = await o.input.submit({ type: UPDATE_RESUME })
    expect(resumed.ok).toBe(true)
    expect(o.part().fault).toBeNull()
    expect(o.part().marks).toMatchObject([{ component: B, event: { type: 'changed' }, path: [B] }])
    expect(o.tasks()[B]).toMatchObject({ status: 'working', path: [B] })
  })
})

describe('the path', () => {
  it('is the component for a mark that is not from a task result', async () => {
    const o = open({})
    await o.begin()
    await o.generate(A)
    expect(o.part().marks).toMatchObject([{ component: A, path: [A] }])
    expect(o.tasks()[A].path).toEqual([A])
  })

  it('grows along a chain of three', async () => {
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) })
    await o.begin()
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, { path: [A], ...through({ round: 1 }) })
    expect(o.tasks()[B].path).toEqual([A, B])
    await o.result(B, o.tasks()[B].seq, { path: [A, B], ...through({ round: 2 }) })
    expect(o.tasks()[C].path).toEqual([A, B, C])
    expect(o.tasks()[B].status).toBe('idle')
  })

  it('uses the path of the entry when the result has no path', async () => {
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) })
    await o.begin()
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, through({ round: 1 }))
    expect((await o.result(B, o.tasks()[B].seq, through({ round: 2 }))).ok).toBe(true)
    expect(o.tasks()[C].path).toEqual([A, B, C])
  })

  it('refuses a result with a different path, and changes no field', async () => {
    const o = open({ changed: asTask(() => Promise.resolve(undefined)) })
    await o.begin()
    await o.generate(A)
    await o.result(A, o.tasks()[A].seq, through({ round: 1 }))
    const count = o.hub.record().length
    const sent = await o.result(B, o.tasks()[B].seq, { path: [B], result: { seen: 9 } })
    expect(sent).toMatchObject({ ok: false, reason: 'invalid' })
    expect(!sent.ok && sent.problems.map((problem) => problem.message)).toEqual([
      `The path of the task result of the component ${B} is not the path of its task.`,
    ])
    expect(o.field(B, SEEN)).toBe(0)
    expect(o.tasks()[B].status).toBe('working')
    expect(o.hub.record()).toHaveLength(count)
  })
})
