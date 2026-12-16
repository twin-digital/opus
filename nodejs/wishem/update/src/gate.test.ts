import { createTime } from '@thrashplay/wishem-clock'
import { createStore, storeInputs, type Model } from '@thrashplay/wishem-core'
import { createHub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { TasksPart, UpdatePart } from './part.js'
import { attachTaskRunner } from './task-runner.js'
import { createTasks } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>
const aTask = () => asTask(() => new Promise(() => undefined))

const PERSON = 'page-1-input'
const RECONCILER = 'reconciler'
const isPerson = (source: string) => source === PERSON
const REFUSAL = 'The script Generate uses a secret. Only an action of a person starts its task.'

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN = 'ct_22222222-2222-4222-8222-222222222222'
const MAKER = 'ct_33333333-3333-4333-8333-333333333333'
const NOTE = 'fld_11111111-1111-4111-8111-111111111111'
const NEXT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'

const note = { id: NOTE, label: 'note', type: 'string' as const }

const model = (): Model => ({
  assets: [],
  definitions: [
    { id: GEN, label: 'Generator', fields: [note] },
    { id: PLAIN, label: 'Plain', fields: [note] },
    {
      id: MAKER,
      label: 'Maker',
      fields: [note, { id: NEXT, label: 'next', type: 'component', requires: [{ name: 'note', type: 'string' }] }],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [NOTE]: 'none' } }],
    },
    {
      id: 'e_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [{ id: C2, type: MAKER, enabled: true, fields: { [NOTE]: 'none', [NEXT]: C1 } }],
    },
    {
      id: 'e_33333333-3333-4333-8333-333333333333',
      enabled: true,
      components: [{ id: C3, type: PLAIN, enabled: true, fields: { [NOTE]: 'none' } }],
    },
  ],
})

interface OpenOptions {
  /**
   * The handlers of the script with the secret.
   */
  handlers?: LoadedScript['handlers']
  gate?: false
  /**
   * The handler `start` of the script with no secret.
   */
  plainStart?: true
  record?: HubRecord
  /**
   * The script with the secret has `model: true` and no secret.
   */
  modelOnly?: true
}

const open = ({ handlers = { run: aTask() }, gate, plainStart, record, modelOnly }: OpenOptions = {}) => {
  const calls: string[] = []
  const scripts: LoadedScript[] = [
    {
      name: 'Generate',
      code: '',
      componentType: GEN,
      props: { note: NOTE },
      ...(modelOnly === true ? { model: true as const } : { secrets: ['pixellab'] }),
      handlers,
    },
    {
      name: 'Plain',
      code: '',
      componentType: PLAIN,
      props: { note: NOTE },
      handlers: { run: aTask(), ...(plainStart === true ? { start: aTask() } : {}) },
    },
    {
      name: 'Maker',
      code: '',
      componentType: MAKER,
      props: { note: NOTE, next: NEXT },
      handlers: { generate: aTask() },
    },
  ]
  const store = createStore({ model: model() })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    ...(gate === false ? {} : { isPerson }),
  })
  const subsystems: ModelSubsystem[] = [createTime(), update, wrapped, createTasks({ inputs: update.inputs })]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  attachTaskRunner(hub, {
    execute: (request) => {
      calls.push(request.component)
      return new Promise(() => undefined)
    },
    setTimer: () => () => undefined,
  })
  const person = hub.attach({ id: PERSON, kind: 'input' })
  const reconciler = hub.attach({ id: RECONCILER, kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const marked = () => Object.keys(tasks()).sort()
  const send = (port: typeof person, component: string, name = 'run') =>
    port.submit({ type: UPDATE_SEND, payload: { component, name } })
  const begin = () => person.submit({ type: UPDATE_START })
  return { hub, calls, person, reconciler, part, tasks, marked, send, begin }
}

describe('a script with a secret gets a task only from an action of a person', () => {
  it('accepts the send of a person and holds one mark', async () => {
    const o = open()
    await o.begin()
    expect(await o.send(o.person, C1)).toMatchObject({ ok: true })
    expect(o.part().marks).toMatchObject([{ component: C1, script: 'Generate' }])
  })

  it('refuses the send of a source that is not a person', async () => {
    const o = open()
    await o.begin()
    expect(await o.send(o.reconciler, C1)).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ message: REFUSAL }],
    })
    expect(o.part().marks).toEqual([])
    expect(o.marked()).not.toContain(C1)
  })

  it('accepts the send of each source to a pure handler', async () => {
    const o = open({ handlers: { reset: () => ({ note: 'reset' }) } })
    await o.begin()
    expect(await o.send(o.reconciler, C1, 'reset')).toMatchObject({ ok: true })
    expect(o.part().writes).toHaveLength(1)
  })
})

describe('a script with model true gets a task only from an action of a person', () => {
  const MODEL_REFUSAL = 'The script Generate uses a secret. Only an action of a person starts its task.'

  it('accepts the send of a person and holds one mark with no secret names', async () => {
    const o = open({ modelOnly: true })
    await o.begin()
    expect(await o.send(o.person, C1)).toMatchObject({ ok: true })
    const [mark] = o.part().marks
    expect(mark).toMatchObject({ component: C1, script: 'Generate' })
    expect('secrets' in mark).toBe(false)
  })

  it('refuses the send of the reconciler, and makes no mark', async () => {
    const o = open({ modelOnly: true })
    await o.begin()
    expect(await o.send(o.reconciler, C1)).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ message: MODEL_REFUSAL }],
    })
    expect(o.part().marks).toEqual([])
    expect(o.marked()).not.toContain(C1)
  })

  it('makes no mark at changed', async () => {
    const o = open({ modelOnly: true, handlers: { changed: aTask() } })
    await o.begin()
    const sent = await o.person.submit(storeInputs().setField({ component: C1, field: NOTE, value: 'new' }))
    expect(sent).toMatchObject({ ok: true })
    expect(o.part().marks).toEqual([])
    expect(o.marked()).not.toContain(C1)
  })
})

describe('no other event starts a task of a script with a secret', () => {
  it('makes no mark at changed, also from an input of a person', async () => {
    const o = open({ handlers: { changed: aTask() } })
    await o.begin()
    const sent = await o.person.submit(storeInputs().setField({ component: C1, field: NOTE, value: 'new' }))
    expect(sent).toMatchObject({ ok: true })
    expect(o.part().marks).toEqual([])
    expect(o.part().fault).toBeNull()
    expect(o.marked()).not.toContain(C1)
  })

  it('makes no mark at start', async () => {
    const o = open({ handlers: { start: aTask() }, plainStart: true })
    expect(await o.begin()).toMatchObject({ ok: true })
    expect(o.part().marks).toMatchObject([{ component: C3 }])
    expect(o.marked()).toEqual([C3])
    expect(o.part().fault).toBeNull()
  })

  it('makes no mark at an event of the clock', async () => {
    const o = open({ handlers: { 'time/advance': aTask() } })
    await o.begin()
    expect(await o.person.submit({ type: 'time/advance', payload: { ms: 16 } })).toMatchObject({ ok: true })
    expect(o.part().marks).toEqual([])
    expect(o.marked()).not.toContain(C1)
    expect(o.part().fault).toBeNull()
  })

  it('applies the writes of a task result and makes no mark at its changed', async () => {
    const o = open({ handlers: { changed: aTask() } })
    await o.begin()
    const sent = await o.send(o.person, C2, 'generate')
    const seq = sent.ok ? sent.seq : -1
    const result = await o.person.submit({
      type: TASKS_RESULT,
      payload: { component: C2, seq, result: { through: { next: { note: 'made' } } } },
    })
    expect(result).toMatchObject({ ok: true })
    const stored = (o.hub.read().store as Model).entities[0]?.components[0]?.fields[NOTE]
    expect(stored).toBe('made')
    expect(o.part().marks).toEqual([])
    expect(o.marked()).not.toContain(C1)
    expect(o.part().fault).toBeNull()
  })

  it('accepts the send of each source to a script with no secret', async () => {
    const o = open()
    await o.begin()
    expect(await o.send(o.reconciler, C3)).toMatchObject({ ok: true })
    expect(o.part().marks).toMatchObject([{ component: C3, script: 'Plain' }])
  })

  it('gives each source a mark with no option', async () => {
    const o = open({ gate: false })
    await o.begin()
    expect(await o.send(o.reconciler, C1)).toMatchObject({ ok: true })
    expect(o.part().marks).toMatchObject([{ component: C1 }])
  })

  it('gives an event a mark with no option', async () => {
    const o = open({ handlers: { changed: aTask() }, gate: false })
    await o.begin()
    await o.person.submit(storeInputs().setField({ component: C1, field: NOTE, value: 'new' }))
    expect(o.part().marks).toMatchObject([{ component: C1 }])
  })

  it('accepts the send of a person at a replay, and runs no task', async () => {
    const first = open()
    await first.begin()
    await first.send(first.person, C1)
    await first.send(first.reconciler, C1)
    expect(first.calls).toContain(C1)

    const replay = open({ record: { start: first.hub.recordStart(), inputs: first.hub.record() } })
    // The accepted send made the entry again. The task runner ends a task of a replay as interrupted.
    expect(replay.tasks()[C1]).toMatchObject({ status: 'interrupted', seq: first.tasks()[C1].seq })
    expect(replay.calls).toEqual([])
  })
})
