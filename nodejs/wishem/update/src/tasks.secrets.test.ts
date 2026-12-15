import { createTime } from '@thrashplay/wishem-clock'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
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

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const SHOT = 'ct_22222222-2222-4222-8222-222222222222'
const NOTE = 'fld_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'
const C2 = 'c_22222222-2222-4222-8222-222222222222'
const C3 = 'c_33333333-3333-4333-8333-333333333333'
const REFUSAL = 'The task result holds the value of the secret "fake-image". The result is refused.'

const model: Model = {
  assets: [],
  definitions: [
    { id: GEN, label: 'Generator', fields: [{ id: NOTE, label: 'note', type: 'string' }] },
    { id: SHOT, label: 'Shot', fields: [{ id: NOTE, label: 'note', type: 'string' }] },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: C1, type: GEN, enabled: true, fields: { [NOTE]: 'none' } },
        { id: C2, type: GEN, enabled: true, fields: { [NOTE]: 'none' } },
        { id: C3, type: SHOT, enabled: true, fields: { [NOTE]: 'none' } },
      ],
    },
  ],
}

const open = (record?: HubRecord) => {
  const calls: string[] = []
  const declared = ['fake-image', 'other']
  const generate = asTask(() => Promise.resolve({ note: 'FAKE-KEY-5F2C' }))
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { note: NOTE },
      secrets: declared,
      handlers: { generate },
    },
    { name: 'Shot', code: '', componentType: SHOT, props: { note: NOTE }, handlers: { generate } },
  ]
  const store = createStore({ model })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [createTime(), update, wrapped, createTasks({ inputs: update.inputs })]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  attachTaskRunner(hub, {
    execute: (request) => {
      calls.push(request.mark.event?.type ?? '')
      return new Promise(() => undefined)
    },
    setTimer: () => () => undefined,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input, calls, declared }
}

type Open = ReturnType<typeof open>

const note = (hub: Open['hub']) => (hub.read().store as Model).entities[0]?.components[0]?.fields[NOTE]
const tasksOf = (hub: Open['hub']) => hub.read()[TASKS_ID] as TasksPart
const recordOf = (hub: Open['hub']): HubRecord => ({ start: hub.recordStart(), inputs: hub.record() })

const send = async (o: Open, component: string): Promise<number> => {
  const sent = await o.input.submit({ type: UPDATE_SEND, payload: { component, name: 'generate' } })
  return sent.ok ? sent.seq : -1
}

describe('the mark of a task and the declared secrets', () => {
  it('holds the declared names in the mark and the entry, in the order of the sidecar', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await send(o, C1)
    const marks = (o.hub.read()[UPDATE_ID] as UpdatePart).marks
    expect(marks).toHaveLength(1)
    expect(marks[0]?.secrets).toEqual(['fake-image', 'other'])
    expect(tasksOf(o.hub)[C1].secrets).toEqual(['fake-image', 'other'])
  })

  it('holds a copy of the names: a change of the array of the script leaves the mark', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await send(o, C1)
    const mark = (o.hub.read()[UPDATE_ID] as UpdatePart).marks[0]
    expect(mark.secrets).not.toBe(o.declared)
    o.declared.push('late-name')
    expect(mark.secrets).toEqual(['fake-image', 'other'])
    expect(tasksOf(o.hub)[C1].secrets).toEqual(['fake-image', 'other'])
  })

  it('holds no key secrets for a script with no secret', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await send(o, C3)
    const marks = (o.hub.read()[UPDATE_ID] as UpdatePart).marks
    expect(marks).toHaveLength(1)
    expect(Object.keys(marks[0] ?? {})).not.toContain('secrets')
    expect(Object.keys(tasksOf(o.hub)[C3])).not.toContain('secrets')
  })
})

describe('a refused result of a task', () => {
  it('replays to the failed entry, and a rewind restores the field', async () => {
    const first = open()
    await first.input.submit({ type: UPDATE_START })
    const seq1 = await send(first, C1)
    const seq2 = await send(first, C2)
    await first.input.submit({
      type: TASKS_RESULT,
      payload: { component: C1, seq: seq1, result: { note: 'FAKE-KEY-5F2C' } },
    })
    await first.input.submit({ type: TASKS_RESULT, payload: { component: C2, seq: seq2, error: REFUSAL } })
    expect(note(first.hub)).toBe('FAKE-KEY-5F2C')
    expect(tasksOf(first.hub)[C2]).toMatchObject({ status: 'failed', error: REFUSAL })

    expect(first.calls).toEqual(['generate', 'generate'])
    const replay = open(recordOf(first.hub))
    expect(tasksOf(replay.hub)).toEqual(tasksOf(first.hub))
    expect(tasksOf(replay.hub)[C2]).toMatchObject({ status: 'failed', error: REFUSAL })
    expect(note(replay.hub)).toBe('FAKE-KEY-5F2C')

    expect(await first.input.submit(hubInputs.rewind(seq1 - 1))).toMatchObject({ ok: true })
    expect(note(first.hub)).toBe('none')
    expect(first.calls).toEqual(['generate', 'generate'])
    expect(replay.calls).toEqual([])
  })
})
