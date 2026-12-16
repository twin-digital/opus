import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID } from './names.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner, type TaskExecutor } from './task-runner.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdateSubsystem, createWritesStore } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PICTURE = 'ct_22222222-2222-4222-8222-222222222222'
const OUTPUTS = 'fld_11111111-1111-4111-8111-111111111111'
const PICKED = 'fld_22222222-2222-4222-8222-222222222222'
const TARGET = 'fld_33333333-3333-4333-8333-333333333333'
const BYTES = 'fld_44444444-4444-4444-8444-444444444444'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const A1 = 'a_00000000-0000-4000-8000-000000000001'
const AP = 'a_00000000-0000-4000-8000-00000000000f'
const A2 = 'a_00000000-0000-4000-8000-000000000002'
const K1 = 'c_00000000-0000-4000-8000-000000000001'
const KP = 'c_00000000-0000-4000-8000-00000000000f'
const K2 = 'c_00000000-0000-4000-8000-000000000002'

const pictureType = {
  id: PICTURE,
  label: 'Picture',
  fields: [{ id: BYTES, label: 'bytes', type: 'bytes' as const, accept: ['image/*'] }],
}

const workbench: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: OUTPUTS, label: 'outputs', type: 'asset-list' },
        { id: PICKED, label: 'picked', type: 'asset' },
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [{ name: 'bytes', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
    pictureType,
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: {} }],
    },
  ],
}

const product: Model = { assets: [], definitions: [pictureType], entities: [] }

const picture = (id: string, component: string, fields: Record<string, string> = {}) => ({
  id,
  components: [{ id: component, type: PICTURE, fields }],
})

const results = (): TaskOutcome[] => [
  {
    result: {
      newAssets: [picture(A1, K1), { ...picture(AP, KP, { [BYTES]: H1 }), product: true }],
      outputs: [A1],
      picked: A1,
      target: KP,
    },
  },
  { result: { newAssets: [picture(A2, K2)], outputs: [A1, A2], picked: A2, through: { target: { bytes: H2 } } } },
]

const open = (ran: string[], record?: HubRecord) => {
  const queue = results()
  const execute: TaskExecutor = (request) => {
    ran.push(request.component)
    return Promise.resolve(queue.shift() as TaskOutcome)
  }
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { outputs: OUTPUTS, picked: PICKED, target: TARGET },
      handlers: { generate: asTask(() => Promise.resolve(undefined)) },
    },
  ]
  const store = createStore({ model: workbench, byteIndex: 'bytes' })
  const productStore = createStore({ id: 'product', model: product, byteIndex: 'bytes' })
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
    targets: [productStore],
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    createWritesStore(store),
    createWritesStore(productStore, { owner: 'store', inputs: update.inputs }),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
  const runner = attachTaskRunner(hub, { execute })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input, runner }
}

let probes = 0

/**
 * Resolves when the state satisfies the test after an event. Call it before the action.
 */
const when = (hub: Hub, test: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `asset-probe-${String(probes++)}`, kind: 'output' })
    const stop = probe.subscribe(() => {
      if (test()) {
        stop()
        probe.close()
        resolve()
      }
    })
  })

const entryOf = (hub: Hub) => (hub.read()[TASKS_ID] as Partial<TasksPart>)[C1]
const own = (hub: Hub) => hub.read().store as Model
const target = (hub: Hub) => hub.read().product as Model
const fields = (hub: Hub) => own(hub).entities[0]?.components[0]?.fields
const recordOf = (hub: Hub): HubRecord => ({ start: hub.recordStart(), inputs: hub.record() })

/**
 * Runs one task to its end and gives the sequence number of the input of its mark.
 */
const runOnce = async (o: ReturnType<typeof open>): Promise<number> => {
  const previous = entryOf(o.hub)?.seq ?? 0
  const ended = when(o.hub, () => entryOf(o.hub)?.status === 'idle' && (entryOf(o.hub)?.seq ?? 0) > previous)
  const sent = await o.input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
  await ended
  return sent.ok ? sent.seq : -1
}

const twoResults = async (ran: string[]) => {
  const first = open(ran)
  await first.input.submit({ type: UPDATE_START })
  await runOnce(first)
  const second = await runOnce(first)
  expect(own(first.hub).assets.map((asset) => asset.id)).toEqual([A1, A2])
  expect(fields(first.hub)).toMatchObject({ [OUTPUTS]: [A1, A2], [PICKED]: A2 })
  expect(target(first.hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H2)
  return { first, second }
}

describe('the new assets of a task in a rewind and a replay', () => {
  it('restores the assets and the values of the first result, and starts no task', async () => {
    const ran: string[] = []
    const { first, second } = await twoResults(ran)
    expect(await first.input.submit(hubInputs.rewind(second - 1))).toMatchObject({ ok: true })
    expect(own(first.hub).assets.map((asset) => asset.id)).toEqual([A1])
    expect(fields(first.hub)).toMatchObject({ [OUTPUTS]: [A1], [PICKED]: A1 })
    expect(target(first.hub).assets.map((asset) => asset.id)).toEqual([AP])
    expect(target(first.hub).assets[0]?.components[0]?.fields[BYTES]).toBe(H1)
    expect(ran).toHaveLength(2)
    first.runner.close()
  })

  it('gives equal models with the same IDs in a new hub, and runs no task', async () => {
    const { first } = await twoResults([])
    const replayRan: string[] = []
    const replay = open(replayRan, recordOf(first.hub))
    expect(own(replay.hub)).toEqual(own(first.hub))
    expect(target(replay.hub)).toEqual(target(first.hub))
    expect(own(replay.hub).assets.map((asset) => asset.id)).toEqual([A1, A2])
    expect(replayRan).toEqual([])
    first.runner.close()
    replay.runner.close()
  })
})
