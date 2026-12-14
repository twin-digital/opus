import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESTORE, TASK_STORAGE_ID } from './names.js'
import { propsHash } from './props-hash.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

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
const GONE = 'c_99999999-9999-4999-8999-999999999999'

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
        { id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'a red ring' } },
        { id: C2, type: PLAIN, enabled: true, fields: { [TITLE]: 'plain' } },
      ],
    },
  ],
}

const RED = propsHash([PROMPT], ['a red ring'])
const BLUE = propsHash([PROMPT], ['a blue ring'])

const open = () => {
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { image: IMAGE, prompt: PROMPT },
      handlers: { generate: asTask(() => Promise.resolve(undefined)) },
    },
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
  const storage = hub.attach({ id: TASK_STORAGE_ID, kind: 'input' })
  hub.start()
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const restore = (facts: unknown) => storage.submit({ type: TASKS_RESTORE, payload: { facts } })
  return { hub, input, storage, tasks, restore }
}

const refusal = (result: Awaited<ReturnType<ReturnType<typeof open>['restore']>>) => {
  expect(result.ok).toBe(false)
  return result.ok ? null : { reason: result.reason, messages: result.problems.map((problem) => problem.message) }
}

describe('the input tasks/restore', () => {
  it('makes an idle entry with made and outOfDate true for a fact with a different hash', async () => {
    const o = open()
    const sent = await o.restore({ [C1]: { fields: [PROMPT], hash: BLUE } })
    expect(sent.ok).toBe(true)
    expect(o.tasks()[C1]).toEqual({
      status: 'idle',
      entity: E1,
      script: '',
      event: null,
      props: {},
      version: 1,
      digest: 'd1',
      timeLimit: 0,
      seq: sent.ok ? sent.seq : -1,
      path: [C1],
      pending: [],
      cycle: null,
      error: null,
      progress: null,
      made: { fields: [PROMPT], hash: BLUE },
      outOfDate: true,
    })
  })

  it('sets outOfDate false for a fact with the current hash', async () => {
    const o = open()
    await o.restore({ [C1]: { fields: [PROMPT], hash: RED } })
    expect(o.tasks()[C1]).toMatchObject({ made: { fields: [PROMPT], hash: RED }, outOfDate: false })
  })

  it('sets made of an entry that exists, and keeps the rest of the entry', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    const before = o.tasks()[C1]
    expect(before.made).toBeNull()
    await o.restore({ [C1]: { fields: [PROMPT], hash: BLUE } })
    expect(o.tasks()[C1]).toEqual({ ...before, made: { fields: [PROMPT], hash: BLUE }, outOfDate: true })
  })

  it('sets script from the event of a later mark and keeps made and outOfDate', async () => {
    const o = open()
    await o.restore({ [C1]: { fields: [PROMPT], hash: BLUE } })
    expect(o.tasks()[C1]).toMatchObject({ script: '', made: { hash: BLUE }, outOfDate: true })
    await o.input.submit({ type: UPDATE_START })
    await o.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    expect(o.tasks()[C1]).toMatchObject({
      script: 'Generator',
      status: 'working',
      made: { fields: [PROMPT], hash: BLUE },
      outOfDate: true,
    })
  })

  it('makes an entry for each fact of a component in the store', async () => {
    const o = open()
    await o.restore({
      [C1]: { fields: [PROMPT], hash: RED },
      [C2]: { fields: [TITLE], hash: 'fnv1a64-0000000000000000' },
    })
    expect(Object.keys(o.tasks()).sort()).toEqual([C1, C2])
    expect(o.tasks()[C2].outOfDate).toBe(true)
  })

  it('ignores a fact of a component that is gone', async () => {
    const o = open()
    const before = o.tasks()
    expect((await o.restore({ [GONE]: { fields: [PROMPT], hash: RED } })).ok).toBe(true)
    expect(o.tasks()).toBe(before)
  })

  it('refuses the input from a source other than task-storage, and the record does not hold it', async () => {
    const o = open()
    const before = o.hub.record().length
    const result = await o.input.submit({ type: TASKS_RESTORE, payload: { facts: {} } })
    expect(refusal(result)).toEqual({
      reason: 'invalid',
      messages: ['The input tasks/restore comes only from the task storage.'],
    })
    expect(o.hub.record()).toHaveLength(before)
    expect(o.tasks()).toEqual({})
  })

  it.each([
    ['a payload with no facts', undefined],
    ['facts that are a list', []],
    ['a fact that is not an object', { [C1]: 'x' }],
    ['a fact with fields that are not a list', { [C1]: { fields: PROMPT, hash: RED } }],
    ['a fact with a field that is not a string', { [C1]: { fields: [1], hash: RED } }],
    ['a fact with a hash that is not a string', { [C1]: { fields: [PROMPT], hash: 1 } }],
    ['a fact with no hash', { [C1]: { fields: [PROMPT] } }],
  ])('refuses %s with the reason invalid', async (_name, facts) => {
    const o = open()
    const result = await o.restore(facts)
    expect(refusal(result)?.reason).toBe('invalid')
    expect(o.tasks()).toEqual({})
  })

  it('refuses all facts when one fact is not valid', async () => {
    const o = open()
    const result = await o.restore({ [C1]: { fields: [PROMPT], hash: RED }, [C2]: { fields: [TITLE], hash: 1 } })
    expect(result.ok).toBe(false)
    expect(o.tasks()).toEqual({})
  })
})
