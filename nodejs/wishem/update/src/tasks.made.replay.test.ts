import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, storeInputs, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import { propsHash } from './props-hash.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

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
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'a red ring' } }],
    },
  ],
}

const MADE = { fields: [PROMPT], hash: propsHash([PROMPT], ['a red ring']) }

const open = (record?: HubRecord) => {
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
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    wrapped,
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  return { hub, input, tasks }
}

const recordOf = (hub: ReturnType<typeof open>['hub']): HubRecord => ({
  start: hub.recordStart(),
  inputs: hub.record(),
})

/**
 * A history: the mark, the result, and a change of the prompt.
 */
const history = async () => {
  const first = open()
  await first.input.submit({ type: UPDATE_START })
  const sent = await first.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
  const mark = sent.ok ? sent.seq : -1
  const result = await first.input.submit({
    type: TASKS_RESULT,
    payload: { component: C1, seq: mark, result: { image: H2 } },
  })
  const afterResult = result.ok ? result.seq : -1
  await first.input.submit(storeInputs().setField({ component: C1, field: PROMPT, value: 'a blue ring' }))
  return { first, mark, afterResult }
}

describe('made and outOfDate with a replay and a rewind', () => {
  it('has outOfDate true after a change of the prompt that follows a result', async () => {
    const { first } = await history()
    expect(first.tasks()[C1]).toMatchObject({ status: 'idle', made: MADE, outOfDate: true })
  })

  it('gives outOfDate false after a rewind to the input after the result', async () => {
    const { first, afterResult } = await history()
    expect(await first.input.submit(hubInputs.rewind(afterResult))).toMatchObject({ ok: true })
    expect(first.tasks()[C1]).toMatchObject({ made: MADE, outOfDate: false })
  })

  it('gives made null after a rewind to between the mark and the result', async () => {
    const { first, mark } = await history()
    expect(await first.input.submit(hubInputs.rewind(mark))).toMatchObject({ ok: true })
    expect(first.tasks()[C1]).toMatchObject({ status: 'working', made: null, outOfDate: false })
  })

  it('gives the values of the first hub in a new hub that replays the full record', async () => {
    const { first } = await history()
    const replay = open(recordOf(first.hub))
    expect(replay.tasks()).toEqual(first.tasks())
    expect(replay.tasks()[C1]).toMatchObject({ made: MADE, outOfDate: true })
  })

  it('gives the values of the first hub in a new hub that replays a record after a rewind', async () => {
    const { first, afterResult } = await history()
    await first.input.submit(hubInputs.rewind(afterResult))
    const replay = open(recordOf(first.hub))
    expect(replay.tasks()).toEqual(first.tasks())
    expect(replay.tasks()[C1]).toMatchObject({ made: MADE, outOfDate: false })
  })
})
