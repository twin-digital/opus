import { fileURLToPath } from 'node:url'
import { timeInputs } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart, FieldValue, Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import type { Checkpoint, Hub } from '@thrashplay/wishem-hub'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import type { ScriptSet } from '@thrashplay/wishem-scripts'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { createRestartLibrary, createScriptLibrary } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { beforeAll, describe, expect, it } from 'vitest'
import { attachScriptsWithLines, createProductHub } from './product-construct.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

const HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

const countOf = (hub: Hub): FieldValue | undefined =>
  (hub.read().store as Model).entities
    .find((entity) => entity.id === SAMPLE_ENTITY)
    ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

describe('createProductHub with from', () => {
  let model: Model
  let set: ScriptSet

  beforeAll(async () => {
    model = (await readModelFolder(MODEL_FOLDER)).data as Model
    set = await loadScriptSet(SAMPLE_SCRIPTS)
  })

  /**
   * The checkpoint of a hub with the count 57, the tick 40, one byte entry, and the version 3.
   */
  const checkpoint = async (): Promise<Checkpoint> => {
    const library = createScriptLibrary(set)
    const hub = createProductHub({ model, library, running: true, bytes: {} })
    hub.start()
    const port = hub.attach({ id: 'input', kind: 'input' })
    const submit = async (type: string, payload?: unknown) => {
      expect(await port.submit({ type, payload })).toMatchObject({ ok: true })
    }
    await submit('update/start')
    for (const digest of ['v2', 'v3']) {
      await submit('update/reload', { version: library.add({ ...set, digest }), digest })
    }
    for (let tick = 0; tick < 40; tick++) {
      expect(await port.submit(timeInputs.advance(50))).toMatchObject({ ok: true })
    }
    expect(
      await port.submit(storeInputs().setField({ component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 57 })),
    ).toMatchObject({ ok: true })
    await submit('bytes/add', { hash: HASH, mediaType: 'image/png', size: 3 })
    // The state goes through an IPC channel with JSON serialization.
    return JSON.parse(JSON.stringify({ seq: hub.seq, state: hub.read() })) as Checkpoint
  }

  const restart = (from: Checkpoint) => {
    const earlier = new Map([[3, { digest: 'v3', digests: set.digests }]])
    const library = createRestartLibrary(earlier, { ...set, digest: 'v3' })
    const hub = createProductHub({ model, library, running: true, bytes: {}, from })
    hub.start()
    return { hub, library }
  }

  it('starts with the parts and the sequence number of the checkpoint', async () => {
    const from = await checkpoint()
    const { hub } = restart(from)

    expect(hub.seq).toBe(from.seq)
    expect(hub.read()).toEqual(from.state)
    expect(hub.record()).toEqual([])
    expect(countOf(hub)).toBe(57)
    expect((hub.read().time as TimePart).ticks).toBe(40)
    expect(Object.keys(hub.read().bytes as ByteIndexPart)).toEqual([HASH])
    expect((hub.read().update as UpdatePart).version).toBe(3)
  })

  it('gives the next input the sequence number after the checkpoint', async () => {
    const from = await checkpoint()
    const { hub } = restart(from)
    const port = hub.attach({ id: 'input', kind: 'input' })

    expect(await port.submit(timeInputs.advance(50))).toEqual({ ok: true, seq: from.seq + 1 })
    expect((hub.read().time as TimePart).ticks).toBe(41)
    expect(countOf(hub)).toBe(58)
  })

  it('attaches the scripts of a restart with no update/start', async () => {
    const from = await checkpoint()
    const { hub, library } = restart(from)

    attachScriptsWithLines(hub, () => undefined, library, { resumed: true })

    expect(hub.record()).toEqual([])
    expect(hub.seq).toBe(from.seq)
  })

  it('sends update/start for a checkpoint whose scripts did not begin', async () => {
    const from = await checkpoint()
    const update = from.state.update as UpdatePart
    const { hub, library } = restart({ ...from, state: { ...from.state, update: { ...update, begun: false } } })

    attachScriptsWithLines(hub, () => undefined, library, { resumed: true })

    expect(hub.record().map((input) => input.type)).toEqual(['update/start'])
  })

  it('throws for a state with a missing key', async () => {
    const from = await checkpoint()
    const { tasks: _tasks, ...state } = from.state

    expect(() => createProductHub({ model, running: true, bytes: {}, from: { seq: from.seq, state } })).toThrow(
      'The start of the record has no key for the model subsystem "tasks".',
    )
  })
})
