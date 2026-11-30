// Test support: a product folder with an asset, made from the sample model.
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const SAMPLE_MODEL = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')

const fromBase64 = (text: string) => new Uint8Array(Buffer.from(text, 'base64'))

/** A PNG of 2 by 2 pixels. */
export const RING = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
)
/** A PNG of 3 by 1 pixels. */
export const RING2 = fromBase64(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
)
export const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`
export const RING_HASH = hashOf(RING)
export const RING2_HASH = hashOf(RING2)

const IMAGE_TYPE = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const IMAGE_FIELD = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const COMPONENT = 'c_00000000-0000-4000-8000-0000000000a1'
const ENTITY = 'e_6b1f0c2a-9d3e-4f58-a7b4-1c2d3e4f5a6b'
const ENTITY_COMPONENT = 'c_00000000-0000-4000-8000-0000000000b2'

export interface AssetProductOptions {
  /** The hash that `state.json` holds. Default: the hash of `RING`. */
  hash?: string
  /** The bytes of `assets/ring.png`. Default: `RING`. `null`: no file. */
  file?: Uint8Array | null
  /** The bytes in the hidden store, by hash. Default: `RING` and `RING2`. */
  hidden?: Uint8Array[]
  /** The hash of the `bytes` value of an entity of the model. Default: no such entity. */
  entityHash?: string
}

/** Writes the sample model with one asset into `folder`: a definition, an asset, a file, a map, and a hidden store. */
export const writeAssetProduct = async (folder: string, options: AssetProductOptions = {}): Promise<void> => {
  await cp(SAMPLE_MODEL, folder, { recursive: true })
  await writeFile(
    join(folder, 'definitions', `${IMAGE_TYPE}.json`),
    JSON.stringify({
      id: IMAGE_TYPE,
      label: 'Image',
      fields: [{ id: IMAGE_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
    }),
  )
  const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as Record<string, unknown> & {
    entities: unknown[]
  }
  if (options.entityHash !== undefined) {
    state.entities.push({
      id: ENTITY,
      enabled: true,
      components: [
        { id: ENTITY_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_FIELD]: options.entityHash } },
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
          fields: { [IMAGE_FIELD]: options.hash ?? RING_HASH },
        },
      ],
    },
  ]
  await writeFile(join(folder, 'state.json'), JSON.stringify(state, null, 2))
  await writeFile(
    join(folder, 'asset-files.json'),
    JSON.stringify({ files: [{ path: 'assets/ring.png', asset: ASSET, component: COMPONENT, field: IMAGE_FIELD }] }),
  )
  if (options.file !== null) {
    await mkdir(join(folder, 'assets'), { recursive: true })
    await writeFile(join(folder, 'assets', 'ring.png'), options.file ?? RING)
  }
  await mkdir(join(folder, '.wishem', 'blobs'), { recursive: true })
  for (const data of options.hidden ?? [RING, RING2]) {
    await writeFile(join(folder, '.wishem', 'blobs', hashOf(data)), data)
  }
}
