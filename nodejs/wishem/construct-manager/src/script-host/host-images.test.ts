import { createByteIndex, createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { createWritesStore } from '@thrashplay/wishem-update'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { attachScriptHost } from './attach.js'
import type { AttachedScriptHost } from './attach.js'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'

const IMAGES_SCRIPTS = fileURLToPath(new URL('./fixtures/images/', import.meta.url))
const GALLERY = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'

const C_GALLERY = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const ENTRY = { mediaType: 'image/png', size: 1 }

const TEST_LIMIT_MS = 25_000
const HOOK_LIMIT_MS = 6000
const STEP_LIMIT_MS = 5000
const EXPECTED_LINES = ['images: e3b0c4,ba7816', 'list: TypeError', 'item: TypeError', 'notes: TypeError']

/**
 * Rejects when the promise does not settle within its own limit.
 */
const within = async <T>(promise: Promise<T>, limitMs: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} took more than ${limitMs} ms`))
    }, limitMs)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

const model: Model = {
  assets: [],
  definitions: [
    {
      id: GALLERY,
      label: 'Gallery',
      fields: [{ id: IMAGES, label: 'images', type: 'image-list' }],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        {
          id: C_GALLERY,
          type: GALLERY,
          enabled: true,
          fields: {
            [IMAGES]: [
              { image: H1, notes: { a: 1 } },
              { image: H2, notes: {} },
            ],
          },
        },
      ],
    },
  ],
}

describe('the workbench script process with an image-list prop', () => {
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
    'gives a handler the list in order, and each assignment to the list, an item, or its notes throws',
    async () => {
      const lines: string[] = []
      let gotLines: () => void = () => undefined
      const linesArrived = new Promise<void>((resolve) => {
        gotLines = resolve
      })
      const collect = (line: string): void => {
        lines.push(line)
        if (EXPECTED_LINES.every((expected) => lines.includes(expected))) {
          gotLines()
        }
      }
      host = await within(
        startScriptHost({ folder: IMAGES_SCRIPTS, byteIndex: 'bytes', onLine: collect }),
        STEP_LIMIT_MS,
        'startScriptHost',
      )
      const entries = { [H1]: ENTRY, [H2]: ENTRY }
      const hub = createHub({
        subsystems: [
          createByteIndex({ id: 'bytes', entries }),
          host.update,
          createWritesStore(createStore({ model, byteIndex: 'bytes' })),
        ],
        checkpointInterval: 1000,
      })
      const client = hub.attach({ id: 'client', kind: 'input' })
      hub.start()
      attached = await within(attachScriptHost(hub, host, { onLine: collect }), STEP_LIMIT_MS, 'attachScriptHost')
      await within(linesArrived, STEP_LIMIT_MS, 'the output lines')
      expect((hub.read().update as UpdatePart).fault).toBeNull()
      expect(lines).toEqual(expect.arrayContaining(EXPECTED_LINES))
    },
    TEST_LIMIT_MS,
  )
})
