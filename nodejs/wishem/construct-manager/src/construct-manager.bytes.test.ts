import { fileURLToPath } from 'node:url'
import { TIME_ID } from '@thrashplay/wishem-clock'
import type { TimePart } from '@thrashplay/wishem-clock'
import { byteIndexInputs, createByteIndex, createStore } from '@thrashplay/wishem-core'
import type { Asset, ByteEntry, ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { PRODUCT_BYTES_ID, readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port, SubmitResult } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { COUNT_FIELD, COUNTER_COMPONENT, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { attachConstructManager } from './construct-manager.js'
import type { ConstructManager, ConstructManagerOptions } from './construct-manager.js'
import { constructInputs, createConstructList } from './construct-list.js'
import type { ConstructEntry, ConstructList } from './construct-list.js'
import { CONSTRUCT_MANAGER_ID } from './ids.js'
import { inProcessLauncher } from './launchers.js'
import type { InProcessConstruct } from './launchers.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

const ASSET = 'a_44444444-4444-4444-8444-444444444444'
const ASSET_COMPONENT = 'c_44444444-4444-4444-8444-444444444444'
const BYTES_TYPE = 'ct_ffffffff-ffff-4fff-8fff-ffffffffffff'
const HASH_FIELD = 'fld_ffffffff-ffff-4fff-8fff-ffffffffffff'
const H1 = `sha256-${'e3b0c442'.padEnd(64, '0')}`
const H2 = `sha256-${'ba7816bf'.padEnd(64, '0')}`
const H3 = `sha256-${'cafebabe'.padEnd(64, '0')}`
const RING: ByteEntry = { mediaType: 'image/png', size: 100, width: 4, height: 4 }

let model: Model
const sampleScripts = await loadScripts(SAMPLE_SCRIPTS)

beforeAll(async () => {
  const sample = (await readModelFolder(MODEL_FOLDER)).data as Model
  const asset: Asset = {
    id: ASSET,
    enabled: true,
    components: [{ id: ASSET_COMPONENT, type: BYTES_TYPE, enabled: true, fields: { [HASH_FIELD]: H1 } }],
  }
  model = {
    ...structuredClone(sample),
    definitions: [
      ...structuredClone(sample.definitions),
      {
        id: BYTES_TYPE,
        label: 'Bytes',
        fields: [{ id: HASH_FIELD, label: 'hash', type: 'bytes', accept: ['image/*'] }],
      },
    ],
    assets: [asset],
  }
})

const eventually = async (check: () => boolean, ms = 2000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 10 },
  )
}

const setHash = (value: string): Input => ({
  type: 'product/set-field',
  payload: { component: ASSET_COMPONENT, field: HASH_FIELD, value },
})

const addBytes = (hash: string): Input => byteIndexInputs(PRODUCT_BYTES_ID).add({ hash, ...RING })

const setCount = (value: number): Input => ({
  type: 'store/set-field',
  payload: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value },
})

describe('attachConstructManager with a byte index', () => {
  let hub: Hub
  let tester: Port
  let manager: ConstructManager

  const attach = (entries: ByteIndexPart = { [H1]: RING }, options: Partial<ConstructManagerOptions> = {}) => {
    hub = createHub({
      subsystems: [
        createStore(),
        createByteIndex({ id: PRODUCT_BYTES_ID, entries }),
        createStore({ id: 'product', model, byteIndex: PRODUCT_BYTES_ID }),
        createConstructList(),
      ],
    })
    hub.start()
    tester = hub.attach({ id: 'tester', kind: 'input' })
    manager = attachConstructManager({
      hub,
      log: () => undefined,
      launch: inProcessLauncher({ scripts: sampleScripts }),
      ...options,
    })
  }

  afterEach(async () => {
    await manager.close()
    hub.stop()
  })

  const entry = (id: string): ConstructEntry | undefined => (hub.read().constructs as ConstructList).constructs[id]

  const play = () => {
    const found = manager.running.get('play')
    if (!found) {
      throw new Error('The construct play does not run.')
    }
    return (found as InProcessConstruct).hub
  }

  const start = async () => {
    expect((await tester.submit(constructInputs.start('play', { running: false }))).ok).toBe(true)
    await eventually(() => entry('play')?.status === 'running')
  }

  const send = async (input: Input) => {
    const result = await tester.submit(constructInputs.send('play', input))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry('play')?.lastSend?.seq === seq)
  }

  const hashOf = (state: Hub) =>
    (state.read().store as Model).assets.find((asset) => asset.id === ASSET)?.components[0]?.fields[HASH_FIELD]

  const countOf = (state: Hub) =>
    (state.read().store as Model).entities
      .find((e) => e.id === SAMPLE_ENTITY)
      ?.components.find((component) => component.type === COUNTER_TYPE)?.fields[COUNT_FIELD]

  const bytesOf = (state: Hub) => state.read().bytes as ByteIndexPart

  const managed = (type: string) =>
    play()
      .record()
      .filter((recorded) => recorded.type === type && recorded.source === CONSTRUCT_MANAGER_ID)

  it('sends no bytes to a construct that has no byte index, and logs no error', async () => {
    const lines: string[] = []
    const inner = inProcessLauncher({ scripts: sampleScripts })
    attach(
      { [H1]: RING },
      {
        log: (line) => lines.push(line),
        launch: async (request, hooks) => {
          const launched = await inner(request, hooks)
          const read = () => {
            const { bytes: _bytes, ...rest } = launched.reader.read()
            return rest
          }
          return { ...launched, reader: { ...launched.reader, read } }
        },
      },
    )
    await start()
    await tester.submit(addBytes(H2))
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(lines.filter((line) => line.includes('construct manager:'))).toEqual([])
    expect(managed('bytes/add')).toHaveLength(0)
  })

  it('logs the refusal of a bytes/add that the construct gives', async () => {
    const lines: string[] = []
    const inner = inProcessLauncher({ scripts: sampleScripts })
    const refusal: SubmitResult = {
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'Refused by the test.', path: [] }],
    }
    attach(
      { [H1]: RING },
      {
        log: (line) => lines.push(line),
        launch: async (request, hooks) => {
          const launched = await inner(request, hooks)
          const submit = (input: Input) =>
            input.type === 'bytes/add' ? Promise.resolve(refusal) : launched.input.submit(input)
          return { ...launched, input: { ...launched.input, submit } }
        },
      },
    )
    await start()
    await tester.submit(addBytes(H2))
    await eventually(() => lines.includes('wishem: construct play: the bytes were refused: Refused by the test.'))
  })

  it('sends no bytes/add after a step back that the construct refuses', async () => {
    const refusal: SubmitResult = {
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'Refused by the test.', path: [] }],
    }
    const gate = { refuse: false }
    const adds: Input[] = []
    const inner = inProcessLauncher({ scripts: sampleScripts })
    attach(
      { [H1]: RING },
      {
        launch: async (request, hooks) => {
          const launched = await inner(request, hooks)
          const submit = (input: Input) => {
            if (input.type === 'bytes/add') {
              adds.push(input)
            }
            return gate.refuse && (input.type === 'bytes/add' || input.type === 'hub/rewind') ?
                Promise.resolve(refusal)
              : launched.input.submit(input)
          }
          return { ...launched, input: { ...launched.input, submit } }
        },
      },
    )
    await start()
    await send({ type: 'time/advance', payload: { ms: 50 } })
    gate.refuse = true
    await tester.submit(addBytes(H2))
    await eventually(() => adds.length === 1)
    const result = await tester.submit(constructInputs.rewind({ construct: 'play', ticks: 1 }))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry('play')?.lastSend?.seq === seq)
    expect(entry('play')?.lastSend?.result).toMatchObject({ ok: false })
    expect(adds).toHaveLength(1)
  })

  it('starts play with the entries of product-bytes', async () => {
    attach()
    await start()
    expect(bytesOf(play())).toEqual({ [H1]: RING })
  })

  it('sends bytes/add and then store/set-field for a new version, and keeps the count', async () => {
    attach()
    await start()
    await send(setCount(25))
    const mark = play().seq
    await tester.submit(addBytes(H2))
    await tester.submit(setHash(H2))
    await eventually(() => hashOf(play()) === H2)
    const types = play()
      .record()
      .filter((recorded) => recorded.seq > mark)
      .filter((recorded) => recorded.source === CONSTRUCT_MANAGER_ID)
      .map((recorded) => recorded.type)
    expect(types).toEqual(['bytes/add', 'store/set-field'])
    expect(bytesOf(play())[H2]).toEqual(RING)
    expect(countOf(play())).toBe(25)
  })

  it('sends bytes/add before store/set-field when one pass changes both', async () => {
    attach()
    await start()
    const mark = play().seq
    const results = await Promise.all([tester.submit(addBytes(H2)), tester.submit(setHash(H2))])
    expect(results.every((result) => result.ok)).toBe(true)
    await eventually(() => hashOf(play()) === H2)
    const types = play()
      .record()
      .filter((recorded) => recorded.seq > mark && recorded.source === CONSTRUCT_MANAGER_ID)
      .map((recorded) => recorded.type)
    expect(types).toEqual(['bytes/add', 'store/set-field'])
  })

  it('sends bytes/add for a new entry with no change of the product', async () => {
    attach()
    await start()
    await tester.submit(addBytes(H3))
    await eventually(() => Object.hasOwn(bytesOf(play()), H3))
    expect(managed('bytes/add')).toHaveLength(1)
    expect(
      play()
        .record()
        .filter((recorded) => recorded.type.startsWith('store/')),
    ).toEqual([])
  })

  it('sends hub/rewind, bytes/add, and store/set-field with no tick between them on a step back', async () => {
    attach()
    await start()
    await send({ type: 'time/advance', payload: { ms: 50 } })
    await send(setCount(25))
    await tester.submit(addBytes(H2))
    await tester.submit(setHash(H2))
    await eventually(() => hashOf(play()) === H2)
    const result = await tester.submit(constructInputs.rewind({ construct: 'play', ticks: 1 }))
    expect(result.ok).toBe(true)
    const seq = result.ok ? result.seq : -1
    await eventually(() => entry('play')?.lastSend?.seq === seq)
    const record = play().record()
    const types = record.map((recorded) => recorded.type)
    const at = types.indexOf('hub/rewind')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(types.slice(at).filter((type) => type !== 'time/set-running')).toEqual([
      'hub/rewind',
      'bytes/add',
      'store/set-field',
    ])
    expect(types.slice(at)).not.toContain('time/advance')
    expect(bytesOf(play())[H2]).toEqual(RING)
    expect(hashOf(play())).toBe(H2)
    expect((play().read()[TIME_ID] as TimePart).ticks).toBe(0)
    expect(countOf(play())).not.toBe(25)
  })

  it('sends one store/set-field after a rewind of the workbench, and play keeps the entry', async () => {
    attach()
    await start()
    const before = hub.seq
    await tester.submit(addBytes(H2))
    await tester.submit(setHash(H2))
    await eventually(() => hashOf(play()) === H2)
    await tester.submit(hubInputs.rewind(before))
    await eventually(() => hashOf(play()) === H1)
    const values = managed('store/set-field').map((recorded) => (recorded.payload as { value: unknown }).value)
    expect(values).toEqual([H2, H1])
    expect(managed('bytes/add')).toHaveLength(1)
    expect(Object.hasOwn(bytesOf(play()), H2)).toBe(true)
  })
})
