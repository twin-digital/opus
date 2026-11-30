import { createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { createWritesStore } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { afterEach, describe, expect, it } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { AttachedScriptHost } from './attach.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import {
  C_GENERATOR,
  E_SPRITE,
  H1,
  H2,
  H_MISSING,
  PROMPT,
  REFS_SCRIPTS,
  imageOf,
  productModel,
  workbenchModel,
} from './refs-support.js'

const TEST_LIMIT_MS = 25_000
const HOOK_LIMIT_MS = 6000
const ENTRY = { mediaType: 'image/png', size: 1 }

describe('the workbench script process with the product and product-bytes', () => {
  let host: ScriptHost | undefined
  let attached: AttachedScriptHost | undefined

  afterEach(async () => {
    attached?.close()
    attached = undefined
    if (host !== undefined) {
      const { pid } = host
      await host.close()
      host = undefined
      expect(() => process.kill(pid, 0)).toThrow()
    }
  }, HOOK_LIMIT_MS)

  it(
    'faults the handler that writes a hash with no entry in product-bytes into the product',
    async () => {
      host = await startScriptHost({
        folder: REFS_SCRIPTS,
        byteIndex: 'bytes',
        targets: ['product'],
        onLine: () => undefined,
      })
      const entries = { [H1]: ENTRY, [H2]: ENTRY }
      const hub = createHub({
        subsystems: [
          createByteIndex({ id: 'bytes', entries }),
          host.update,
          createWritesStore(createStore({ model: workbenchModel(), byteIndex: 'bytes' })),
          createByteIndex({ id: 'product-bytes', entries }),
          createWritesStore(createStore({ id: 'product', model: productModel }), {
            owner: 'store',
            inputs: host.update.inputs,
          }),
        ],
        checkpointInterval: 1000,
      })
      const client = hub.attach({ id: 'client', kind: 'input' })
      hub.start()
      attached = await attachScriptHost(hub, host, { onLine: () => undefined })
      const before = hub.read().product as Model
      const result = await client.submit(
        storeInputs().setField({ component: C_GENERATOR, field: PROMPT, value: 'missing' }),
      )
      expect(result.ok).toBe(true)
      expect((hub.read().update as UpdatePart).fault?.message).toBe(
        `Entity ${E_SPRITE} has the value "${H_MISSING}" for the field "image" of "Sprite", and the byte index "product-bytes" has no bytes with that hash`,
      )
      expect(hub.read().product).toBe(before)
      expect(imageOf(hub.read().product)).toBeUndefined()
    },
    TEST_LIMIT_MS,
  )
})
