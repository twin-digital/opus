import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, type ApplyContext, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_PROGRESS, TASKS_RESTORE, TASKS_RESULT, TASKS_STOP } from './names.js'
import type { TaskMark, TasksPart } from './tasks.js'
import { createTasks } from './tasks.js'
import { createUpdate, UPDATE_ID, UPDATE_SEND, UPDATE_START } from './update.js'
import type { UpdatePart } from './part.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PLAIN = 'ct_22222222-2222-4222-8222-222222222222'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const TITLE = 'fld_33333333-3333-4333-8333-333333333333'
const E1 = 'e_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
    { id: PLAIN, label: 'Plain', fields: [{ id: TITLE, label: 'title', type: 'string' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C1, type: GEN, enabled: true, fields: { [PROMPT]: 'cat' } },
        { id: C2, type: PLAIN, enabled: true, fields: {} },
      ],
    },
  ],
}

type Handlers = LoadedScript['handlers']

interface Options {
  generator: Handlers
  plain?: Handlers
}

const open = ({ generator, plain = {} }: Options) => {
  const scripts: LoadedScript[] = [
    { name: 'Generator', code: '', componentType: GEN, props: { image: IMAGE, prompt: PROMPT }, handlers: generator },
    { name: 'Plain', code: '', componentType: PLAIN, props: { title: TITLE }, handlers: plain },
  ]
  const store = createStore({ model, byteIndex: 'bytes' })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG } }),
    update,
    wrapped,
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const part = () => hub.read()[UPDATE_ID] as UpdatePart
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const send = (component: string, name: string) => input.submit({ type: UPDATE_SEND, payload: { component, name } })
  const start = () => input.submit({ type: UPDATE_START })
  const field = (component: string, name: string) =>
    (hub.read().store as Model).entities.flatMap((e) => e.components).find((c) => c.id === component)?.fields[name]
  return { hub, input, part, tasks, send, start, field }
}

const problems = (result: Awaited<ReturnType<ReturnType<typeof open>['send']>>) => {
  expect(result.ok).toBe(false)
  if (result.ok) {
    return ''
  }
  expect(result.reason).toBe('invalid')
  return result.problems.map((p) => p.message).join('; ')
}

describe('the marks of the update subsystem', () => {
  it('marks a custom event of a task and does not run the handler', async () => {
    const ran: string[] = []
    const o = open({
      generator: {
        generate: asTask(() => {
          ran.push('generate')
          return Promise.resolve({ image: H1 })
        }),
      },
    })
    await o.start()
    const sent = await o.send(C1, 'generate')
    expect(sent.ok).toBe(true)
    const seq = sent.ok ? sent.seq : -1
    expect(ran).toEqual([])
    expect(o.part().writes).toEqual([])
    expect(o.part().taskResult).toBeNull()
    expect(o.part().marks).toEqual([
      {
        component: C1,
        entity: E1,
        script: 'Generator',
        event: { type: 'generate', values: {} },
        props: { prompt: 'cat' },
        version: 1,
        digest: 'd1',
        timeLimit: 120,
        seq,
        path: [C1],
      },
    ])
    expect(o.tasks()[C1]).toEqual({
      status: 'working',
      script: 'Generator',
      entity: E1,
      event: { type: 'generate', values: {} },
      props: { prompt: 'cat' },
      version: 1,
      digest: 'd1',
      timeLimit: 120,
      seq,
      path: [C1],
      pending: [],
      cycle: null,
      error: null,
      progress: null,
      made: null,
      outOfDate: false,
    })
  })

  it('clears the marks at the next input', async () => {
    const o = open({ generator: { generate: asTask(() => Promise.resolve(undefined)) } })
    await o.start()
    await o.send(C1, 'generate')
    expect(o.part().marks).toHaveLength(1)
    await o.input.submit(timeInputs.advance(50))
    expect(o.part().marks).toEqual([])
  })

  it('has the part tasks empty at the start', () => {
    const o = open({ generator: {} })
    expect(o.tasks()).toEqual({})
  })

  it('runs a pure handler and marks a task in the same input', async () => {
    const o = open({
      generator: { start: asTask(() => Promise.resolve(undefined)) },
      plain: { start: () => ({ title: 'Plain' }) },
    })
    const started = await o.start()
    expect(started.ok).toBe(true)
    expect(o.field(C2, TITLE)).toBe('Plain')
    expect(o.part().marks.map((mark) => mark.component)).toEqual([C1])
    expect(o.part().writes).toEqual([
      { type: 'set-field', payload: { component: C2, field: TITLE, value: 'Plain' }, script: 'Plain' },
    ])
    expect(o.tasks()[C1].status).toBe('working')
  })

  describe('the events of a task handler', () => {
    const marked = async (name: string, drive: (o: ReturnType<typeof open>) => Promise<unknown>) => {
      const o = open({ generator: { [name]: asTask(() => Promise.resolve(undefined), { timeLimit: 30 }) } })
      const last = await drive(o)
      const seq = (last as { seq: number }).seq
      return { o, seq }
    }

    it('marks start with the version, the digest, and the sequence number', async () => {
      const { o, seq } = await marked('start', (x) => x.start())
      expect(o.part().marks).toEqual([
        expect.objectContaining({
          component: C1,
          event: { type: 'start' },
          version: 1,
          digest: 'd1',
          timeLimit: 30,
          seq,
        }),
      ])
    })

    it('marks changed', async () => {
      const { o, seq } = await marked('changed', async (x) => {
        await x.start()
        return x.input.submit(storeInputs().setField({ component: C1, field: PROMPT, value: 'dog' }))
      })
      expect(o.part().marks).toEqual([
        expect.objectContaining({
          event: { type: 'changed', props: ['prompt'] },
          props: { prompt: 'dog' },
          version: 1,
          digest: 'd1',
          seq,
        }),
      ])
    })

    it('marks time/advance', async () => {
      const { o, seq } = await marked('time/advance', async (x) => {
        await x.start()
        return x.input.submit(timeInputs.advance(50))
      })
      expect(o.part().marks).toEqual([
        expect.objectContaining({
          event: expect.objectContaining({ type: 'time/advance', ms: 50, ticks: 1 }) as unknown,
          version: 1,
          digest: 'd1',
          seq,
        }),
      ])
    })

    it('marks update/send', async () => {
      const { o, seq } = await marked('generate', async (x) => {
        await x.start()
        return x.send(C1, 'generate')
      })
      expect(o.part().marks).toEqual([expect.objectContaining({ event: { type: 'generate', values: {} }, seq })])
    })
  })

  it('gives one mark for one component in one input', async () => {
    const o = open({
      generator: { start: asTask(() => Promise.resolve(undefined)), changed: asTask(() => Promise.resolve(undefined)) },
    })
    await o.start()
    expect(o.part().marks).toHaveLength(1)
    expect(o.part().marks[0]?.event).toEqual({ type: 'start' })
  })
})

describe('the part tasks', () => {
  const mark = (seq: number): TaskMark => ({
    component: C1,
    entity: E1,
    script: 'Generator',
    event: { type: 'generate', values: {} },
    props: {},
    version: 1,
    digest: 'd1',
    timeLimit: 120,
    seq,
    path: [C1],
  })
  const withMarks = (marks: readonly TaskMark[]): ApplyContext => ({ read: () => ({ [UPDATE_ID]: { marks } }) })
  const recorded = (seq: number, type = 'store/set-field'): RecordedInput => ({
    seq,
    source: 'page',
    type,
    payload: {},
  })

  it('sets nothing for a stale mark with a different seq', () => {
    const tasks = createTasks({ inputs: ['store/set-field'] })
    const before = {}
    expect(tasks.apply(before, recorded(5), withMarks([mark(4)]))).toBe(before)
  })

  it('sets an entry for a mark with the seq of the input', () => {
    const tasks = createTasks({ inputs: ['store/set-field'] })
    const next = tasks.apply({}, recorded(5), withMarks([mark(5)]))
    expect(next[C1]).toMatchObject({ status: 'working', seq: 5, error: null, progress: null })
    expect(next[C1]).not.toHaveProperty('component')
  })

  describe('a result of the update part for an entry that it does not match', () => {
    const held: TasksPart = createTasks({ inputs: ['store/set-field'] }).apply({}, recorded(5), withMarks([mark(5)]))
    const withOutcome = (taskResult: {
      seq: number
      component: string
      error: string | null
      cycle: null
    }): ApplyContext => ({
      read: () => ({ [UPDATE_ID]: { marks: [], fault: null, taskResult } }),
    })

    it('leaves the working entry as it is for a result of another component', () => {
      const tasks = createTasks({ inputs: [] })

      expect(
        tasks.apply(held, recorded(6, TASKS_RESULT), withOutcome({ seq: 5, component: C2, error: 'bad', cycle: null })),
      ).toBe(held)
    })

    it('leaves the working entry as it is for a result of another seq', () => {
      const tasks = createTasks({ inputs: [] })

      expect(
        tasks.apply(held, recorded(6, TASKS_RESULT), withOutcome({ seq: 4, component: C1, error: 'bad', cycle: null })),
      ).toBe(held)
    })

    it.each(['idle', 'failed', 'interrupted'] as const)(
      'leaves an entry that is %s as it is for a result of its component and seq',
      (status) => {
        const tasks = createTasks({ inputs: [] })
        const part: TasksPart = { [C1]: { ...held[C1], status } }

        expect(
          tasks.apply(
            part,
            recorded(6, TASKS_RESULT),
            withOutcome({ seq: 5, component: C1, error: 'bad', cycle: null }),
          ),
        ).toBe(part)
      },
    )

    it('ends the working entry for a result of its component and seq', () => {
      const tasks = createTasks({ inputs: [] })

      expect(
        tasks.apply(held, recorded(6, TASKS_RESULT), withOutcome({ seq: 5, component: C1, error: 'bad', cycle: null }))[
          C1
        ],
      ).toMatchObject({ status: 'failed', error: 'bad' })
    })
  })

  it('declares the inputs of the update subsystem and the four inputs of a task', () => {
    const tasks = createTasks({ inputs: ['store/set-field', TASKS_RESULT] })
    expect(tasks.id).toBe('tasks')
    expect(tasks.initial).toEqual({})
    expect(tasks.inputs).toEqual([
      'store/set-field',
      TASKS_RESULT,
      TASKS_PROGRESS,
      TASKS_STOP,
      TASKS_INTERRUPT,
      TASKS_RESTORE,
    ])
  })
})

describe('one task for each component', () => {
  const working = async () => {
    const o = open({
      generator: {
        generate: asTask(() => Promise.resolve(undefined)),
        changed: asTask(() => Promise.resolve(undefined)),
      },
    })
    await o.start()
    const sent = await o.send(C1, 'generate')
    return { o, seq: sent.ok ? sent.seq : -1 }
  }

  it('refuses a second update/send for a working task and keeps it out of the record', async () => {
    const { o } = await working()
    const length = o.hub.record().length
    expect(problems(await o.send(C1, 'generate'))).toBe(
      'The task of the component c_11111111-1111-4111-8111-111111111111 is working.',
    )
    expect(o.hub.record()).toHaveLength(length)
  })

  it('accepts a change while the task works and keeps the entry', async () => {
    const { o, seq } = await working()
    const before = o.tasks()[C1]
    const result = await o.input.submit(storeInputs().setField({ component: C1, field: PROMPT, value: 'dog' }))
    expect(result.ok).toBe(true)
    expect(o.part().marks).toEqual([])
    expect(o.tasks()[C1]).toEqual(before)
    expect(o.tasks()[C1].seq).toBe(seq)
  })

  it('accepts update/send of a task again after the task ended', async () => {
    const { o, seq } = await working()
    await o.input.submit({ type: TASKS_RESULT, payload: { component: C1, seq } })
    expect((await o.send(C1, 'generate')).ok).toBe(true)
    expect(o.tasks()[C1].status).toBe('working')
  })
})

describe('the inputs progress, stop, and interrupt', () => {
  const working = async () => {
    const o = open({ generator: { generate: asTask(() => Promise.resolve(undefined)) } })
    await o.start()
    const sent = await o.send(C1, 'generate')
    return { o, seq: sent.ok ? sent.seq : -1 }
  }

  it('sets the progress of the working entry', async () => {
    const { o, seq } = await working()
    expect((await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq, message: '1/10' } })).ok).toBe(
      true,
    )
    expect(o.tasks()[C1]).toMatchObject({ status: 'working', progress: '1/10', seq })
  })

  it.each([
    ['a result', 'idle', (seq: number) => ({ type: TASKS_RESULT, payload: { component: C1, seq } })],
    ['an error', 'failed', (seq: number) => ({ type: TASKS_RESULT, payload: { component: C1, seq, error: 'bad' } })],
    ['a stop', 'failed', () => ({ type: TASKS_STOP, payload: { component: C1 } })],
    ['an interrupt', 'interrupted', (seq: number) => ({ type: TASKS_INTERRUPT, payload: { component: C1, seq } })],
  ])('keeps the last progress in the entry after %s', async (_name, status, end) => {
    const { o, seq } = await working()
    await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq, message: '3/10' } })
    expect((await o.input.submit(end(seq))).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status, progress: '3/10' })
  })

  it('ends a working task with tasks/stop', async () => {
    const { o } = await working()
    expect((await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The task was stopped.' })
  })

  it('interrupts a working task with tasks/interrupt', async () => {
    const { o, seq } = await working()
    expect((await o.input.submit({ type: TASKS_INTERRUPT, payload: { component: C1, seq } })).ok).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'interrupted', error: 'The task was interrupted.' })
  })

  it('refuses the three inputs for a component that is not working', async () => {
    const o = open({ generator: { generate: asTask(() => Promise.resolve(undefined)) } })
    await o.start()
    for (const payload of [
      { type: TASKS_PROGRESS, payload: { component: C1, seq: 1, message: 'x' } },
      { type: TASKS_STOP, payload: { component: C1 } },
      { type: TASKS_INTERRUPT, payload: { component: C1, seq: 1 } },
    ]) {
      const length = o.hub.record().length
      const result = await o.input.submit(payload)
      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
      expect(o.hub.record()).toHaveLength(length)
    }
  })

  it('refuses progress and interrupt with a different seq, and refuses each input after a stop', async () => {
    const { o, seq } = await working()
    expect(
      await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq: seq + 1, message: 'x' } }),
    ).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
    expect(await o.input.submit({ type: TASKS_INTERRUPT, payload: { component: C1, seq: seq + 1 } })).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
    await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } })
    expect(await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } })).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
    expect(await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq, message: 'x' } })).toMatchObject(
      {
        ok: false,
        reason: 'invalid',
      },
    )
  })

  it('refuses a payload that is not correct', async () => {
    const { o } = await working()
    expect(await o.input.submit({ type: TASKS_STOP, payload: { component: 5 } })).toMatchObject({ ok: false })
    expect(await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq: 1 } })).toMatchObject({
      ok: false,
    })
  })

  describe('the text of a refusal', () => {
    const withSeq = [TASKS_RESULT, TASKS_PROGRESS, TASKS_INTERRUPT]

    it.each(withSeq)(
      'names the component and the sequence number of %s for an entry that is not working',
      async (type) => {
        const o = open({ generator: { generate: asTask(() => Promise.resolve(undefined)) } })
        await o.start()
        expect(problems(await o.input.submit({ type, payload: { component: C1, seq: 41, message: 'x' } }))).toBe(
          `The component ${C1} has no working task with the sequence number 41.`,
        )
      },
    )

    it.each(withSeq)('names the sequence number of %s that differs from the working entry', async (type) => {
      const { o, seq } = await working()
      expect(problems(await o.input.submit({ type, payload: { component: C1, seq: seq + 1, message: 'x' } }))).toBe(
        `The component ${C1} has no working task with the sequence number ${String(seq + 1)}.`,
      )
    })

    it('gives the text with no sequence number for tasks/stop', async () => {
      const o = open({ generator: { generate: asTask(() => Promise.resolve(undefined)) } })
      await o.start()
      expect(problems(await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } }))).toBe(
        `The component ${C1} has no working task.`,
      )
    })

    it.each([...withSeq, TASKS_STOP])('gives the text of a payload with no string component for %s', async (type) => {
      const { o, seq } = await working()
      expect(problems(await o.input.submit({ type, payload: { seq, message: 'x' } }))).toBe(
        `The payload of ${type} has no string component.`,
      )
      expect(problems(await o.input.submit({ type, payload: { component: 5, seq, message: 'x' } }))).toBe(
        `The payload of ${type} has no string component.`,
      )
    })

    it.each(withSeq)('gives the text of a payload with no number seq for %s', async (type) => {
      const { o } = await working()
      expect(problems(await o.input.submit({ type, payload: { component: C1, message: 'x' } }))).toBe(
        `The payload of ${type} has no number seq.`,
      )
      expect(problems(await o.input.submit({ type, payload: { component: C1, seq: '1', message: 'x' } }))).toBe(
        `The payload of ${type} has no number seq.`,
      )
    })

    it('gives the text of a tasks/progress payload with no string message', async () => {
      const { o, seq } = await working()
      expect(problems(await o.input.submit({ type: TASKS_PROGRESS, payload: { component: C1, seq } }))).toBe(
        'The payload of tasks/progress has no string message.',
      )
    })
  })
})
