// Test support: a product folder with an asset, made from the sample model.
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE } from '@thrashplay/wishem-sample-product'

const SAMPLE_MODEL = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')

const fromBase64 = (text: string) => new Uint8Array(Buffer.from(text, 'base64'))

/**
 * A PNG of 2 by 2 pixels.
 */
export const RING = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
)
/**
 * A PNG of 3 by 1 pixels.
 */
export const RING2 = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
)
export const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`
export const RING_HASH = hashOf(RING)
export const RING2_HASH = hashOf(RING2)

const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const COMPONENT = 'c_00000000-0000-4000-8000-0000000000a1'
const ENTITY = 'e_6b1f0c2a-9d3e-4f58-a7b4-1c2d3e4f5a6b'
const ENTITY_COMPONENT = 'c_00000000-0000-4000-8000-0000000000b2'

export interface AssetProductOptions {
  /**
   * The hash that `state.json` holds. Default: the hash of `RING`.
   */
  hash?: string
  /**
   * The name of the asset file in `assets/`. Default: `ring.png`.
   */
  name?: string
  /**
   * The bytes of the asset file. Default: `RING`. `null`: no file.
   */
  file?: Uint8Array | null
  /**
   * The bytes in the hidden store, by hash. Default: `RING` and `RING2`.
   */
  hidden?: Uint8Array[]
  /**
   * The hash of the `bytes` value of an entity of the model. Default: no such entity.
   */
  entityHash?: string
}

/**
 * Writes the sample model with one asset into `folder`: an asset, a file, a map, and a hidden store.
 */
export const writeAssetProduct = async (folder: string, options: AssetProductOptions = {}): Promise<void> => {
  const name = options.name ?? 'ring.png'
  await cp(SAMPLE_MODEL, folder, { recursive: true })
  const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as Record<string, unknown> & {
    entities: unknown[]
  }
  if (options.entityHash !== undefined) {
    state.entities.push({
      id: ENTITY,
      enabled: true,
      components: [
        { id: ENTITY_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: options.entityHash } },
      ],
    })
  }
  state.assets = [
    {
      id: ASSET,
      enabled: true,
      components: [
        {
          id: COMPONENT,
          type: IMAGE_TYPE,
          enabled: true,
          fields: { [IMAGE_BYTES_FIELD]: options.hash ?? RING_HASH },
        },
      ],
    },
  ]
  await writeFile(join(folder, 'state.json'), JSON.stringify(state, null, 2))
  await writeFile(
    join(folder, 'asset-files.json'),
    JSON.stringify({
      files: [{ path: `assets/${name}`, asset: ASSET, component: COMPONENT, field: IMAGE_BYTES_FIELD }],
    }),
  )
  if (options.file !== null) {
    await mkdir(join(folder, 'assets'), { recursive: true })
    await writeFile(join(folder, 'assets', name), options.file ?? RING)
  }
  await mkdir(join(folder, '.wishem', 'blobs'), { recursive: true })
  for (const data of options.hidden ?? [RING, RING2]) {
    await writeFile(join(folder, '.wishem', 'blobs', hashOf(data)), data)
  }
}
