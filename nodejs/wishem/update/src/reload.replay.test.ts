import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { ReplayError, createHub, hubInputs, type HubRecord } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary, type ScriptLibrary } from './library.js'
import type { UpdatePart } from './part.js'
import { UPDATE_ID, createUpdate } from './update.js'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const ENTITY = 'e_11111111-1111-4111-8111-111111111111'
const COMPONENT = 'c_11111111-1111-4111-8111-111111111111'

const model = (): Model => ({
  assets: [],
  definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: ENTITY,
      enabled: true,
      components: [{ id: COMPONENT, type: COUNTER, enabled: true, fields: { [COUNT]: 0 } }],
    },
  ],
})

const countSet = (by: number, digest: string): ScriptSet => {
  const script: LoadedScript = {
    name: 'Count',
    code: '',
    componentType: COUNTER,
    props: { count: COUNT },
    handlers: { 'time/advance': (props) => ({ count: (props.count as number) + by }) },
  }
  return { scripts: [script], digests: { Count: digest }, digest }
}

const V1 = 'digest-1'
const V2 = 'digest-2'

/**
 * A library with `Count` that adds 1 in the version 1, and 10 in the version 2.
 */
const fullLibrary = (): ScriptLibrary => {
  const library = createScriptLibrary(countSet(1, V1))
  library.add(countSet(10, V2))
  return library
}

/**
 * A hub with a checkpoint interval larger than the number of inputs: no target of a rewind is a checkpoint.
 */
const open = (library: ScriptLibrary, record?: HubRecord) => {
  const hub = createHub({
    subsystems: [createTime(), ...createUpdate({ store: createStore({ model: model() }), library })],
    checkpointInterval: 1000,
    ...(record ? { record } : {}),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const count = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]
  const update = () => hub.read()[UPDATE_ID] as UpdatePart
  return { hub, input, count, update }
}

const recordOf = (hub: ReturnType<typeof open>['hub']): HubRecord => ({
  start: hub.recordStart(),
  inputs: hub.record(),
})

/**
 * The inputs: 1 `update/start`, 2 to 4 ticks (count 1 to 3), 5 `update/reload`, 6 and 7 ticks (count 13 and 23).
 */
const play = async () => {
  const library = fullLibrary()
  const played = open(library)
  await played.input.submit({ type: 'update/start' })
  const counts: unknown[] = []
  for (let i = 0; i < 3; i++) {
    await played.input.submit(timeInputs.advance(50))
    counts.push(played.count())
  }
  await played.input.submit({ type: 'update/reload', payload: { version: 2, digest: V2 } })
  for (let i = 0; i < 2; i++) {
    await played.input.submit(timeInputs.advance(50))
    counts.push(played.count())
  }
  return { ...played, library, counts }
}

const messageOf = (error: unknown) => (error as ReplayError).problems.map((problem) => problem.message)

describe('a rewind across a reload', () => {
  it('has the count 23 and the version 2 before the rewind', async () => {
    const { count, update, counts } = await play()
    expect(counts).toEqual([1, 2, 3, 13, 23])
    expect(count()).toBe(23)
    expect(update().version).toBe(2)
  })

  it('runs the code of the version 1 for a rewind to the position before the reload', async () => {
    const { input, count, update } = await play()
    await input.submit(hubInputs.rewind(4))
    expect(count()).toBe(3)
    expect(update().version).toBe(1)
    expect(update().digest).toBe(V1)
  })

  it('gives the count 13 and the version 2 for a rewind to the first tick after the reload', async () => {
    const { input, count, update } = await play()
    await input.submit(hubInputs.rewind(6))
    expect(count()).toBe(13)
    expect(update().version).toBe(2)
  })

  it('runs the next tick with the version of the part after a rewind', async () => {
    const { input, count } = await play()
    await input.submit(hubInputs.rewind(4))
    await input.submit(timeInputs.advance(50))
    expect(count()).toBe(4)
  })
})

describe('a replay across a reload', () => {
  it('gives equal parts in a hub with the same library, and the counts of the first hub after each rewind', async () => {
    const { hub, library, count, update, counts } = await play()
    const replay = open(library, recordOf(hub))
    expect(replay.hub.read().store).toEqual(hub.read().store)
    expect(replay.update()).toEqual(update())
    expect(replay.count()).toBe(count())
    for (const [index, expected] of counts.entries()) {
      await replay.input.submit(hubInputs.rewind(index < 3 ? index + 2 : index + 3))
      expect(replay.count()).toBe(expected)
    }
    expect(counts).toEqual([1, 2, 3, 13, 23])
  })

  it('fails in a hub that has no version 2, at the update/reload', async () => {
    const { hub } = await play()
    let error: unknown
    try {
      open(createScriptLibrary(countSet(1, V1)), recordOf(hub))
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(ReplayError)
    expect((error as ReplayError).seq).toBe(5)
    expect(messageOf(error)).toEqual(['The version 2 of the scripts is not loaded in this process.'])
  })

  it('fails in a hub with another digest for the version 1, at the first input of the record', async () => {
    const { hub } = await play()
    const library = createScriptLibrary(countSet(1, 'other'))
    library.add(countSet(10, V2))
    let error: unknown
    try {
      open(library, recordOf(hub))
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(ReplayError)
    expect((error as ReplayError).seq).toBe(1)
    expect(messageOf(error)).toEqual(['The version 1 of the scripts in this process is not the version of the record.'])
  })

  it('fails in a hub with another digest for the version 2, at the update/reload', async () => {
    const { hub } = await play()
    const library = createScriptLibrary(countSet(1, V1))
    library.add(countSet(10, 'other'))
    let error: unknown
    try {
      open(library, recordOf(hub))
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(ReplayError)
    expect((error as ReplayError).seq).toBe(5)
    expect(messageOf(error)).toEqual(['The version 2 of the scripts in this process is not the version of the record.'])
  })
})
