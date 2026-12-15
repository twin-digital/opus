import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { storeInputs } from '@thrashplay/wishem-core'
import type { ByteIndexPart } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { describeBytes } from './describe-bytes.js'
import { startConstruct } from './start-construct.js'
import type { Construct } from './start-construct.js'
import { RING, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const NO_BYTES = 'sha256-0000000000000000000000000000000000000000000000000000000000000009'
const LIMIT_MS = 10_000
const TEST_MS = 30_000

describe('StoredBytes.ensure', () => {
  let base: string
  let construct: Construct | undefined

  const start = async () => {
    construct = await startConstruct({ folder: base, port: 0, log: () => undefined })
    return construct
  }
  const stopped = async () => {
    await construct?.close()
    construct = undefined
  }
  const adds = (started: Construct) => started.hub.record().filter((input) => input.type === 'bytes/add')

  beforeEach(async () => {
    base = await mkdtemp(path.join(tmpdir(), 'wishem-ensure-'))
    await mkdir(path.join(base, 'definitions'))
    await writeFile(
      path.join(base, 'definitions', `${CT_IMG}.json`),
      JSON.stringify({
        id: CT_IMG,
        label: 'Image',
        fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
      }),
    )
    await writeFile(
      path.join(base, 'state.json'),
      JSON.stringify({ entities: [], assets: [{ id: A1, enabled: true, components: [comp(A1, CT_IMG, {})] }] }),
    )
  })

  afterEach(async () => {
    await construct?.close()
    await rm(base, { recursive: true, force: true })
  })

  it(
    'adds the entry of a hash from before a restart through the path of a put',
    async () => {
      const first = await start()
      expect((await first.bytes.store.put(RING)).ok).toBe(true)
      await stopped()

      const started = await start()
      expect(started.hub.read().bytes).toEqual({})
      const entry = await started.bytes.store.ensure(RING_HASH)

      expect(entry).toEqual(describeBytes(RING))
      expect(adds(started).map((input) => input.payload)).toEqual([{ hash: RING_HASH, ...describeBytes(RING) }])
      const response = await fetch(`${started.url}/bytes/${RING_HASH}`, { signal: AbortSignal.timeout(LIMIT_MS) })
      expect(response.status).toBe(200)
      const sender = started.hub.attach({ id: 'sender', kind: 'input' })
      const result = await sender.submit(
        storeInputs().setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: RING_HASH }),
      )
      expect(result.ok).toBe(true)
    },
    TEST_MS,
  )

  it(
    'gives the entry again with no new input',
    async () => {
      const first = await start()
      await first.bytes.store.put(RING)
      await stopped()

      const started = await start()
      const one = await started.bytes.store.ensure(RING_HASH)
      const count = started.hub.record().length
      const two = await started.bytes.store.ensure(RING_HASH)

      expect(two).toEqual(one)
      expect((started.hub.read().bytes as ByteIndexPart)[RING_HASH]).toEqual(one)
      expect(started.hub.record()).toHaveLength(count)
      expect(adds(started)).toHaveLength(1)
    },
    TEST_MS,
  )

  it(
    'gives no value for a hash with no bytes in the hidden store',
    async () => {
      const started = await start()
      const count = started.hub.record().length

      expect(await started.bytes.store.ensure(NO_BYTES)).toBeUndefined()
      expect(started.hub.record()).toHaveLength(count)
      expect(started.hub.read().bytes).toEqual({})
    },
    TEST_MS,
  )
})
