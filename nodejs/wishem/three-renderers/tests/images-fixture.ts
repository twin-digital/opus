// The fixture of the image tests: a copy of the model folder of the sample product with assets and a `Sprite` component.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, SPRITE_IMAGE_FIELD, SPRITE_TYPE } from '@thrashplay/wishem-sample-product'
import { PNG } from 'pngjs'

const SAMPLE_MODEL = join(import.meta.dirname, '..', '..', 'sample-product', 'model')

/**
 * A PNG of 2 by 2 pixels, `#c8a028`, and a PNG of 3 by 1 pixels, `#2850c8`.
 */
export const RING =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
export const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
export const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
export const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

const SPRITE_COMPONENT = 'c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'
export const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
export const ASSET_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const ASSET_2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
const ASSET_2_COMPONENT = 'c_0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d'

export const bytesOf = (base64: string) => Buffer.from(base64, 'base64')

export const hashOf = (bytes: Buffer) => `sha256-${createHash('sha256').update(bytes).digest('hex')}`

/**
 * Writes a file in one step: a temporary file with a name that starts with `.`, and a rename.
 */
export const save = (file: string, bytes: Buffer | string) => {
  const part = join(dirname(file), `.save-${file.slice(file.lastIndexOf('/') + 1)}`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(part, bytes)
  renameSync(part, file)
}

/**
 * Makes a temporary folder with a copy of the model folder of the sample product. Gives the path of the copy.
 */
export const makeProduct = () => {
  const folder = mkdtempSync(join(tmpdir(), 'wishem-images-'))
  const product = join(folder, 'product')
  cpSync(SAMPLE_MODEL, product, { recursive: true })
  return { folder, product }
}

/**
 * The asset `ASSET` with the value `value`, and a `Sprite` component that uses it. With `second`, the model also has
 * the asset `ASSET_2` with that value, and no use.
 */
export const writeProduct = (product: string, value: string, second?: string) => {
  const stateFile = join(product, 'state.json')
  const state = JSON.parse(readFileSync(stateFile, 'utf8')) as {
    entities: { components: unknown[] }[]
    assets?: unknown[]
  }
  state.entities[0].components.push({
    id: SPRITE_COMPONENT,
    type: SPRITE_TYPE,
    enabled: true,
    fields: { [SPRITE_IMAGE_FIELD]: ASSET },
  })
  const assetOf = (id: string, component: string, hash: string) => ({
    id,
    enabled: true,
    components: [{ id: component, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: hash } }],
  })
  state.assets = [assetOf(ASSET, ASSET_COMPONENT, value)]
  if (second !== undefined) {
    state.assets.push(assetOf(ASSET_2, ASSET_2_COMPONENT, second))
  }
  save(stateFile, JSON.stringify(state, null, 2))
}

/**
 * Writes the asset files `RING` and `RING2` and their map for a product of `writeProduct(product, H1, H2)`.
 */
export const writeRings = (product: string) => {
  save(join(product, 'assets', 'ring.png'), bytesOf(RING))
  save(join(product, 'assets', 'ring2.png'), bytesOf(RING2))
  save(
    join(product, 'asset-files.json'),
    JSON.stringify({
      files: [
        { path: 'assets/ring.png', asset: ASSET, component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD },
        { path: 'assets/ring2.png', asset: ASSET_2, component: ASSET_2_COMPONENT, field: IMAGE_BYTES_FIELD },
      ],
    }),
  )
}

/**
 * Writes the bytes of a hash to the hidden store of a product folder.
 */
export const writeBlob = (product: string, hash: string, bytes: Buffer) => {
  save(join(product, '.wishem', 'blobs', hash), bytes)
}

/**
 * The color of one pixel of a PNG, as `[red, green, blue]`.
 */
export const pixelOf = (png: Buffer, x: number, y: number) => {
  const { data, width } = PNG.sync.read(png)
  const offset = (y * width + x) * 4
  return [data[offset], data[offset + 1], data[offset + 2]]
}

/**
 * True when the pixel has the color `#rrggbb`, with at most 2 of difference in each channel.
 */
export const isPixel = (png: Buffer, x: number, y: number, color: string) => {
  const expected = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16))
  return pixelOf(png, x, y).every((value, channel) => Math.abs(value - expected[channel]) <= 2)
}
