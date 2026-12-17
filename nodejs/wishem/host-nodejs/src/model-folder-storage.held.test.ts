import { createHash } from 'node:crypto'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createAssetFilesPart, createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { firstAssetPaths } from './asset-files.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { readModelState } from './read-product.js'
import { RING, RING2, RING_HASH } from './test/bytes.js'
import { addRingAsset, copyProblemModel } from './test/problem-model.js'

// The first field of the first entity of the fixture.
const C_HEALTH = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const F_MAX = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const WAIT_MS = 5000
const TEST_MS = 30_000

/**
 * The SHA-256 of each file of a folder, by relative path, with `.wishem/`.
 */
const snapshot = async (folder: string): Promise<Record<string, string>> => {
  const result: Record<string, string> = {}
  const walk = async (relative: string): Promise<void> => {
    for (const entry of await readdir(path.join(folder, relative), { withFileTypes: true })) {
      const name = path.join(relative, entry.name)
      if (entry.isDirectory()) {
        result[`${name}/`] = ''
        await walk(name)
      } else {
        result[name] = createHash('sha256')
          .update(await readFile(path.join(folder, name)))
          .digest('hex')
      }
    }
  }
  await walk('')
  return result
}

describe('the storage subsystem with the option held', () => {
  let folder: string
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  let held: boolean
  let idles: number
  let writes: AssetWrite[]
  let scans: number
  const product = storeInputs('product')

  const filesInputs = () => hub.record().filter((input) => input.source === 'files')
  const idleAfter = async (action: () => Promise<unknown>) => {
    const before = idles
    await action()
    await vi.waitFor(
      () => {
        if (idles <= before) {
          throw new Error('the storage is not idle')
        }
      },
      { timeout: WAIT_MS, interval: 10 },
    )
  }
  const setMax = (value: number) => client.submit(product.setField({ component: C_HEALTH, field: F_MAX, value }))

  beforeEach(async () => {
    folder = await copyProblemModel('wishem-storage-held-')
    held = false
    idles = 0
    scans = 0
    writes = []
    await addRingAsset(folder, RING, RING_HASH)
    const first = await readModelState(folder)
    expect(first.problems).toEqual([])
    const model = first.model as Model
    const bytes = first.bytes as NonNullable<typeof first.bytes>
    hub = createHub({
      subsystems: [
        createByteIndex({ id: 'product-bytes', entries: bytes.entries }),
        createStore({ id: 'product', model, byteIndex: 'product-bytes' }),
        createAssetFilesPart({ id: 'product-asset-files', paths: firstAssetPaths(model, bytes) }),
      ],
    })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: model,
      log: () => undefined,
      storeId: 'product',
      subsystemIds: { input: 'files', output: 'files-writer' },
      byteIndex: 'product-bytes',
      firstBytes: bytes,
      assetFilesPart: 'product-asset-files',
      held: () => held,
      onAssetWrite: (write) => writes.push(write),
      onAssetScan: () => {
        scans += 1
      },
      onIdle: () => {
        idles += 1
      },
    })
    client = hub.attach({ id: 'client', kind: 'input' })
    hub.start()
    await idleAfter(() => {
      storage.watch()
      return Promise.resolve()
    })
  })

  afterEach(async () => {
    await storage.close()
    hub.stop()
    await rm(folder, { recursive: true, force: true })
  })

  it(
    'writes no file for an input or a rewind while held, and sends no input for a hand save',
    async () => {
      const before = await snapshot(folder)
      const mark = hub.record().at(-1)?.seq ?? 0
      held = true
      writes = []
      const sent = filesInputs().length

      await idleAfter(() => setMax(77))
      expect((hub.read().product as Model).entities[0].components[0].fields[F_MAX]).toBe(77)
      await idleAfter(() => client.submit(hubInputs.rewind(mark)))
      await idleAfter(() => setMax(78))

      // A hand save of state.json.
      const text = await readFile(path.join(folder, 'state.json'), 'utf8')
      await idleAfter(() => writeFile(path.join(folder, 'state.json'), text.replace('"a"', '"b"')))
      await writeFile(path.join(folder, 'state.json'), text)
      // A save of the asset file.
      const scansBefore = scans
      await idleAfter(() => writeFile(path.join(folder, 'assets', 'ring.png'), RING2))
      await writeFile(path.join(folder, 'assets', 'ring.png'), RING)

      expect(filesInputs()).toHaveLength(sent)
      expect(scans).toBe(scansBefore)
      for (const write of writes) {
        expect(write).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      }
      expect(writes.length).toBeGreaterThan(0)
      expect(await snapshot(folder)).toEqual(before)
    },
    TEST_MS,
  )

  it(
    'writes nothing in the next job when held ends and the store equals the folder, and writes again for a change',
    async () => {
      const before = await snapshot(folder)
      const mark = hub.record().at(-1)?.seq ?? 0
      held = true
      await idleAfter(() => setMax(77))
      held = false
      writes = []

      await idleAfter(() => client.submit(hubInputs.rewind(mark)))

      expect((hub.read().product as Model).entities[0].components[0].fields[F_MAX]).toBe(10)
      expect(writes).toHaveLength(1)
      expect(writes[0]).toEqual({ written: [], removed: [], bytesWritten: [], bytesRemoved: [], held: false })
      expect(await snapshot(folder)).toEqual(before)

      await idleAfter(() => setMax(79))
      await vi.waitFor(
        async () => {
          const state = JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8')) as {
            entities: { components: { fields: Record<string, unknown> }[] }[]
          }
          expect(state.entities[0].components[0].fields[F_MAX]).toBe(79)
        },
        { timeout: WAIT_MS, interval: 25 },
      )
    },
    TEST_MS,
  )
})
